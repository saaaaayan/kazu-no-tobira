// Writes what the apps take as an update (C75 trial): update.json and files/<sha256> for each screen file.
//   node scripts/make-live-update.mjs <built screens> <out> <signing key file>
// The signing key (JWK, ECDSA P-256) is kept outside the repository and is never printed.
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { RELEASE_VERSION } from '../src/releaseVersion.ts';

export function updateOf(site, version, key) {
  const files = readdirSync(site, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
    .map(entry => relative(site, join(entry.parentPath, entry.name)).split(sep).join('/')).sort()
    .map(name => [name, createHash('sha256').update(readFileSync(join(site, name))).digest('hex')]);
  const payload = JSON.stringify({ version, files });
  return { payload, signature: sign('sha256', Buffer.from(payload), { key, dsaEncoding: 'ieee-p1363' }).toString('base64') };
}

if (process.argv[1]?.endsWith('make-live-update.mjs')) {
  const [site, out, keyFile] = process.argv.slice(2);
  if (!site || !out || !keyFile) throw new Error('Usage: make-live-update.mjs <screens> <out> <signing key file>');
  const key = createPrivateKey({ key: JSON.parse(readFileSync(keyFile, 'utf8')), format: 'jwk' });
  const update = updateOf(site, RELEASE_VERSION, key);
  mkdirSync(join(out, 'files'), { recursive: true });
  for (const [name, hash] of JSON.parse(update.payload).files) {
    if (!existsSync(join(out, 'files', hash))) copyFileSync(join(site, name), join(out, 'files', hash));
  }
  writeFileSync(join(out, 'update.json'), JSON.stringify(update));
  console.log('update ' + RELEASE_VERSION + ': ' + JSON.parse(update.payload).files.length + ' files');
}
