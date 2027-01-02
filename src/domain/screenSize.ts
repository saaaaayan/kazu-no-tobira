// How large the game shows itself, kept in this browser for guests and players alike (C68).
// 'fit' is the whole window, as before. 'fixed' is always the size of a phone, in the middle
// of a larger window; a window smaller than that is used whole, so nothing sticks out.
export type ScreenSize = 'fit' | 'fixed';
export const screenSizeKey = 'kazu.screenSize';
export const fixedScreen = { width: 390, height: 780 };

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const listeners = new Set<() => void>();
let unsaved: ScreenSize | undefined; // storage refused: the choice lasts while the page is open

function browserStore(): Store | undefined {
  try { return typeof window === 'undefined' ? undefined : window.localStorage; } catch { return undefined; }
}

export function readScreenSize(store: Store | undefined = browserStore()): ScreenSize {
  if (unsaved) return unsaved;
  try { return store?.getItem(screenSizeKey) === 'fixed' ? 'fixed' : 'fit'; } catch { return 'fit'; }
}

export function chooseScreenSize(size: ScreenSize, store: Store | undefined = browserStore()): void {
  try {
    if (!store) throw new Error('no storage');
    store.setItem(screenSizeKey, size);
    unsaved = undefined;
  } catch { unsaved = size; }
  listeners.forEach(listener => listener());
}

// Also follows another tab or frame of this browser: the signed-in game runs in a frame.
export function subscribeScreenSize(listener: () => void): () => void {
  listeners.add(listener);
  const web = typeof window !== 'undefined' && Boolean(window.addEventListener);
  if (web) window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    if (web) window.removeEventListener('storage', listener);
  };
}

export function screenViewport<T extends { width: number; height: number }>(window: T, fixed: boolean): T {
  return fixed ? { ...window, width: Math.min(window.width, fixedScreen.width), height: Math.min(window.height, fixedScreen.height) } : window;
}
