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
// C70: the other environments and the management screen have their own pictures, made from the
// owner-approved 1024px ones (ai-hub assets/env-icons/T20270102-K00-01). The production game keeps
// the approved set above; its files stay at the top of public/, the others under public/app-icons/.
export const environmentAppIconSets = Object.freeze({
  'prod-admin': Object.freeze({ 'favicon.ico': '8b7829a165e0030acafcc6eca6b551c1eba8dd3da742456e1d9763bd38776cb5',
    'icon-192.png': 'e99d1aed3cc44db49faaa8978480d588319062fa6b4c70399fbb4d9390d2b89f',
    'icon-180.png': 'f2a8050143e45f5408c1234b9b1cacd830105f4ea6ecfb1d55993c24fe9ab73d',
    'icon-512.png': 'a26613e6a73c03c57ad37cdc47ede3ebf7d01c81e67da646753e62bc78865314' }),
  'stg-game': Object.freeze({ 'favicon.ico': '4fe6c6337bcce8eebb79b3341d8ee952d3b02a3122e5c4df440113cbe93d0b80',
    'icon-192.png': '42f9d57aac9259cdd7124a795cf47c93d3308b3c07889eba6fc8ecfad63d6a6c',
    'icon-180.png': '99bc6ac49cdcda84f351c20252dd3bc31d614ef537122c05cb19b6d8a9c60169',
    'icon-512.png': '152c63354a403fac8866864b39e080b05580ac4c04ac360a0a922ad8e716241c' }),
  'stg-admin': Object.freeze({ 'favicon.ico': 'd1654ec19ece205e7482b33d4307e654fecf47dc7a34dd0b645bbedbb180f0da',
    'icon-192.png': '7957b75196ff73b1f4ce913163084b5d4d191a7e5c7a1b6c62b1ed676026a61f',
    'icon-180.png': '063269026c0e3f722405d7cadb088749890d56e34ae2cb4a207806ac38088eb8',
    'icon-512.png': '5b3e4a42cddb4bc895f63d7c505a3f4f492d4b82befca68cf00796b1d2923f18' }),
  'dev-game': Object.freeze({ 'favicon.ico': '7353c57ab0690a3e138337c262f6ec3ce60341d55672183aa3c7740e20bd6a66',
    'icon-192.png': 'cd80f0908b0331fa376e6d5eed461467722dbb1bc098268d7764cc643bd650e5',
    'icon-180.png': '696c7974ae608ec300ec403b41f28e7dd1997009999843cbf73816ff96546187',
    'icon-512.png': '81f1e288e665e4245d40e6d66ce8e3fda4ad7d3d00aad947fdc94882aa908ad2' }),
  'dev-admin': Object.freeze({ 'favicon.ico': '0dac992434affcf3d2297d43a1575ae320b756de02a3a8d11cc02106ce29b31a',
    'icon-192.png': 'ba728b69d4905fe1f31067ba7e0c223e0aa48bf81909f6fdac8525fde7d78d95',
    'icon-180.png': '5b18b23d965e2ab3ffd61509a39efc1c27a7c94055f0ffc861e9854da9c53890',
    'icon-512.png': '620f50fde11b1adb6f1d64954530cf0391c80562b9affc58c9736138e7af4cfa' }),
});

// The name tells the environment apart; the production game keeps its name and id.
const prefixes = Object.freeze({ prod: '', stg: 'テスト ', dev: '開発 ' });
export function appName(environment, kind) {
  if (!Object.hasOwn(prefixes, environment)) throw new Error('Unknown app environment: ' + environment);
  return prefixes[environment] + (kind === 'admin' ? '数のトビラ ゲーム管理画面' : '数のトビラ');
}
const shortAdminNames = Object.freeze({ prod: 'ゲーム管理', stg: 'テスト管理', dev: '開発管理' });

export function appManifest(environment, kind) {
  const name = appName(environment, kind);
  return {
    // The management screen is an app of its own: another id, and the scope of its own folder.
    id: kind === 'admin' ? 'admin' : './', name, short_name: kind === 'admin' ? shortAdminNames[environment] : name,
    start_url: './', scope: './', display: 'standalone', lang: 'ja',
    background_color: '#0c2140', theme_color: '#0c2140',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Copies one app's pictures and manifest into `folder` and points its page at them.
function installApp({ folder, page, environment, kind, linkBase }) {
  const own = kind === 'game' && environment === 'prod';
  const set = own ? approvedAppIconAssets : environmentAppIconSets[environment + '-' + kind];
  if (!set) throw new Error('Unknown app environment: ' + environment);
  const name = appName(environment, kind);
  const hashes = {};
  for (const [file, expected] of Object.entries(set)) {
    const source = own ? resolve('public', file) : resolve('public/app-icons', environment + '-' + kind, file);
    const bytes = readFileSync(source);
    if (digest(bytes) !== expected) throw new Error('Approved app icon differs from source: ' + environment + '-' + kind + '/' + file);
    copyFileSync(source, resolve(folder, file));
    hashes[file] = expected;
  }
  const manifestBytes = JSON.stringify(appManifest(environment, kind), null, 2) + '\n';
  writeFileSync(resolve(folder, 'manifest.webmanifest'), manifestBytes);
  hashes['manifest.webmanifest'] = digest(manifestBytes);
  const original = readFileSync(page, 'utf8');
  if (!original.includes('<head>')) throw new Error('Unable to install app icon metadata');
  const links = [
    '<link rel="icon" type="image/x-icon" href="' + linkBase + 'favicon.ico">',
    '<link rel="icon" type="image/png" sizes="192x192" href="' + linkBase + 'icon-192.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="' + linkBase + 'icon-180.png">',
    '<link rel="manifest" crossorigin="use-credentials" href="' + linkBase + 'manifest.webmanifest">',
  ].join('');
  let html = original.replace(/<link\b[^>]*\brel=["'](?:shortcut icon|icon|apple-touch-icon|manifest)["'][^>]*>/gi, '')
    .replace(/<meta name="(?:application-name|apple-mobile-web-app-title)"[^>]*>/g, '');
  // The page title names a browser shortcut and the iPhone home screen. The production game keeps it.
  let meta = '';
  if (!own) {
    if (!/<title>[^<]*<\/title>/.test(html)) throw new Error('Unable to name the app page');
    html = html.replace(/<title>[^<]*<\/title>/, () => '<title>' + name + '</title>');
    meta = '<meta name="application-name" content="' + name + '"><meta name="apple-mobile-web-app-title" content="' + name + '">';
  }
  writeFileSync(page, html.replace('<head>', () => '<head>' + meta + links));
  return hashes;
}

export function installApprovedAppIcons(target, basePath = './', environment = 'prod') {
  return installApp({ folder: target, page: resolve(target, 'index.html'), environment, kind: 'game', linkBase: basePath });
}

// Call after admin/index.html exists. Its links are relative, so that at /admin/ the app's scope is
// /admin/, outside the game's /kazu-no-tobira/, and the two can be installed side by side.
export function installAdminAppIcons(target, environment = 'prod') {
  const folder = resolve(target, 'admin');
  return installApp({ folder, page: resolve(folder, 'index.html'), environment, kind: 'admin', linkBase: './' });
}
