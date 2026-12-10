import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";

export interface AsyncState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
  setData: (updater: (current: T | undefined) => T | undefined) => void;
}

/** Load data for a page and expose loading / error / reload. Ignores stale responses. */
export function useAsync<T>(load: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [data, setDataState] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    const call = ++latest.current;
    setLoading(true);
    setError(null);
    load()
      .then((value) => {
        if (call === latest.current) setDataState(value);
      })
      .catch((err: unknown) => {
        if (call === latest.current) setError(err instanceof Error ? err.message : "Unexpected error.");
      })
      .finally(() => {
        if (call === latest.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((updater: (current: T | undefined) => T | undefined) => setDataState(updater), []);
  return { data, error, loading, reload, setData };
}

/** Errors as plain text for toasts. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** A text input value that only updates the URL/filter after typing pauses. */
export function useDebouncedInput(value: string, onCommit: (next: string) => void, delay = 300) {
  const [text, setText] = useState(value);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => commit.current(text), delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, delay]);
  return [text, setText] as const;
}
