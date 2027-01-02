// The apps take new screen files from our own server (C75, DD_APP_UPDATE_REDUCTION_V0_1 2.1). Trial only.
// Nothing happens in a browser, or in an app built without an update address and its public key.
// What is sent: a plain request for update.json. Nothing tells one device from another.
import { RELEASE_VERSION } from '../releaseVersion';
import { newerThan, readUpdate } from './updateFeed';

const base = process.env.EXPO_PUBLIC_KAZU_UPDATE_URL ?? '';
const publicKey = process.env.EXPO_PUBLIC_KAZU_UPDATE_KEY ?? '';

type Bundle = { id: string; version: string; status: string };
type Updater = {
  notifyAppReady(): Promise<unknown>;
  list(): Promise<{ bundles: Bundle[] }>;
  download(options: { url: string; version: string; manifest: { file_name: string; file_hash: string; download_url: string }[] }): Promise<Bundle>;
  next(options: { id: string }): Promise<unknown>;
  setMultiDelay(options: { delayConditions: { kind: 'kill' }[] }): Promise<unknown>;
};
const updater = (): Updater | undefined =>
  (globalThis as { Capacitor?: { Plugins?: { CapacitorUpdater?: Updater } } }).Capacitor?.Plugins?.CapacitorUpdater;

let started = false;
// Called once the screens are up: screens that cannot be drawn never say they are ready,
// and the app goes back to the version before by itself.
export async function startLiveUpdate(): Promise<void> {
  const plugin = updater();
  if (!plugin || started) return;
  started = true;
  try {
    await plugin.notifyAppReady();
    if (!base || !publicKey) return;
    const response = await fetch(base + 'update.json', { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) return;
    const update = await readUpdate(await response.json(), publicKey);
    if (!update || !newerThan(update.version, RELEASE_VERSION)) return;
    const known = (await plugin.list()).bundles.filter(bundle => bundle.version === update.version);
    // A version that failed here is not taken again.
    if (known.some(bundle => bundle.status === 'error')) return;
    const bundle = known.find(item => item.status === 'success' || item.status === 'pending') ?? await plugin.download({
      url: base + 'update.json',
      version: update.version,
      manifest: update.files.map(([name, hash]) => ({ file_name: name, file_hash: hash, download_url: base + 'files/' + hash })),
    });
    // Never in the middle of playing: only after the app has been closed.
    await plugin.setMultiDelay({ delayConditions: [{ kind: 'kill' }] });
    await plugin.next({ id: bundle.id });
  } catch {
    // The app keeps what it has.
  }
}
