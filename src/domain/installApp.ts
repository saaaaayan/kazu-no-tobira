// Putting the game on the home screen or desktop as an app (C68). Chrome and Edge offer it
// once, early: the offer is kept here until the player presses the button. No service worker:
// nothing is cached, so an old version cannot stay behind.
type InstallOffer = Event & { prompt: () => Promise<unknown>; userChoice?: Promise<unknown> };
type Keeper = { offer?: InstallOffer; installed: boolean; listeners: Set<() => void> };
type Host = Window & { kazuInstall?: Keeper };

// The signed-in game runs in a frame; the browser makes the offer to the page around it.
function hostWindow(): Host | undefined {
  if (typeof window === 'undefined' || !window.addEventListener) return undefined;
  try { if (window.top && window.top.location.origin === window.location.origin) return window.top as Host; } catch { /* another site */ }
  return window as Host;
}

export function listenForInstall(host: Host | undefined = hostWindow()): Keeper | undefined {
  if (!host) return undefined;
  if (host.kazuInstall) return host.kazuInstall;
  const keeper: Keeper = { installed: false, listeners: new Set() };
  const changed = () => keeper.listeners.forEach(listener => listener());
  host.addEventListener('beforeinstallprompt', event => { event.preventDefault(); keeper.offer = event as InstallOffer; changed(); });
  host.addEventListener('appinstalled', () => { keeper.installed = true; keeper.offer = undefined; changed(); });
  host.kazuInstall = keeper;
  return keeper;
}

export function subscribeInstall(listener: () => void): () => void {
  const keeper = listenForInstall();
  keeper?.listeners.add(listener);
  return () => { keeper?.listeners.delete(listener); };
}

// 'added': already opened as an app, or just added. 'ready': the browser can ask by itself.
export function installState(host: Host | undefined = hostWindow()): 'added' | 'ready' | 'steps' {
  if (!host) return 'added';
  const standalone = host.matchMedia?.('(display-mode: standalone)').matches
    || (host.navigator as Navigator & { standalone?: boolean })?.standalone === true;
  const keeper = listenForInstall(host);
  if (standalone || keeper?.installed) return 'added';
  return keeper?.offer ? 'ready' : 'steps';
}

// Shows the browser's own question. An offer can be used once.
export async function askInstall(host: Host | undefined = hostWindow()): Promise<void> {
  const keeper = listenForInstall(host);
  const offer = keeper?.offer;
  if (!keeper || !offer) return;
  keeper.offer = undefined;
  try { await offer.prompt(); await offer.userChoice; } catch { /* the steps remain */ }
  keeper.listeners.forEach(listener => listener());
}

// Only chooses the words and which steps to explain.
export type InstallPlatform = 'ios' | 'android' | 'computer' | 'mac-safari' | 'other';
export function installPlatform(userAgent: string, touchPoints = 0): InstallPlatform {
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) return 'ios';
  if (/Android/.test(userAgent)) return 'android';
  if (/Edg\/|Chrome\//.test(userAgent)) return 'computer';
  if (/Macintosh/.test(userAgent) && /Safari\//.test(userAgent)) return 'mac-safari';
  return 'other';
}

// What the button says, by where the app goes on this device (owner, 2027-01-02: 「アプリにする」 was unclear).
export function installLabel(platform: InstallPlatform): string {
  if (platform === 'ios' || platform === 'android') return 'ホーム画面に追加';
  return platform === 'mac-safari' ? 'Dockに追加' : 'デスクトップに追加';
}
