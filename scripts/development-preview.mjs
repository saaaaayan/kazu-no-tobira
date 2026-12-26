import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { coordinates } from './release-environment.mjs';
import { allowedOrigins, projectHost } from '../server/environment.mjs';

// The only hosted address a development build may use. It sits behind Cloudflare Access.
export const developmentSite = 'https://dev-game.kazu-no-tobira.com';

export function developmentText(env) {
  const host = projectHost(env.KAZU_SUPABASE_URL);
  const ref = host.split('.')[0];
  const key = env.KAZU_DEV_PUBLISHABLE_KEY;
  const origin = env.KAZU_WEB_ORIGIN;
  if (!origin || !allowedOrigins(origin, new Set()).has(origin) ||
      !(/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) || origin === developmentSite) ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? '') ||
      coordinates[0].includes(ref) || coordinates[1].includes(key)) {
    throw new Error('Provide a separate development project, publishable key and development origin.');
  }
  const [[project], [publicKey], [game], [pages]] = coordinates;
  return text => {
    const result = text.replaceAll(project, ref).replaceAll(publicKey, key)
      .replaceAll('https://' + game, origin).replaceAll('https://' + pages, origin);
    // The development host name contains the game host name, so ignore the exact origin first.
    const rest = result.replaceAll(origin, '');
    if ([project, publicKey, game, pages].some(value => rest.includes(value))) {
      throw new Error('Unexpected hosted coordinate in local preview.');
    }
    return result;
  };
}

// Called only for an explicit local export, before hashing and copying aliases.
export function localizePreview(target, entry, version, transform) {
  const files = [entry, 'index.html', 'admin/index.html'];
  for (const dir of ['account/', 'account/' + version + '/']) {
    for (const file of ['client.mjs','index.html','screen.mjs']) files.push(dir + file);
  }
  for (const file of files) {
    const path = resolve(target, file);
    writeFileSync(path, transform(readFileSync(path, 'utf8')));
  }
}
