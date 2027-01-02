// C75: draw the figures that the app has components for into picture data, copied from the screen
// itself, so that a figure can be fixed without rebuilding the app. Writes figuresDir() (private; C76).
// Nothing is sent anywhere. Run it again after a question with such a figure or a component changes.
//
//   node scripts/capture-figures.mjs [--ids <id,...>] [--skip-build]
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { figureSources, figureMark, figuresDir } from './figure-pictures.mjs';
import { writeFixedIcons } from './fixed-icon-font.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
const wanted = option('--ids')?.split(',');
const browser = [process.env.MEASURE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(path => path && existsSync(path));
if (!browser) throw new Error('Edge か Chrome が見つかりません。');

const site = resolve(root, '.expo/measure');
if (!args.includes('--skip-build') || !existsSync(join(site, 'index.html'))) {
  console.log('画面を作っています（数分）…');
  const built = spawnSync(process.execPath, ['node_modules/expo/bin/cli', 'export', '--platform', 'web', '--clear', '--output-dir', '.expo/measure'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, EXPO_NO_DOTENV: '1', EXPO_PUBLIC_KAZU_UI_PREVIEW: '1',
      EXPO_PUBLIC_KAZU_DEV_DRAFTS: '1', EXPO_PUBLIC_KAZU_REVIEW_BUILD: '1' } });
  if (built.status !== 0) throw new Error('画面を作れませんでした。\n' + (built.stdout ?? '') + (built.stderr ?? ''));
}

// The released screens draw some picture characters with their own font: measure with it.
if (!readFileSync(join(site, 'index.html'), 'utf8').includes('KazuIcons')) writeFixedIcons(resolve(root, 'assets/fixed-icons'), site, ['index.html']);

const jobs = (await figureSources()).filter(job => !wanted || wanted.includes(job.id));
console.log(jobs.length + '問の図を写します。');
const page = `<!doctype html><meta charset="utf-8"><body><script src="/figure-harness.js"></script><script>
(async () => {
  await window.capture(await (await fetch('/jobs')).json(), (id, got) => fetch('/result', { method: 'POST', body: JSON.stringify([id, got]) }));
  await fetch('/done', { method: 'POST' });
})();
</script>`;
const types = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.css': 'text/css' };
const results = {};
let finished, heard = Date.now();
const done = new Promise(resolveDone => { finished = resolveDone; });
const server = createServer((request, response) => {
  heard = Date.now();
  const path = decodeURIComponent(new URL(request.url, 'http://local').pathname).replace(/^\/kazu-no-tobira/, '');
  const send = (type, body) => { response.writeHead(200, { 'content-type': type }); response.end(body); };
  if (path === '/capture') return send(types['.html'], page);
  if (path === '/jobs') return send(types['.json'], JSON.stringify(jobs));
  if (path === '/figure-harness.js') return send(types['.js'], readFileSync(resolve(root, 'scripts/figure-harness.js')));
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
const work = mkdtempSync(join(tmpdir(), 'kazu-figures-'));
const child = spawn(browser, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--disable-extensions',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1400,900',
  '--user-data-dir=' + work, 'http://127.0.0.1:' + server.address().port + '/capture'], { stdio: 'ignore' });
const watch = setInterval(() => { if (Date.now() - heard > 120_000) finished(); }, 5000);
await done;
clearInterval(watch);
child.kill();
server.close();
server.closeAllConnections();
await new Promise(wait => setTimeout(wait, 1000));
try { rmSync(work, { recursive: true, force: true }); } catch { /* ブラウザがまだ握っている一時ファイルは残る。 */ }

// One file per stage. The same picture is not written twice.
const folder = figuresDir();
mkdirSync(folder, { recursive: true });
const byStage = new Map(), problems = [];
for (const job of jobs) {
  const got = results[job.id];
  if (!got?.pictures.question || got.warn.length || got.drift > 2) { problems.push([job.id, got ? { warn: got.warn, drift: got.drift } : '写せない']); }
  if (!got?.pictures.question) continue;
  const { question, hint, solution, low } = got.pictures;
  const differs = picture => picture && JSON.stringify(picture) !== JSON.stringify(question);
  const entry = { of: figureMark(job), ...question, ...(differs(hint) ? { hint } : {}), ...(differs(solution) ? { solution } : {}),
    // A low phone lays the figure out tighter: kept only where it is shorter than the shrunk one.
    ...(low && low.height < question.height * low.width / question.width - 6 ? { low } : {}) };
  (byStage.get(job.stageId) ?? byStage.set(job.stageId, {}).get(job.stageId))[job.id] = entry;
}
for (const [stageId, entries] of byStage) {
  const path = join(folder, stageId + '.json');
  const kept = wanted && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const all = { ...kept, ...entries };
  writeFileSync(path, '{\n' + Object.keys(all).sort().map(id => JSON.stringify(id) + ':' + JSON.stringify(all[id])).join(',\n') + '\n}\n');
}
writeFileSync(join(tmpdir(), 'kazu-figures-report.json'), JSON.stringify(problems, null, 1));
console.log(`写した ${Object.keys(results).length} 問、指摘 ${problems.length} 問（${join(tmpdir(), 'kazu-figures-report.json')}）`);
process.exit(problems.length ? 1 : 0);
