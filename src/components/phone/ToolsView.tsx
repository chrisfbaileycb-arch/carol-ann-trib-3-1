import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heading, type Workspace } from './views';
import { problem, toWebAddress, type PhonePrefs } from './phoneModel';
import { useAuth } from '@/contexts/AuthContext';
import { useCarol } from '@/contexts/CarolContext';
import type { BusinessPhoneCallRecord } from '@/data/workflowTypes';
import { apiFetch } from '@/lib/apiClient';
import { deleteSavedCommand, fetchSavedCommands, saveCommand, type SavedCommand } from '@/lib/savedCommands';
import { initiateBusinessCall } from '@/lib/workflowsApi';

export const TOOLS = [
  { id: 'website', name: 'Check a website', about: 'The browser agent opens it and tells you what it says' },
  { id: 'call', name: 'Phone calls', about: 'Keeper calls a business for you' },
  { id: 'photo', name: 'Read a photo', about: 'A label, letter or sign' },
  { id: 'memory', name: 'What I remember', about: 'See, add or delete it' },
  { id: 'shortcuts', name: 'Shortcuts', about: 'Things you ask for often' },
  { id: 'settings', name: 'Settings', about: 'Text size, voice, colors and account' },
] as const;

interface Props {
  tool: string | null;
  prefs: PhonePrefs;
  workspace: Workspace;
  onPrefs: (patch: Partial<PhonePrefs>) => void;
  onOpen: (id: string | null) => void;
  onAsk: (text: string) => void;
  onSignIn: () => void;
  onDesktop: () => void;
  say: (m: string) => void;
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await apiFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || '');
  return data as T;
}

const Website: React.FC<Props> = ({ say }) => {
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState<{ title: string; text: string; url: string } | null>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = toWebAddress(address);
    if (!url) return say('Please type a web address, like example.com.');
    setBusy(true);
    setPage(null);
    try {
      setPage(await postJson('/api/browser/run', { url }));
    } catch (err) {
      const message = problem(err);
      say(/page\.goto|timeout|net::|browserType/i.test(message) ? "That website didn't open. Check the address and try again." : message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void go(e)}>
      <p>Carol Ann opens the page on her own computer and shows you the words on it. She doesn't sign in, buy or fill anything in.</p>
      <label className="field">
        Web address
        <input value={address} onChange={(e) => setAddress(e.target.value)} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="example.com" />
      </label>
      <div className="btns"><button className="pri" disabled={busy}>{busy ? 'Opening…' : 'Open it'}</button></div>
      {page && (
        <div className="card" role="status">
          <b>{page.title || page.url}</b>
          <p className="out">{page.text || 'This page has no words I can read.'}</p>
          <a className="txt" href={page.url} target="_blank" rel="noopener noreferrer">Open the real page</a>
        </div>
      )}
    </form>
  );
};

function callStatus(call: BusinessPhoneCallRecord): string {
  if (call.mode === 'rehearsal_preview') return 'Practice only. Nobody was called.';
  if (call.status === 'failed') return 'The call did not go through.';
  if (call.status === 'awaiting_payment_handoff') return 'Waiting for you on Today.';
  if (call.status === 'completed') return 'The call ended.';
  if (call.status === 'handoff_declined') return 'You said no to paying.';
  return 'Calling now.';
}

