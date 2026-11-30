/**
 * Taps on the bottom menu, for every tab screen to hear (sent from the tabs layout). A screen
 * uses it to go back to the top: when its own tab is tapped again, or when another tab is chosen
 * (so it opens at the top next time). Opening a detail screen is not a tab tap, so lists keep
 * their place when coming back from a detail.
 */
type Listener = (targetKey: string | undefined) => void;
const listeners = new Set<Listener>();

export function emitTabPress(targetKey: string | undefined) {
  listeners.forEach((l) => l(targetKey));
}

export function onTabPress(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
