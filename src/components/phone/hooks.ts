import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { WorkflowWorkspaceState } from '@/data/workflowTypes';
import { fetchWorkflowState, subscribeWorkflowEvents } from '@/lib/workflowsApi';

/** The signed-in person's pacers, approvals and chats, kept current by the server's event stream. */
export function usePhoneWorkspace() {
  const { user } = useAuth();
  const userId = user?.id;
  const [loaded, setLoaded] = useState<{ userId: string; state: WorkflowWorkspaceState } | null>(null);
  const [failed, setFailed] = useState(false);
  const currentUser = useRef(userId);
  currentUser.current = userId;

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const state = await fetchWorkflowState();
      if (currentUser.current !== userId) return;
      setLoaded({ userId, state });
      setFailed(false);
    } catch {
      if (currentUser.current === userId) setFailed(true);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let timer: number | undefined;
    void refresh();
    const stop = subscribeWorkflowEvents((ev) => {
      if (ev.type === 'heartbeat') return;
      if (ev.type === 'snapshot') {
        setLoaded({ userId, state: ev.state });
        setFailed(false);
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refresh(), 250);
    });
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [userId, refresh]);

  // Never show one account's workspace to the next one on a shared phone.
  const state = loaded && loaded.userId === userId ? loaded.state : null;
  return { state, failed: failed && !state, refresh };
}

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

/** Tap to talk. Words appear as they are heard; `onDone` gets the final sentence. */
export function useTalk(handlers: { onWords: (text: string) => void; onDone: (text: string) => void; onProblem: (message: string) => void }) {
  const [listening, setListening] = useState(false);
  const active = useRef<Recognition | null>(null);
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(
    () => () => {
      if (active.current) {
        active.current.onend = null;
        active.current.abort();
      }
    },
    [],
  );

  const toggle = () => {
    if (active.current) {
      active.current.stop();
      return;
    }
    const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
    const Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Speech) {
      latest.current.onProblem("This browser can't listen. Please type instead, or use the microphone on your keyboard.");
      return;
    }
    const r = new Speech();
    let words = '';
    let problem = '';
    r.lang = navigator.language || 'en-US';
    r.interimResults = true;
    r.onresult = (ev) => {
      words = Array.from(ev.results, (result) => result[0].transcript).join(' ').trim();
      latest.current.onWords(words);
    };
    r.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        problem = "The microphone is turned off for this app. You can allow it in your browser's settings.";
      } else if (ev.error !== 'aborted') {
        problem = "I didn't catch that. Please try again.";
      }
    };
    r.onend = () => {
      active.current = null;
      setListening(false);
      if (words && !problem) latest.current.onDone(words);
      else if (problem) latest.current.onProblem(problem);
    };
    active.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      active.current = null;
      setListening(false);
      latest.current.onProblem("I couldn't start listening. Please try again.");
    }
  };

  return { listening, toggle };
}
