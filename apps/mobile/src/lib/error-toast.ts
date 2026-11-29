import { useEffect, useState } from 'react';

/**
 * One short message at the bottom of the screen when an action did not go through and the
 * screen has no place of its own to say so (e.g. "Check out" without internet). Actions opt in
 * with `meta: { toastError: true }`; the query client calls showErrorToast for them.
 */
type Toast = { id: number; message: string };
let current: Toast | null = null;
let seq = 0;
const listeners = new Set<(t: Toast | null) => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

export function showErrorToast(message: string) {
  current = { id: ++seq, message };
  listeners.forEach((l) => l(current));
  clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    listeners.forEach((l) => l(null));
  }, 4500);
}

export function useErrorToast(): Toast | null {
  const [t, setT] = useState<Toast | null>(current);
  useEffect(() => {
    listeners.add(setT);
    return () => {
      listeners.delete(setT);
    };
  }, []);
  return t;
}
