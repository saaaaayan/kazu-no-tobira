import { BUILD_VERSION } from '../buildVersion';

// Prototype builds stamp the commit via the Expo environment; production uses BUILD_VERSION.
const currentBuild = process.env.EXPO_PUBLIC_KAZU_UI_PREVIEW_SHA || BUILD_VERSION;
const isCommit = (value: string) => /^[a-f0-9]{40}$/.test(value);

// Asks the site which build is published. 'unknown' when it cannot be told.
export async function publishedBuild(): Promise<{ state: 'latest' | 'unknown' } | { state: 'newer'; build: string }> {
  if (!isCommit(currentBuild)) return { state: 'unknown' };
  try {
    const endpoint = new URL('version.json', new URL('.', window.location.href));
    endpoint.searchParams.set('check', String(Date.now()));
    const response = await fetch(endpoint.toString(), { cache: 'no-store' });
    if (!response.ok) return { state: 'unknown' };
    const published = await response.json() as { version?: unknown };
    if (typeof published.version !== 'string' || !isCommit(published.version)) return { state: 'unknown' };
    return published.version === currentBuild ? { state: 'latest' } : { state: 'newer', build: published.version };
  } catch {
    // A transient connection error should never block children's math practice.
    return { state: 'unknown' };
  }
}

export function freshPage(build: string): string {
  const fresh = new URL(window.location.href);
  fresh.searchParams.set('release', build.slice(0, 12));
  return fresh.toString();
}
