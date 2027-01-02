import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

export const approvedAppIconAssets = Object.freeze({
  "favicon.ico": "18ee4e13c3544ded852eef5f754a05f217c600dc06143998982cb6d7886d8985",
  "icon-192.png": "61f5ebb79b04ba96ae37b6a29d923afb12a97b17fad2945305ee57ddd5cd0b2d",
  "icon-180.png": "c1457f6f9541d8b70046a22cedc76f4cb45e73e7b6b477d85d3d0a66fef14721",
  "icon-512.png": "e238b7ae3174381df3c063facaafb8d9eab9d12aca13a7b8c0e0927b54cff391"
});
// Previous approved set is accepted only for verifying/restoring an older published release.
export const previousApprovedAppIconAssets = Object.freeze({
  "favicon.ico": "006ec9311b68264094680f7948e2e8a0822c9db81952dc9e1fe263cf15f636a3",
  "icon-192.png": "e48c1f379a64f3053aa500ba0842e357ecd5fbe200f4c7fcb18a1fdc58ad2149",
  "icon-180.png": "470b2fc989d041e4b37c0bfa4423426da70a18cf3b0ed6410b3fa079f109807e",
  "icon-512.png": "0c50358b686f0b8deec8034098ef5da3a2e65e3b0def5c9b0cd28ba0ae870e35"
});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function installApprovedAppIcons(target, basePath = './') {
  const hashes = {};
  for (const [file, expected] of Object.entries(approvedAppIconAssets)) {
    const source = resolve('public', file);
    const bytes = readFileSync(source);
    if (digest(bytes) !== expected) throw new Error('Approved app icon differs from source: ' + file);
    copyFileSync(source, resolve(target, file));
    hashes[file] = expected;
  }
  const manifest = {
    id: './', name: '数のトビラ', short_name: '数のトビラ',
    start_url: './', scope: './', display: 'standalone', lang: 'ja',
    background_color: '#0c2140', theme_color: '#0c2140',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
  const manifestBytes = JSON.stringify(manifest, null, 2) + '\n';
  writeFileSync(resolve(target, 'manifest.webmanifest'), manifestBytes);
  hashes['manifest.webmanifest'] = digest(manifestBytes);
  const index = resolve(target, 'index.html');
  const original = readFileSync(index, 'utf8');
  if (!original.includes('<head>')) throw new Error('Unable to install app icon metadata');
  const links = [
    '<link rel="icon" type="image/x-icon" href="' + basePath + 'favicon.ico">',
    '<link rel="icon" type="image/png" sizes="192x192" href="' + basePath + 'icon-192.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="' + basePath + 'icon-180.png">',
    '<link rel="manifest" crossorigin="use-credentials" href="' + basePath + 'manifest.webmanifest">',
  ].join('');
  const cleaned = original.replace(/<link\b[^>]*\brel=["'](?:shortcut icon|icon|apple-touch-icon|manifest)["'][^>]*>/gi, '');
  writeFileSync(index, cleaned.replace('<head>', '<head>' + links));
  return hashes;
}
