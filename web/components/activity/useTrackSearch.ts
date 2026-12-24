import { useCallback, useEffect, useState } from 'react';

const TYPING_PAUSE_MS = 350;
// One letter finds nothing useful by itself. Enter still sends it.
const MIN_AUTO_LENGTH = 2;

export type TrackSearch<T> = {
  query: string;
  setQuery: (value: string) => void;
  submit: () => void;
  clear: () => void;
  /** The box holds a search whose answer is not on screen yet. */
  pending: boolean;
  /** The last answer. While `pending` it belongs to the text before, and stays until the new one lands. */
  data: T | null;
  error: string | null;
};

/** Searches as you type. A request in flight is only dropped once a newer one replaces it. */
export function useTrackSearch<T>(search: (query: string, signal: AbortSignal) => Promise<T>): TrackSearch<T> {
  const [query, setQueryValue] = useState('');
  const [sent, setSent] = useState<{ text: string } | null>(null);
  const [answer, setAnswer] = useState<{ text: string; data: T | null; error: string | null } | null>(null);
  const text = query.trim();

  const send = useCallback((next: string) => setSent((last) => (last?.text === next ? last : { text: next })), []);

  const clear = useCallback(() => {
    setQueryValue('');
    setSent(null);
    setAnswer(null);
  }, []);

  const setQuery = (value: string) => {
    const next = value.trim();
    if (!next) {
      clear();
      setQueryValue(value);
      return;
    }
    setQueryValue(value);
    // A pasted link is complete already.
    if (/^https?:\/\/\S+$/i.test(next) && next.length - text.length > 8) send(next);
  };

  useEffect(() => {
    if (text.length < MIN_AUTO_LENGTH) return undefined;
    const timer = window.setTimeout(() => send(text), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [send, text]);

  useEffect(() => {
    if (!sent) return undefined;
    const controller = new AbortController();
    search(sent.text, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAnswer({ text: sent.text, data, error: null });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setAnswer({ text: sent.text, data: null, error: cause instanceof Error && cause.message ? cause.message : 'Search failed. Try again.' });
      });
    return () => controller.abort();
  }, [search, sent]);

  // Enter does not wait for the typing pause, and asks again after a failure.
  const submit = () => {
    if (!text) return;
    if (answer?.error && answer.text === text) {
      setAnswer(null);
      setSent({ text });
      return;
    }
    send(text);
  };

  const pending = Boolean(text) && answer?.text !== text && (text.length >= MIN_AUTO_LENGTH || sent?.text === text);
  return { query, setQuery, submit, clear, pending, data: answer?.data ?? null, error: answer?.error ?? null };
}
