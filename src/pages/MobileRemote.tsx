import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@/components/phone/phone.css';
import AuthModal from '@/components/auth/AuthModal';
import ToolsView from '@/components/phone/ToolsView';
import { usePhoneWorkspace, useTalk } from '@/components/phone/hooks';
import { PHONE_TABS, loadPrefs, phonePacers, problem, savePrefs, type PhonePacer, type PhonePrefs, type PhoneTab } from '@/components/phone/phoneModel';
import { FindView, PacerChat, PacerList, TodayView } from '@/components/phone/views';
import { useAuth } from '@/contexts/AuthContext';
import { useCarol } from '@/contexts/CarolContext';
import { useOnlineStatus } from '@/hooks/usePWAInstall';
import { personaById, type PersonaId } from '@/data/personas';
import { speakAsPersona, stopSpeakingPersona } from '@/lib/voiceSpeaker';
import { sendDirectPacerMessage } from '@/lib/workflowsApi';

function useSystemDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setDark(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return dark;
}

/**
 * The phone app: four tabs and one ask bar.
 * Where you are lives in the address (`?view=Pacers&open=keeper`), so the
 * phone's own back button works.
 */
export const MobileRemote: React.FC<{ onBackToDesktop: () => void }> = ({ onBackToDesktop }) => {
  const { user } = useAuth();
  const { profile } = useCarol();
  const workspace = usePhoneWorkspace();
  const [params, setParams] = useSearchParams();
  const [prefs, setPrefs] = useState<PhonePrefs>(loadPrefs);
  const [text, setText] = useState('');
  const [sending, setSending] = useState<{ pacerId: string; text: string } | null>(null);
  const [note, setNote] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const noteTimer = useRef<number>();
  const systemDark = useSystemDark();
  const online = useOnlineStatus();

  const tab: PhoneTab = PHONE_TABS.find((t) => t === params.get('view')) ?? 'Today';
  const open = params.get('open');
  const query = params.get('q') ?? '';
  // Accounts without a real name fall back to the email prefix or "Operator"; greet without a name then.
  const accountName = user && user.name !== 'Operator' && user.name !== user.email?.split('@')[0] ? user.name.split(' ')[0] : '';
  const pacers = phonePacers(workspace.state);
  const pacer = tab === 'Pacers' ? pacers.find((p) => p.id === open) : undefined;

  const go = useCallback(
    (view: PhoneTab, extra: Record<string, string> = {}) => setParams({ view, ...extra }),
    [setParams],
  );
  const say = useCallback((message: string) => {
    setNote(message);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(''), 6000);
  }, []);
  const changePrefs = (patch: Partial<PhonePrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePrefs(next);
  };
  const personaFor = (p: PhonePacer): PersonaId => personaById(prefs.personas[p.id] ?? p.defaultPersona).id;

  useEffect(() => { main.current?.scrollTo({ top: 0 }); setNote(''); }, [tab, open]);
  useEffect(() => () => { window.clearTimeout(noteTimer.current); stopSpeakingPersona(); }, []);

  const speak = (id: string, content: string, target: PhonePacer, toggle = false) => {
    const persona = personaById(personaFor(target));
    void speakAsPersona({ speakerId: `phone:${id}`, text: content, voiceName: persona.voiceName, voiceStyle: persona.style, toggle });
  };

  const ask = async (raw: string, pacerId = pacer?.id ?? 'carol-anchor') => {
    const message = raw.trim();
    const target = pacers.find((p) => p.id === pacerId) ?? pacers[0];
    if (!message || !target) return;
    if (!user) {
      setText(message);
      setAuthOpen(true);
      return;
    }
    if (sending) return say('One moment, still working on the last one.');
    if (pacer?.id !== target.id) go('Pacers', { open: target.id });
    setText('');
    setSending({ pacerId: target.id, text: message });
    try {
      const { pacerReply } = await sendDirectPacerMessage(target.id, message, 'phone', personaFor(target));
      await workspace.refresh();
      if (prefs.speak) speak(pacerReply.id, pacerReply.content, target);
    } catch (err) {
      setText((current) => current || message);
      say(problem(err));
    } finally {
      setSending(null);
    }
  };

  const submit = (words: string) => {
    if (!words.trim()) return;
    if (tab === 'Find') {
      setText('');
      go('Find', { q: words.trim() });
    } else {
      void ask(words);
    }
  };
  const talk = useTalk({ onWords: setText, onDone: submit, onProblem: say });

  const askLabel = tab === 'Find' ? 'What are you looking for?' : `Ask ${pacer?.name ?? 'Carol Ann'}`;
  const dark = prefs.colors === 'dark' || (prefs.colors === 'auto' && systemDark);

  return (
    <>
      <div className="ph" data-size={prefs.size} data-dark={dark}>
        <main className="ph-main" ref={main} key={`${tab}:${open ?? ''}`}>
          {tab === 'Today' && (
            <TodayView name={profile.name || accountName} signedIn={!!user} workspace={workspace} onSignIn={() => setAuthOpen(true)} onAsk={(q) => void ask(q)} say={say} />
          )}
          {tab === 'Pacers' && (pacer ? (
            <PacerChat
              pacer={pacer}
              personaId={personaFor(pacer)}
              sending={sending?.pacerId === pacer.id ? sending.text : null}
              signedIn={!!user}
              workspace={workspace}
              onBack={() => go('Pacers')}
              onPersona={(id) => changePrefs({ personas: { ...prefs.personas, [pacer.id]: id } })}
              onAsk={(q) => void ask(q)}
              onHear={(m) => speak(m.id, m.content, pacer, true)}
              say={say}
            />
          ) : (
            <PacerList pacers={pacers} personaFor={personaFor} onOpen={(id) => go('Pacers', { open: id })} />
          ))}
          {tab === 'Find' && <FindView query={query} prefs={prefs} onPrefs={changePrefs} onAskScout={(q) => void ask(q, 'scout')} />}
          {tab === 'Tools' && (
            <ToolsView
              tool={open}
              prefs={prefs}
              workspace={workspace}
              onPrefs={changePrefs}
              onOpen={(id) => go('Tools', id ? { open: id } : {})}
              onAsk={(q) => void ask(q)}
              onSignIn={() => setAuthOpen(true)}
              onDesktop={onBackToDesktop}
              say={say}
            />
          )}
        </main>

        <div role="status">
          {!online && <p className="ph-note">You're offline. Pacers will be back when your connection is.</p>}
          {note && <p className="ph-note">{note}</p>}
        </div>

        <form className="ph-ask" onSubmit={(e) => { e.preventDefault(); if (!talk.listening) submit(text); }}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={askLabel}
            placeholder={talk.listening ? 'Listening…' : askLabel}
            maxLength={4000}
            enterKeyHint="send"
            autoComplete="off"
          />
          {text.trim() && !talk.listening
            ? <button key="send" type="submit">{tab === 'Find' ? 'Find' : 'Send'}</button>
            : <button key="talk" type="button" aria-pressed={talk.listening} onClick={talk.toggle}>{talk.listening ? 'Stop' : 'Talk'}</button>}
        </form>

        <nav className="ph-tabs" aria-label="Main">
          {PHONE_TABS.map((t) => (
            <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => go(t)}>{t}</button>
          ))}
        </nav>
      </div>
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
};

export default MobileRemote;