const PhoneCall: React.FC<Props> = ({ workspace, say }) => {
  const [form, setForm] = useState({ businessName: '', phoneNumber: '', objective: '' });
  const [busy, setBusy] = useState(false);
  const live = Boolean(workspace.state?.telephonyConfigured);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });
  const call = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const record = await initiateBusinessCall({ ...form, pacerId: 'keeper', category: 'local_shop' });
      await workspace.refresh();
      say(callStatus(record));
    } catch (err) {
      say(problem(err));
    } finally {
      setBusy(false);
    }
  };
  if (!workspace.state) return <p>{workspace.failed ? "I can't reach your pacers right now." : 'Checking…'}</p>;
  return (
    <>
      <form onSubmit={(e) => void call(e)}>
        <p>{live ? 'Keeper will ring them as soon as you tap Call now. Keeper never gives out payment details.' : "Real calls aren't set up yet. You can still practice and see what Keeper would say."}</p>
        <label className="field">Who to call<input required maxLength={120} value={form.businessName} onChange={set('businessName')} /></label>
        <label className="field">Phone number<input required type="tel" minLength={7} maxLength={40} value={form.phoneNumber} onChange={set('phoneNumber')} /></label>
        <label className="field">What to ask<textarea required minLength={4} maxLength={1200} rows={3} value={form.objective} onChange={set('objective')} /></label>
        <div className="btns"><button className="pri" disabled={busy}>{busy ? 'One moment…' : live ? 'Call now' : 'Practice the call'}</button></div>
      </form>
      {workspace.state.phoneCalls.slice(0, 5).map((c) => (
        <div className="card" key={c.callId}>
          <b>{c.businessName}</b>
          <p className="mut">{callStatus(c)}</p>
          <p className="out">{c.script}</p>
        </div>
      ))}
    </>
  );
};

/** Shrinks the photo so it uploads quickly and small print stays readable. */
async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const Photo: React.FC<Props> = ({ say }) => {
  const input = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const read = async (file: File | undefined) => {
    if (!file) return;
    setText('');
    setImage('');
    setBusy(true);
    try {
      const small = await shrinkPhoto(file).catch(() => { throw new Error("That file isn't a photo I can open."); });
      setImage(small);
      setText((await postJson<{ text: string }>('/api/photo/read', { image: small })).text);
    } catch (err) {
      say(problem(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p>Take a clear photo in good light. It goes to Google's AI to be read, and Carol Ann doesn't keep it.</p>
      <input ref={input} hidden type="file" accept="image/*" capture="environment" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="btns"><button className="pri" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Reading…' : 'Take a photo'}</button></div>
      {image && <img className="shot" src={image} alt="The photo you took" />}
      {text && (
        <div className="card" role="status">
          <p className="out">{text}</p>
          <p className="mut" style={{ marginTop: 10 }}>This can be wrong. For medicine or money, check the original or ask someone you trust.</p>
        </div>
      )}
    </>
  );
};

const Memory: React.FC<Props> = ({ say }) => {
  const { memories, addMemory, removeMemory } = useCarol();
  const [text, setText] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    addMemory({ category: 'preference', content: text.trim(), tags: [] });
    setText('');
    say('Added.');
  };
  return (
    <>
      <form onSubmit={add}>
        <label className="field">Something to remember<input value={text} onChange={(e) => setText(e.target.value)} placeholder="I like morning appointments" /></label>
        <div className="btns"><button className="pri">Add</button></div>
      </form>
      <h2>{memories.length ? 'Saved' : 'Nothing saved yet'}</h2>
      {memories.map((m) => (
        <div className="row" key={m.id}>
          <div>{m.content}</div>
          {confirming === m.id ? (
            <>
              <button className="pri" onClick={() => { removeMemory(m.id); setConfirming(null); say('Deleted.'); }}>Delete</button>
              <button className="sec" onClick={() => setConfirming(null)}>Keep</button>
            </>
          ) : (
            <button className="txt" aria-label={`Delete: ${m.content}`} onClick={() => setConfirming(m.id)}>Delete</button>
          )}
        </div>
      ))}
    </>
  );
};

const Shortcuts: React.FC<Props> = ({ onAsk, say }) => {
  const { user } = useAuth();
  const userId = user?.id;
  const [rows, setRows] = useState<SavedCommand[] | null>(null);
  const [text, setText] = useState('');
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void fetchSavedCommands(userId).then((r) => {
      if (!live) return;
      setRows(r.rows);
      if (r.error) say("Your shortcuts couldn't be loaded.");
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per account
  }, [userId]);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !userId) return;
    const { row, error } = await saveCommand(userId, text);
    if (error || !row) return say("That shortcut couldn't be saved.");
    setRows((r) => [...(r ?? []), row]);
    setText('');
  };
  const remove = async (id: string) => {
    if (!userId) return;
    if (await deleteSavedCommand(userId, id)) return say("That shortcut couldn't be deleted.");
    setRows((r) => r?.filter((x) => x.id !== id) ?? null);
  };
  return (
    <>
      <form onSubmit={(e) => void add(e)}>
        <label className="field">Something you ask for often<input value={text} onChange={(e) => setText(e.target.value)} placeholder="Help me plan dinner" /></label>
        <div className="btns"><button className="pri">Save</button></div>
      </form>
      <h2>{rows === null ? 'Loading…' : rows.length ? 'Tap to ask' : 'No shortcuts yet'}</h2>
      {rows?.map((r) => (
        <div className="row" key={r.id}>
          <div><button style={{ width: '100%', textAlign: 'left' }} onClick={() => onAsk(r.text)}><b>{r.label}</b></button></div>
          <button className="txt" aria-label={`Delete ${r.label}`} onClick={() => void remove(r.id)}>Delete</button>
        </div>
      ))}
    </>
  );
};

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <>
      <h2>{label}</h2>
      <div className="pick" role="group" aria-label={label}>
        {options.map(([id, name]) => <button key={id} aria-pressed={id === value} onClick={() => onPick(id)}>{name}</button>)}
      </div>
    </>
  );
}

