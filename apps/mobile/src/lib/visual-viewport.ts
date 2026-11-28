import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Web on phones: the part of the screen left visible above the on-screen keyboard. The page itself
 * does not shrink when the keyboard opens (iPhone), so a chat sizes itself to this instead.
 * Null where it does not apply (apps, desktop browsers without the API).
 */
export function useVisualViewport(): { height: number; top: number } | null {
  const vv = Platform.OS === 'web' && typeof window !== 'undefined' ? window.visualViewport : null;
  const read = () => (vv ? { height: Math.round(vv.height), top: Math.round(vv.offsetTop) } : null);
  const [box, setBox] = useState(read);
  useEffect(() => {
    if (!vv) return;
    const update = () => setBox(read());
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [vv]);
  return box;
}
