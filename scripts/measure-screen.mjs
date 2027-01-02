// 問題の画面が小さいスマホ（360×620）の1画面に収まるかを、手元で機械的に測る（指針 1-10）。
// 開発・テスト・本番には何も出さず、何も書き込まない。秘密の設定も読まない。
//
//   node scripts/measure-screen.mjs --import <import.json>   未反映の直し・新しい問題だけを測る
//   node scripts/measure-screen.mjs --ids draft:toc.e2.n16:010,draft:toc.e1.t20:010
//   node scripts/measure-screen.mjs --all                    下書きの全問（時間がかかる）
//   追加の指定：--size 1280x800（PCの大きさ）、--skip-build（直前に作った画面を使う）
//
// import.json は [{ id, question }]（beforeVersion があれば原本との食い違いを知らせる）。
// はみ出した問題か測れない問題があれば、終了コード 1。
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
const [width, height] = (option('--size') ?? '360x620').split('x').map(Number);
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
const { worldGrades } = await import('../src/domain/worldCatalog.ts');
const only = new Set(wanted ?? imported.map(item => item.id));
const jobs = [];
for (const file of readdirSync(join(work, 'dev-drafts'))) {
  const [, gradeId, road, number] = /^(\w+)\.([nts])(\d\d)\.json$/.exec(file) ?? [];
  if (!gradeId) continue;
  const order = Number(number) + (road === 'n' ? -1 : road === 't' ? 49 : 69);
  const stage = worldGrades.find(grade => grade.id === gradeId).stages[order];
  JSON.parse(readFileSync(join(work, 'dev-drafts', file), 'utf8')).questions.forEach((question, i) => {
    if (only.size && !only.has(question.id)) return;
    jobs.push({ stage, question, run: 1, allAtOnce: false, asPlayed: { index: i % stage.questions, total: stage.questions } });
  });
}
const missing = [...only].filter(id => !jobs.some(job => job.question.id === id));
if (missing.length) console.log('下書きに無いID：' + missing.join(' '));
if (!jobs.length) throw new Error('測る問題がありません。');
console.log(jobs.length + '問を ' + width + '×' + height + ' で測ります。');

// 3. ブラウザを画面なしで開き、1問ずつ枠に出して高さを読む。
const page = `<!doctype html><meta charset="utf-8"><body><script type="module">
const W=${width}, H=${height};
const jobs=await (await fetch('/jobs')).json();
let next=0;
const pause=ms=>new Promise(done=>setTimeout(done,ms));
async function measure(job){
  const frame=document.createElement('iframe');
  frame.style.cssText='border:0;width:'+W+'px;height:'+H+'px';
  const receive=event=>{ if(event.source===frame.contentWindow && event.data?.kazuFrameReady) frame.contentWindow.postMessage({kazuFrame:job},location.origin); };
  addEventListener('message',receive);
  frame.src='/admin?kazuFrame=1';
  document.body.appendChild(frame);
  let over=null, last, same=0;
  for(let t=0;t<100 && same<5;t++){
    await pause(200);
    const doc=frame.contentDocument, win=frame.contentWindow;
    if(!doc?.querySelector('[data-testid="question-optional-tool"],[data-testid="kazu-inline-choice-panel"]')) continue;
    const scroll=[...doc.querySelectorAll('div')].filter(e=>/auto|scroll/.test(win.getComputedStyle(e).overflowY)&&e.clientHeight>H/2).pop();
    if(!scroll) continue;
    const memo=scroll.querySelector('[data-testid="question-optional-tool"]');
    over=memo&&W<600 ? memo.getBoundingClientRect().top-scroll.getBoundingClientRect().top+scroll.scrollTop-scroll.clientHeight
      : scroll.scrollHeight-(memo?memo.offsetHeight:0)-scroll.clientHeight;
    same=over===last?same+1:0; last=over;
  }
  removeEventListener('message',receive); frame.remove();
  await fetch('/result',{method:'POST',body:JSON.stringify([job.question.id,over])});
}
await Promise.all([1,2,3].map(async()=>{ while(next<jobs.length) await measure(jobs[next++]); }));
await fetch('/done',{method:'POST'});
</script>`;
const types = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.css': 'text/css' };
const results = [];
let finished;
const done = new Promise(resolveDone => { finished = resolveDone; });
let heard = Date.now();
const server = createServer((request, response) => {
  heard = Date.now();
  const path = decodeURIComponent(new URL(request.url, 'http://local').pathname).replace(/^\/kazu-no-tobira/, '');
  const send = (type, body) => { response.writeHead(200, { 'content-type': type }); response.end(body); };
  if (path === '/measure') return send(types['.html'], page);
  if (path === '/jobs') return send(types['.json'], JSON.stringify(jobs));
  if (path === '/result' || path === '/done') {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    return request.on('end', () => {
      send('text/plain', 'ok');
      if (path === '/done') return finished();
      results.push(JSON.parse(body));
      if (results.length % 50 === 0) console.log(results.length + ' / ' + jobs.length);
    });
  }
  let file = join(site, path);
  if (!file.startsWith(site) || !existsSync(file) || statSync(file).isDirectory()) file = join(site, 'index.html');
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
});
await new Promise(listening => server.listen(0, '127.0.0.1', listening));
const child = spawn(browser, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--disable-extensions',
  '--window-size=' + Math.max(1400, width) + ',' + Math.max(900, height), '--user-data-dir=' + join(work, 'browser'),
  'http://127.0.0.1:' + server.address().port + '/measure'], { stdio: 'ignore' });
const watch = setInterval(() => { if (Date.now() - heard > 90_000) finished(); }, 5000);
await done;
clearInterval(watch);
child.kill();
server.close();
server.closeAllConnections();
await new Promise(wait => setTimeout(wait, 1000));
try { rmSync(work, { recursive: true, force: true }); } catch { /* ブラウザがまだ握っている一時ファイルは残る。 */ }

const over = results.filter(([, px]) => px !== null && px > 2).sort((a, b) => b[1] - a[1]);
const unread = jobs.map(job => job.question.id).filter(id => !results.some(([done_, px]) => done_ === id && px !== null));
console.log('収まった ' + (jobs.length - over.length - unread.length) + '問、はみ出し ' + over.length + '問、測れない ' + unread.length + '問');
for (const [id, px] of over) console.log('はみ出し ' + id + ' ' + px + 'px');
for (const id of unread) console.log('測れない ' + id);
process.exit(over.length || unread.length || missing.length ? 1 : 0);
