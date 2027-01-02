// 開発に入れる前の全問の機械測定（RULES「直したら確かめ直すまで終わりにしない」、2027-01-02）。
// 図の寄り、図の字の大きさ、語や式の途中の改行、図の字と図どうしの重なり、横はみ出し、1画面に収まるかを測る。
// 開発・テスト・本番には何も出さず、何も書き込まない。秘密の設定も読まない。写真で見る確認の代わりにはならない。
//
//   node scripts/measure-full.mjs --all                         下書きの全問、360×620の開いた直後
//   node scripts/measure-full.mjs --ids <id,...> --scenes all --size 360x620,1280x800   直した問題
//   追加の指定：--skip-build（直前に作った画面を使う）、--out <結果.json>
//
// 指摘か測れない問題があれば、終了コード 1。
import { writeFixedIcons } from './fixed-icon-font.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { versionOf, writeDevDrafts } from './dev-draft-banks.mjs';
import { draftsDir } from './drafts-dir.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
const sizes = (option('--size') ?? '360x620').split(',').map(size => size.split('x').map(Number));
const importFile = option('--import');
const wanted = option('--ids')?.split(',');
if (!importFile && !wanted && !args.includes('--all')) {
  console.error('--import <file>、--ids <id,...>、--all のどれかを指定してください。');
  process.exit(2);
}

const browser = [process.env.MEASURE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(path => path && existsSync(path));
if (!browser) throw new Error('Edge か Chrome が見つかりません。MEASURE_BROWSER に場所を指定してください。');

const work = mkdtempSync(join(tmpdir(), 'kazu-measure-'));
const site = resolve(root, '.expo/measure');

// 1. 画面を手元に作る（管理画面の「小さい画面」の枠を使うので、本体のコードは変えない）。
if (!args.includes('--skip-build') || !existsSync(join(site, 'index.html'))) {
  console.log('画面を作っています（数分）…');
  const built = spawnSync(process.execPath, ['node_modules/expo/bin/cli', 'export', '--platform', 'web', '--clear', '--output-dir', '.expo/measure'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, EXPO_NO_DOTENV: '1', EXPO_PUBLIC_KAZU_UI_PREVIEW: '1',
      EXPO_PUBLIC_KAZU_DEV_DRAFTS: '1', EXPO_PUBLIC_KAZU_REVIEW_BUILD: '1' } });
  if (built.status !== 0) throw new Error('画面を作れませんでした。\n' + (built.stdout ?? '') + (built.stderr ?? ''));
}

// 2. 下書きの写しに直しを重ねて、問題データを作る。元のファイルは変えない。
const drafts = join(work, 'drafts');
cpSync(draftsDir(), drafts, { recursive: true });
const imported = importFile ? JSON.parse(readFileSync(resolve(importFile), 'utf8')) : [];
for (const { id, beforeVersion, question } of imported) {
  const name = /^draft:(toc\.\w+\.[nts]\d\d):\d+$/.exec(id)?.[1];
  if (!name || !question) throw new Error('import.json の項目を読めません：' + id);
  const paths = [join(drafts, name + '.json'), join(drafts, 'add', name + '.json')].filter(existsSync);
  if (!paths.length) throw new Error('下書きがありません：' + name);
  const files = paths.map(path => ({ path, json: JSON.parse(readFileSync(path, 'utf8')) }));
  const hit = files.find(file => file.json.questions.some(item => item.id === id)) ?? files[0];
  const at = hit.json.questions.findIndex(item => item.id === id);
  if (at >= 0 && beforeVersion && versionOf(hit.json.questions[at]) !== beforeVersion) console.log('注意：原本が変わっています ' + id);
  const next = { ...question, id };
  if (at >= 0) hit.json.questions[at] = next; else hit.json.questions.push(next);
  writeFileSync(hit.path, JSON.stringify(hit.json));
}
writeDevDrafts(drafts, work);

process.env.EXPO_PUBLIC_KAZU_DEV_DRAFTS = '1';
// The released screens draw some picture characters with their own font: measure with it.
if (!readFileSync(join(site, 'index.html'), 'utf8').includes('KazuIcons')) writeFixedIcons(resolve(root, 'assets/fixed-icons'), site, ['index.html']);

// Preschool questions are made in code; they are measured too (C75).
const { preschoolBanks } = await import('./preschool-banks.mjs');
for (const bank of preschoolBanks()) writeFileSync(join(work, 'dev-drafts', bank.stageId.slice(4) + '.json'), JSON.stringify(bank));
const { worldGrades, worldIslands } = await import('../src/domain/worldCatalog.ts');
const { devBankName } = await import('../src/domain/devDrafts.ts');
const only = new Set(wanted ?? imported.map(item => item.id));
const jobs = [];
for (const file of readdirSync(join(work, 'dev-drafts'))) {
  const [, gradeId, road, number] = /^(\w+)\.([nts])(\d\d)\.json$/.exec(file) ?? [];
  if (!gradeId) continue;
  const order = Number(number) + (road === 'n' ? -1 : road === 't' ? 49 : 69);
  // Preschool places are numbered their own way.
  const stage = gradeId === 'preschool' ? worldIslands.find(island => island.id === 'preschool').stages.find(item => devBankName(item.order, 'preschool') + '.json' === file)
    : worldGrades.find(grade => grade.id === gradeId).stages[order];
  JSON.parse(readFileSync(join(work, 'dev-drafts', file), 'utf8')).questions.forEach((question, i) => {
    if (only.size && !only.has(question.id)) return;
    jobs.push({ stage, question, run: 1, allAtOnce: false, asPlayed: { index: i % stage.questions, total: stage.questions } });
  });
}
const missing = [...only].filter(id => !jobs.some(job => job.question.id === id));
if (missing.length) console.log('下書きに無いID：' + missing.join(' '));
if (!jobs.length) throw new Error('測る問題がありません。');
console.log(jobs.length + '問を ' + sizes.map(size => size.join('×')).join('と') + ' で測ります。');