const Settings: React.FC<Props> = ({ prefs, onPrefs, onSignIn, onDesktop }) => {
  const { user, signOut } = useAuth();
  const { profile, updateProfile } = useCarol();
  const navigate = useNavigate();
  return (
    <>
      <label className="field">Your name<input value={profile.name} onChange={(e) => updateProfile({ name: e.target.value })} autoComplete="given-name" /></label>
      <Choice label="Text size" value={prefs.size} options={[['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']]} onPick={(size) => onPrefs({ size })} />
      <Choice label="Colors" value={prefs.colors} options={[['auto', 'Match my phone'], ['light', 'Light'], ['dark', 'Dark']]} onPick={(colors) => onPrefs({ colors })} />
      <Choice label="Read replies aloud" value={prefs.speak ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onPick={(v) => onPrefs({ speak: v === 'on' })} />
      <h2>Account</h2>
      <p className="mut">{user ? `Signed in as ${user.email}` : 'Not signed in'}</p>
      <div className="btns">
        {user ? <button className="sec" onClick={() => void signOut()}>Sign out</button> : <button className="pri" onClick={onSignIn}>Sign in</button>}
      </div>
      <h2>More</h2>
      <button className="row" onClick={onDesktop}><div><b>Open the full version</b><span className="mut">Workflows, connections and design. Best on a computer.</span></div></button>
      <button className="row" onClick={() => navigate('/privacy')}><div><b>Privacy</b></div></button>
      <button className="row" onClick={() => navigate('/terms')}><div><b>Terms</b></div></button>
    </>
  );
};

const NEEDS_ACCOUNT = ['website', 'call', 'photo', 'shortcuts'];
const SCREENS: Record<string, React.FC<Props>> = { website: Website, call: PhoneCall, photo: Photo, memory: Memory, shortcuts: Shortcuts, settings: Settings };

const ToolsView: React.FC<Props> = (props) => {
  const { user } = useAuth();
  const tool = TOOLS.find((t) => t.id === props.tool);
  if (!tool) {
    return (
      <>
        <Heading>Tools</Heading>
        <p className="mut">Everything else, one tap away</p>
        {TOOLS.map((t) => (
          <button className="row" key={t.id} onClick={() => props.onOpen(t.id)}><div><b>{t.name}</b><span className="mut">{t.about}</span></div></button>
        ))}
      </>
    );
  }
  const Screen = SCREENS[tool.id];
  return (
    <>
      <button className="txt" onClick={() => props.onOpen(null)}>All tools</button>
      <Heading>{tool.name}</Heading>
      {!user && NEEDS_ACCOUNT.includes(tool.id) ? (
        <div className="card">
          <b>Please sign in to use this</b>
          <div className="btns"><button className="pri" onClick={props.onSignIn}>Sign in</button></div>
        </div>
      ) : (
        <Screen {...props} />
      )}
    </>
  );
};

export default ToolsView;
