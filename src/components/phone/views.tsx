import React, { useEffect, useRef, useState } from 'react';
import Flower from './Flower';
import { findLinks, mapsUrl, problem, type PhonePacer, type PhonePrefs } from './phoneModel';
import { localPicks, type LocalPick } from '@/data/localPicks';
import { PERSONAS, personaById, type PersonaId } from '@/data/personas';
import type { PacerAutonomyMode, PacerChatMessage, WorkflowApprovalRequest, WorkflowWorkspaceState } from '@/data/workflowTypes';
import { markWorkflowBriefRead, resolveWorkflowApproval, runWorkflowRoutineNow, updateWorkflowPacer } from '@/lib/workflowsApi';

/** Every screen starts with a heading that takes focus, so screen readers announce the change. */
export const Heading: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
};

export interface Workspace {
  state: WorkflowWorkspaceState | null;
  failed: boolean;
  refresh: () => Promise<void>;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

const Approval: React.FC<{ item: WorkflowApprovalRequest; workspace: Workspace; say: (m: string) => void }> = ({ item, workspace, say }) => {
  const [busy, setBusy] = useState(false);
  const decide = async (decision: 'allow' | 'deny') => {
    setBusy(true);
    try {
      await resolveWorkflowApproval(item.requestId, decision);
      await workspace.refresh();
      say(decision === 'allow' ? 'You said yes.' : 'You said no.');
    } catch (err) {
      say(problem(err));
      setBusy(false);
    }
  };
  return (
    <div className="card">
      <b>{item.title}</b>
      <p>{item.subtitle}</p>
      {item.kind === 'payment_handoff' && (
        <p className="mut">
          Yes means you will pay {item.businessName || 'them'} yourself{item.requestedAmount ? ` (${item.requestedAmount})` : ''}. Carol Ann never handles your card.
        </p>
      )}
      <div className="btns">
        <button className="pri" disabled={busy} onClick={() => void decide('allow')}>Yes, go ahead</button>
        <button className="sec" disabled={busy} onClick={() => void decide('deny')}>No</button>
      </div>
    </div>
  );
};

export const TodayView: React.FC<{
  name: string;
  signedIn: boolean;
  workspace: Workspace;
  onSignIn: () => void;
  onAsk: (text: string) => void;
  say: (m: string) => void;
}> = ({ name, signedIn, workspace, onSignIn, onAsk, say }) => {
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const { state } = workspace;
  const waiting = state?.approvals.filter((a) => a.status === 'pending') ?? [];
  const tonight = new Date().setHours(23, 59, 59, 999);
  const coming = (state?.routines ?? [])
    .filter((r) => r.enabled && r.nextRunAt && Date.parse(r.nextRunAt) <= tonight && Date.parse(r.nextRunAt) > Date.now())
    .sort((a, b) => Date.parse(a.nextRunAt!) - Date.parse(b.nextRunAt!));
  const done = state?.briefs.filter((b) => !b.read).slice(0, 5) ?? [];

  return (
    <>
      <Heading>{name ? `${hello}, ${name}` : hello}</Heading>
      {!signedIn ? (
        <div className="card">
          <b>Sign in to talk with your pacers</b>
          <p>Your chats and approvals stay in your own account.</p>
          <div className="btns"><button className="pri" onClick={onSignIn}>Sign in</button></div>
        </div>
      ) : workspace.failed ? (
        <div className="card">
          <b>I can't reach your pacers right now</b>
          <div className="btns"><button className="pri" onClick={() => void workspace.refresh()}>Try again</button></div>
        </div>
      ) : (
        <p className="mut">
          {!state ? 'Checking…' : waiting.length === 0 ? 'Nothing needs you right now.' : waiting.length === 1 ? 'One thing needs you' : `${waiting.length} things need you`}
        </p>
      )}
      {waiting.map((a) => <Approval key={a.requestId} item={a} workspace={workspace} say={say} />)}

      {coming.length > 0 && <h2>Later today</h2>}
      {coming.map((r) => (
        <div className="row" key={r.id}><div><b>{r.name}</b><span className="mut">{r.pacerName}, {clock(r.nextRunAt!)}</span></div></div>
      ))}

      {done.length > 0 && <h2>Ready to read</h2>}
      {done.map((b) => (
        <div className="card" key={b.id}>
          <b>{b.routineName}</b>
          <p className="out">{b.summary}</p>
          <button
            className="txt"
            onClick={() => void markWorkflowBriefRead(b.id).then(workspace.refresh).catch((err) => say(problem(err)))}
          >
            Mark as read
          </button>
        </div>
      ))}

      <h2>Try asking</h2>
      {['Help me plan today', 'What should I do first?', 'Remind me what you can do'].map((q) => (
        <button className="row" key={q} onClick={() => onAsk(q)}><div>{q}</div></button>
      ))}
    </>
  );
};

export const PacerList: React.FC<{ pacers: PhonePacer[]; personaFor: (p: PhonePacer) => PersonaId; onOpen: (id: string) => void }> = ({ pacers, personaFor, onOpen }) => (
  <>
    <Heading>Your pacers</Heading>
    <p className="mut">Tap one to talk</p>
    {pacers.map((p) => (
      <button className="row" key={p.id} onClick={() => onOpen(p.id)}>
        <Flower persona={personaById(personaFor(p))} />
        <div><b>{p.name}</b><span className="mut">{p.job}</span></div>
      </button>
    ))}
  </>
);

const LEVELS: { id: PacerAutonomyMode; name: string; means: string }[] = [
  { id: 'draft_only', name: 'Suggest', means: 'Only reads and drafts.' },
  { id: 'ask_approval', name: 'Ask me first', means: 'Gets things ready, then waits for your yes on Today.' },
  { id: 'autonomous_defined', name: 'Do it', means: 'Carries out its own routines. Still never pays for anything.' },
];

export const PacerChat: React.FC<{
  pacer: PhonePacer;
  personaId: PersonaId;
  sending: string | null;
  signedIn: boolean;
  workspace: Workspace;
  onBack: () => void;
  onPersona: (id: PersonaId) => void;
  onAsk: (text: string) => void;
  onHear: (message: PacerChatMessage) => void;
  say: (m: string) => void;
}> = ({ pacer, personaId, sending, signedIn, workspace, onBack, onPersona, onAsk, onHear, say }) => {
  const [settings, setSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const personas = useRef<HTMLDivElement>(null);
  const messages = workspace.state?.pacerChats[pacer.id] ?? [];
  const last = messages[messages.length - 1];
  const showSending = sending !== null && !(last?.role === 'user');
  const routines = (workspace.state?.routines ?? []).filter((r) => (r.pacerId ?? r.botId) === pacer.id);

  useEffect(() => {
    if (messages.length > 0 || sending !== null) end.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, sending]);

  useEffect(() => {
    const chosen = personas.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (chosen) personas.current!.scrollLeft = chosen.offsetLeft - 60;
  }, [personaId, settings]);

  const act = async (work: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await work();
      await workspace.refresh();
      say(ok);
    } catch (err) {
      say(problem(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button className="txt" onClick={settings ? () => setSettings(false) : onBack}>
        {settings ? `Back to ${pacer.name}` : 'All pacers'}
      </button>
      <Heading>{pacer.name}</Heading>
      <p className="mut">{pacer.job}</p>

      {settings ? (
        <>
          <h2 id="level">What {pacer.name} may do</h2>
          <div className="pick" role="group" aria-labelledby="level">
            {LEVELS.map((l) => (
              <button key={l.id} disabled={busy} aria-pressed={pacer.autonomy === l.id} onClick={() => void act(() => updateWorkflowPacer(pacer.id, { autonomyMode: l.id }), `${pacer.name}: ${l.name}.`)}>
                {l.name}
              </button>
            ))}
          </div>
          <p className="mut" style={{ marginTop: 8 }}>{LEVELS.find((l) => l.id === pacer.autonomy)?.means}</p>
          <h2>Routines</h2>
          {routines.length === 0 && <p className="mut">{pacer.name} has no routines yet. You can add them in the full version.</p>}
          {routines.map((r) => (
            <div className="row" key={r.id}>
              <div><b>{r.name}</b><span className="mut">{r.description}</span></div>
              <button className="sec" disabled={busy} aria-label={`Run ${r.name}`} onClick={() => void act(() => runWorkflowRoutineNow(r.id), `Started ${r.name}. The result will be on Today.`)}>Run</button>
            </div>
          ))}
        </>
      ) : (
        <>
          <div ref={personas} className="pick personas" role="group" aria-label={`How ${pacer.name} sounds`}>
            {PERSONAS.map((p) => (
              <button key={p.id} aria-pressed={p.id === personaId} onClick={() => onPersona(p.id)}>
                <Flower persona={p} />{p.name}
              </button>
            ))}
          </div>
          <p className="mut">{personaById(personaId).summary}</p>
          {signedIn && workspace.state && (
            <button className="txt" onClick={() => setSettings(true)}>Permissions and routines</button>
          )}
          <div role="log" aria-label={`Chat with ${pacer.name}`}>
            {messages.map((m) => (
              <React.Fragment key={m.id}>
                <p className={`msg ${m.role === 'user' ? 'me' : 'it'}`}>{m.content}</p>
                {m.role === 'pacer' && <button className="txt" onClick={() => onHear(m)}>Read aloud</button>}
              </React.Fragment>
            ))}
            {showSending && <p className="msg me">{sending}</p>}
            {sending !== null && <p className="msg it">{pacer.name} is thinking…</p>}
          </div>
          {messages.length === 0 && sending === null && (
            <>
              <h2>Try asking</h2>
              {pacer.starters.map((q) => <button className="row" key={q} onClick={() => onAsk(q)}><div>{q}</div></button>)}
            </>
          )}
          <div ref={end} />
        </>
      )}
    </>
  );
};

const Pick: React.FC<{ pick: LocalPick }> = ({ pick }) => (
  <li className="card">
    <b>{pick.name}</b>
    <p className="mut">{pick.kind}</p>
    <p>{pick.why}</p>
    <p className="mut">{pick.address}</p>
    {pick.checkedOn && (
      <p className="mut">
        Checked by a person in {new Date(`${pick.checkedOn}T12:00`).toLocaleDateString([], { month: 'long', year: 'numeric' })}
      </p>
    )}
    <div className="btns">
      {pick.phone && <a className="btn pri" href={`tel:+1${pick.phone.replace(/-/g, '')}`} aria-label={`Call ${pick.name}, ${pick.phone}`}>Call</a>}
      <a className="btn sec" href={mapsUrl(`${pick.name}, ${pick.address}`)} target="_blank" rel="noopener noreferrer" aria-label={`Map for ${pick.name}`}>Map</a>
    </div>
  </li>
);

export const FindView: React.FC<{
  query: string;
  prefs: PhonePrefs;
  onPrefs: (patch: Partial<PhonePrefs>) => void;
  onAskScout: (text: string) => void;
}> = ({ query, prefs, onPrefs, onAskScout }) => {
  const links = findLinks(query, prefs.town);
  const picks = localPicks(query, prefs.town);
  return (
    <>
      <Heading>Find</Heading>
      <p className="mut">{query ? `Looking for “${query}”` : 'Type or say what you need below, like “birthday cake” or “plumber”.'}</p>
      <label className="field">
        Your town
        <input value={prefs.town} onChange={(e) => onPrefs({ town: e.target.value })} placeholder="For example, Tulsa" autoComplete="address-level2" />
      </label>
      {picks.length > 0 && (
        <section>
          <h2><span className="tag">Tulsa picks</span></h2>
          {picks.some((p) => !p.checkedOn) && (
            <p className="mut">Found from published listings. Unless it says so, no one has checked them in person yet, so call before you go.</p>
          )}
          <ul className="picks">{picks.map((p) => <Pick key={p.name} pick={p} />)}</ul>
        </section>
      )}
      {(['Local and small', 'Standard'] as const).map((group) => {
        const inGroup = links.filter((l) => l.group === group);
        return inGroup.length > 0 && (
          <section key={group}>
            <h2><span className="tag">{group}</span></h2>
            {inGroup.map((l) => (
              <a className="row" key={l.title} href={l.url} target="_blank" rel="noopener noreferrer">
                <div><b>{l.title}</b><span className="mut">{l.detail}</span></div>
              </a>
            ))}
          </section>
        );
      })}
      {links.length > 0 && (
        <>
          <p className="mut" style={{ marginTop: 14 }}>
            The searches open other sites, and Carol Ann hasn't checked their results. No one pays to be on this page.
          </p>
          <div className="btns">
            <button className="sec" onClick={() => onAskScout(`Help me choose: ${query}${prefs.town ? ` in ${prefs.town}` : ''}. What should I look for, local or standard?`)}>
              Ask Scout how to choose
            </button>
          </div>
        </>
      )}
    </>
  );
};