// 3. ブラウザを画面なしで開き、管理画面の枠に1問ずつ出して測る。
const page = `<!doctype html><meta charset="utf-8"><body><script>
(async () => {
  window.SIZES = ${JSON.stringify(sizes)};
  window.ALL_SCENES = ${option('--scenes') === 'all'};
  window.SETTLE = 400;
  const list = await (await fetch('/jobs')).json();
  window.JOBS = list.map((data, no) => ({ no, data }));
  const script = document.createElement('script');
  script.src = '/screen-harness.js';
  script.onload = async () => {
    await window.H.run((id, got) => fetch('/result', { method: 'POST', body: JSON.stringify([id, got]) }), 3);
    await fetch('/done', { method: 'POST' });
  };
  document.body.appendChild(script);
})();
</script>`;
const types = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.css': 'text/css' };
const results = {};
let finished;
const done = new Promise(resolveDone => { finished = resolveDone; });
let heard = Date.now();
const server = createServer((request, response) => {
  heard = Date.now();
  const path = decodeURIComponent(new URL(request.url, 'http://local').pathname).replace(/^\/kazu-no-tobira/, '');
  const send = (type, body) => { response.writeHead(200, { 'content-type': type }); response.end(body); };
  if (path === '/measure') return send(types['.html'], page);
  if (path === '/jobs') return send(types['.json'], JSON.stringify(jobs));
  if (path === '/screen-harness.js') return send(types['.js'], readFileSync(resolve(root, 'scripts/screen-harness.js')));
  if (path === '/result' || path === '/done') {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', chunk => { body += chunk; });
    return request.on('end', () => {
      send('text/plain', 'ok');
      if (path === '/done') return finished();
      const [id, got] = JSON.parse(body);
      results[id] = got;
      if (Object.keys(results).length % 100 === 0) console.log(Object.keys(results).length + ' / ' + jobs.length);
    });
  }
  let file = join(site, path);
  if (!file.startsWith(site) || !existsSync(file) || statSync(file).isDirectory()) file = join(site, 'index.html');
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
});
await new Promise(listening => server.listen(0, '127.0.0.1', listening));
const child = spawn(browser, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--disable-extensions',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--window-size=1400,900', '--user-data-dir=' + join(work, 'browser'),
  'http://127.0.0.1:' + server.address().port + '/measure'], { stdio: 'ignore' });
const watch = setInterval(() => { if (Date.now() - heard > 120_000) finished(); }, 5000);
await done;
clearInterval(watch);
child.kill();
server.close();
server.closeAllConnections();
await new Promise(wait => setTimeout(wait, 1000));
try { rmSync(work, { recursive: true, force: true }); } catch { /* ブラウザがまだ握っている一時ファイルは残る。 */ }

// 4. 指摘を種類ごとに数える。ボタンの大きさは共通部品の別の話なので数えない。
const kinds = {}, flagged = {};
for (const [id, got] of Object.entries(results)) {
  for (const [size, scenes] of Object.entries(got)) for (const [scene, notes] of Object.entries(scenes)) for (const note of [notes].flat()) {
    if (/^(44px|欠け:〇)/.test(note) || (scene === 'right' && /^横はみ出し 3px/.test(note))) continue;
    const side = /^図の左右の差 (-?\d+)px/.exec(note);
    if (side && Math.abs(Number(side[1])) < 30) continue;
    const kind = note.replace(/[:：].*$/s, '').replace(/ -?[\d.]+(px)?.*$/, '');
    (kinds[kind] ??= new Set()).add(id);
    (flagged[id] ??= []).push(size + ' ' + scene + ' ' + note);
  }
}
const unread = jobs.map(job => job.question.id).filter(id => !results[id]);
const out = option('--out') ?? join(tmpdir(), 'kazu-measure-full.json');
writeFileSync(out, JSON.stringify({ measured: Object.keys(results).length, unread, flagged }, null, 1));
console.log('測った ' + Object.keys(results).length + '問、指摘あり ' + Object.keys(flagged).length + '問、測れない ' + unread.length + '問');
for (const [kind, ids] of Object.entries(kinds)) console.log(`${kind}：${ids.size}問（${[...ids].slice(0, 5).map(id => id.slice(10)).join(' ')}）`);
console.log('結果 ' + out);
process.exit(Object.keys(flagged).length || unread.length ? 1 : 0);
