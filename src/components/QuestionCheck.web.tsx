import { ruby } from './Ruby';
import { rubyBase } from '../domain/ruby';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BankQuestion } from '../domain/questionBank';
import { hasStageBank } from '../domain/questionBank';
import { worldGrades, worldIslands, type WorldStage } from '../domain/worldCatalog';
import { preparing } from '../domain/serverStages';
import { hasDevDraftRound, devDraftTitle, devDraftOrder, fetchDevBank, questionDatabaseEnabled } from '../domain/devDrafts';
import { uiPreviewBank, uiPreviewRound } from '../domain/uiPreviewRound';
import { stageLabels, stageDisplayTitle } from '../domain/stageStructure';
import { WITHDRAWN, deviceLabels, NO_STATES, fingerprint, checkTallies, ownerCheckable, oldPreschool, fixReport, historyLine, duplicateIds, csvLine, contentLabels, contentState, stageText, type ContentState, type Progress, type Check, type CheckRecord, type CheckResult, type CheckState, forRandom } from '../domain/questionChecks';
import { ReviewQuestionPreview } from '../FullAdventure';
import SmallScreenPreview from './SmallScreenPreview';
import { fullQuestionId, questionIdLabel, shownId } from '../domain/questionIdLabel';
import DeviceChoices, { DEVICE_NAMES, type Device, type DeviceResult, type DeviceStates } from './DeviceChoices.web';
import { useStripBottom } from './useStripBottom.web';
import { QuestionRow, QuestionRowHeader, type RowData } from './QuestionRow.web';
import { CheckCounts, CheckToolbar, StageButtons, shortStage } from './QuestionCheckToolbar.web';
import OwnerDevicePanel from './OwnerDevicePanel.web';
import QuestionAllAtOnce from './QuestionAllAtOnce.web';
import { QuestionDiagram } from './QuestionSupport';
import { onlineBankFetch } from '../domain/onlineReview.web';

type AdminApi = <T>(path: string, body?: unknown, signal?: AbortSignal) => Promise<T>;
const LOCAL_KEY = 'kazu-no-tobira:question-checks:v1';
const panel = { background: '#fff', color: '#172846', border: '1px solid #cbd5e1', borderRadius: 12, padding: 14, margin: '12px 0' };
const button = { border: '1px solid #8495b3', borderRadius: 8, background: '#f4f7fc', color: '#172846', minHeight: 42, padding: '8px 14px', cursor: 'pointer' };
const stateColor: Record<CheckState, string> = { unchecked: '#e2e8f0', ok: '#c8ecd5', fix: '#ffd4cc', changed: '#ffe9b0' };
const contentColor: Record<ContentState, string> = { none: '#e2e8f0', reviewing: '#ffe9b0', fail: '#ffd4cc', pass: '#c8ecd5' };
const chip = (color: string) => ({ background: color, color: '#172846', borderRadius: 6, padding: '2px 8px', whiteSpace: 'nowrap' as const, fontSize: 12 });

// The admin page sits at <game>/admin/; the question files sit at <game>/.
const gameRoot = () => new URL(window.location.pathname.replace(/admin\/?$/, ''), window.location.origin);
async function file(path: string): Promise<BankQuestion[]> {
  const response = await fetch(new URL(path, gameRoot()), { cache: 'no-cache' });
  if (!response.ok) throw new Error('問題を読み込めませんでした。');
  return (await response.json() as { questions: BankQuestion[] }).questions;
}

async function draftBank(name: string): Promise<BankQuestion[]> {
  if (!questionDatabaseEnabled) return (await fetchDevBank(name)).questions;
  const response = await onlineBankFetch(name);
  if (!response.ok) throw new Error('問題を読み込めませんでした。');
  return (await response.json() as { questions: BankQuestion[] }).questions;
}

const draftName = (stage: WorldStage) => {
  const [road, number] = stage.order < 50 ? ['n', stage.order + 1] : stage.order < 70 ? ['t', stage.order - 49] : ['s', stage.order - 69];
  return stage.gradeId + '.' + road + String(number).padStart(2, '0');
};
// Kept while the page stays open, so going back to the list or to a range seen before asks nothing.
const bankCache = new Map<string, { at: number; list: BankQuestion[] }>();
const cached = (id: string) => { const hit = bankCache.get(id); return hit && Date.now() - hit.at < 10 * 60_000 ? hit.list : undefined; };
const keep = (id: string, list: BankQuestion[]) => bankCache.set(id, { at: Date.now(), list });
// The database banks of several stages in one request.
async function fetchTogether(stages: WorldStage[]) {
  const wanted = stages.filter(stage => !cached(stage.id) && inDatabase(stage));
  if (!questionDatabaseEnabled || wanted.length < 2) return;
  const response = await onlineBankFetch(wanted.map(draftName).join(',toc.'));
  if (!response.ok) return;
  const { banks } = await response.json() as { banks?: Record<string, BankQuestion[]> };
  for (const stage of wanted) { const list = banks?.['toc.' + draftName(stage)]; if (list) keep(stage.id, list); }
}

// The preschool island, then the school grades.
const grades = [worldIslands.find(item => item.id === 'preschool')!, ...worldGrades];
// Preschool questions are made in code and loaded into the database (C62): the list reads them from there,
// as what the server asks a child. A place still being made has none.
const inDatabase = (stage: WorldStage) => hasDevDraftRound(stage.gradeId, stage.kind, stage.order) ||
  (questionDatabaseEnabled && stage.gradeId === 'preschool' && !preparing(stage.gradeId, stage.kind === 'extra' ? 't' : 'n', stage.order - 49));

/** The questions the game in this environment serves for a stage. */
async function stageQuestions(stage: WorldStage): Promise<BankQuestion[]> {
  if (inDatabase(stage)) return draftBank(draftName(stage));
  // A preschool place still being made.
  if (questionDatabaseEnabled && stage.gradeId === 'preschool') return [];
  if (stage.gradeId === 'e1' && stage.kind === 'normal') return uiPreviewRound(stage, () => 0);
  if (hasStageBank(stage.id)) return file('question-banks/' + stage.id + '.v1.json');
  return uiPreviewBank(stage);
}

const stageName = (stage: WorldStage) => {
  const number = stage.kind === 'normal' ? String(stage.order + 1).padStart(2, '0')
    : stage.kind === 'extra' ? '試' + Number(stage.id.slice(stage.id.lastIndexOf('.') + 2)) : '伝' + Number(stage.id.slice(-2));
  return number + ' ' + rubyBase(devDraftTitle(stage.gradeId, stage.kind, stage.order) ?? stageDisplayTitle(stage));
};

type Item = { stage: WorldStage; question: BankQuestion };

// The map pin of a bank name such as toc.e2.n14.
function pinOf(name: string) {
  const [, gradeId, road, number] = /toc\.(\w+)\.([nts])(\d\d)(?::\d+)?$/.exec(name) ?? [];
  if (!gradeId) return undefined;
  const order = Number(number) + (road === 'n' ? -1 : road === 't' ? 49 : 69);
  const stage = grades.find(item => item.id === gradeId)?.stages[order];
  return stage && { gradeId, stage };
}

// ?q=<question ID> opens that question directly. Draft IDs carry the stage they were written for.
function linked() {
  const id = fullQuestionId(new URLSearchParams(window.location.search).get('q') ?? '');
  const pin = /^draft:toc\.\w+\.[nts]\d\d:\d+$/.test(id) ? pinOf(id) : undefined;
  return pin && { id, ...pin };
}
const when = (value: string) => new Date(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
// The environment strip of dev and test sits above everything.
const PAGE = 100;
const readLocal = (): Check[] => { try { return JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? '[]') as Check[]; } catch { return []; } };
const writeLocal = (list: Check[]) => window.localStorage.setItem(LOCAL_KEY, JSON.stringify(list));

const CHANGE_LABELS = { question: '問題文', choices: '選択肢', answer: '答え', hints: 'ヒント', explanation: '解説', diagram: '図' } as const;
function changes(old: Record<string, unknown>, now: Record<string, unknown>) {
  const text = (value: unknown) => Array.isArray(value) ? value.join('／') : String(value ?? '');
  const found = (Object.keys(CHANGE_LABELS) as (keyof typeof CHANGE_LABELS)[]).filter(key => JSON.stringify(old[key]) !== JSON.stringify(now[key]));
  if (!found.length) return <p style={{ margin: '4px 0' }}>問題文・選択肢・答え・ヒント・解説・図は同じです。</p>;
  return found.map(key => <p key={key} style={{ margin: '4px 0' }}><b>{CHANGE_LABELS[key]}</b>：{key === 'diagram' ? '変わりました。' : <>{rubyBase(text(old[key]))}<br/>→ {rubyBase(text(now[key]))}</>}</p>);
}

export default function QuestionCheck({ api, onPlaying }: { api: AdminApi; onPlaying: (playing: boolean) => void }) {
  const [link] = useState(linked);
  const pendingLink = useRef(link?.id);
  const [gradeId, setGradeId] = useState(link?.gradeId ?? 'e1');
  const [kind, setKind] = useState<'' | WorldStage['kind']>('');
  // '' means every grade, or every stage of the chosen range.
  const [stageId, setStageId] = useState<string>(() => link?.stage.id ?? grades.find(item => item.id === 'e1')!.stages[0].id);
  const [allAtOnce, setAllAtOnce] = useState(false);
  const [tiles, setTiles] = useState(false);
  const [pcFilter, setPcFilter] = useState<'' | DeviceResult>('');
  const [phoneFilter, setPhoneFilter] = useState<'' | DeviceResult>('');
  // What each device says about every question with a press.
  const [states, setStates] = useState<Record<string, DeviceStates>>({});
  const [statesRead, setStatesRead] = useState(false);
  // The devices whose state comes from play, not from a press.
  const [played, setPlayed] = useState<Record<string, Device[]>>({});
  const [aiFilter, setAiFilter] = useState<'' | 'ok' | 'fix' | 'none'>('');
  const [contentFilter, setContentFilter] = useState<'' | ContentState>('');
  const [stageFilter, setStageFilter] = useState('');
  const [readAt, setReadAt] = useState('');
  const [sort, setSort] = useState<'id' | 'play' | 'new' | 'edited'>('id');
  const [query, setQuery] = useState('');
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [shared, setShared] = useState<boolean>();
  // Pressed after something could not be read: the records are read again, never typed without them.
  const [reread, setReread] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState('');
  const [page, setPage] = useState(0);
  const [playing, setPlaying] = useState<{ stage: WorldStage; question: BankQuestion; random: boolean; run: number; device?: Device }>();
  const [comment, setComment] = useState('');
  const [history, setHistory] = useState<CheckRecord[]>([]);
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  // 本人の確認: the same screen as a question opened from the list; only which one comes next differs.
  const [owner, setOwner] = useState<{ seen: { stage: WorldStage; question: BankQuestion }[]; at: number; ids?: string[]; device: Device }>();
  // Questions sent back and changed since, and what one of them said before.
  const [fixed, setFixed] = useState<Record<string, { devices: Device[] }>>({});
  const [fixedOnly, setFixedOnly] = useState(false);
  const [before, setBefore] = useState<{ id: string; body: Record<string, unknown> }>();
  // A press shows at once; the saves go to the server one after another.
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const unsaved = useRef(0);
  // The owner's check reads every question to say what is next, which takes seconds. It is read behind
  // the presses, one reading at a time, and what it said last is kept with the presses saved before it.
  type Asked = { id: string; stageId: string; review: string; screen: string; state: DeviceStates } | null;
  type OwnerPlan = { next: Asked; remaining: { phone: number; pc: number } };
  type OwnerView = OwnerPlan & { after?: OwnerPlan };
  const saved = useRef(0);
  const looking = useRef<Promise<unknown>>(Promise.resolve());
  const looked = useRef<{ device: Device; view: OwnerView; saved: number; at: number }>(undefined);
  const checksRef = useRef<Record<string, Check>>({});
  const known = useRef<{ id: string; review: string; screen: string; state: DeviceStates }>(undefined);
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => { if (unsaved.current) event.preventDefault(); };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, []);
  // How many the owner's check screen still has to ask: read again each time it is closed.
  const [ownerLeft, setOwnerLeft] = useState<{ phone: number; pc: number }>();
  useEffect(() => onPlaying(Boolean(playing)), [Boolean(playing)]);
  // On a phone the record strip starts folded so the question gets the same room as in the app.
  const [open, setOpen] = useState(false);
  // A wide window keeps the record beside the question; a narrow one puts it below.
  const [wide, setWide] = useState(() => window.innerWidth >= 900);
  useEffect(() => {
    const resize = () => setWide(window.innerWidth >= 900);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  // Phone only: every control put away, so the question has the height a child's screen gives it.
  const [bare, setBareState] = useState(() => { try { return localStorage.getItem('kazu.checkBare') === '1'; } catch { return false; } });
  const setBare = (value: boolean) => { setBareState(value); try { localStorage.setItem('kazu.checkBare', value ? '1' : '0'); } catch {} };
  // The question inside a small phone's screen; kept for the next questions.
  const [small, setSmallState] = useState(() => { try { return localStorage.getItem('kazu.checkSmall') === '1'; } catch { return false; } });
  const setSmall = (value: boolean) => { setSmallState(value); try { localStorage.setItem('kazu.checkSmall', value ? '1' : '0'); } catch {} };
  // Nothing is drawn to leave that view, so the way out is said once when it is entered: hold the screen.
  const [bareHint, setBareHint] = useState(false);
  useEffect(() => {
    if (!bareHint) return;
    const timer = setTimeout(() => setBareHint(false), 2500);
    return () => clearTimeout(timer);
  }, [bareHint]);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number }>(undefined);
  const release = () => { if (hold.current) clearTimeout(hold.current.timer); hold.current = undefined; };
  // In that view the environment strip goes too; its words move onto the button that brings the controls back.
  const noStrip = Boolean(playing) && bare && !wide;
  // The other of the two sizes than the one the owner's check was started for; each question starts over.
  const [otherSize, setOtherSize] = useState(false);
  useEffect(() => setOtherSize(false), [playing?.question.id]);
  useEffect(() => {
    const strip = noStrip && document.querySelector<HTMLElement>('[data-environment-strip]');
    if (!strip) return;
    strip.style.display = 'none';
    return () => { strip.style.display = ''; };
  }, [noStrip]);
  // Measured after the line above has hidden or restored the strip.
  const stripBottom = useStripBottom(noStrip, Boolean(playing));

  const scope = useMemo(() => grades.filter(item => !gradeId || item.id === gradeId)
    .flatMap(item => item.stages).filter(item => !kind || item.kind === kind), [gradeId, kind]);
  const stage = scope.find(item => item.id === stageId);
  const range = useMemo(() => stage ? [stage] : scope, [stage, scope]);
  const gradeTitle = (id: string) => grades.find(item => item.id === id)!.title;
  const fullName = (target: WorldStage) => (gradeId ? '' : gradeTitle(target.gradeId) + ' ') + stageName(target);

  const load = async (target: WorldStage) => {
    let list = cached(target.id);
    if (!list) { list = await stageQuestions(target); keep(target.id, list); }
    return list;
  };

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const rows = await api<Check[]>('checks');
        const byId = Object.fromEntries(rows.map(row => [row.questionId, row]));
        // Results typed before the database was ready are moved there once.
        for (const local of readLocal()) {
          if (!byId[local.questionId]) byId[local.questionId] = await api<Check>('checks', local);
        }
        writeLocal([]);
        if (live) { setChecks(byId); setShared(true); }
      } catch {
        if (live) { setChecks(Object.fromEntries(readLocal().map(row => [row.questionId, row]))); setShared(false); }
      }
    })();
    return () => { live = false; };
  }, [api, reread]);

  useEffect(() => {
    let live = true;
    void api<Progress[]>('progress').then(rows => {
      if (!live) return;
      setProgress(Object.fromEntries(rows.map(row => [row.id, row])));
      setReadAt(`${new Date().toLocaleTimeString('ja-JP')}に読み込み。AI内容検証の記録がある問題 ${rows.filter(row => row.contentCount && !oldPreschool(row.id)).length}／${rows.filter(row => !oldPreschool(row.id)).length}問`);
    }).catch((problem: Error) => { if (live) setReadAt('審査の記録を読み込めませんでした：' + problem.message); });
    return () => { live = false; };
    // Once for each opening of the list: this read is heavy for the database.
  }, [api]);

  // A linked question that has moved is shown at the stage it is in now.
  useEffect(() => {
    const pin = link && pinOf(progress[link.id]?.stageId ?? '');
    if (pin && pin.stage.id !== link.stage.id) { setGradeId(pin.gradeId); setStageId(pin.stage.id); }
  }, [link, progress[link?.id ?? '']?.stageId]);

  useEffect(() => {
    let live = true;
    setItems([]); setPage(0);
    void (async () => {
      const found: Item[] = [];
      let failed = 0;
      // Some stages at a time, showing what has arrived so far.
      for (let start = 0; start < range.length && live; start += 40) {
        const part = range.slice(start, start + 40);
        // A stage the joint request does not bring is asked for by itself below.
        await fetchTogether(part).catch(() => {});
        const lists = await Promise.all(part.map(target => load(target).catch(() => { failed++; return [] as BankQuestion[]; })));
        if (!live) return;
        lists.forEach((list, i) => list.forEach(question => found.push({ stage: part[i], question })));
        setItems([...found]);
        setLoading(start + 40 < range.length ? `読み込み中 ${start + 40} / ${range.length}地点` : '');
      }
      if (live && failed) setNotice(`${failed}地点の問題を読み込めませんでした。`);
    })();
    return () => { live = false; setLoading(''); };
  }, [range]);

  // The records of the question on screen, read again after each save.
  const playingId = playing?.question.id;
  const savedAt = playingId ? checks[playingId]?.updatedAt : undefined;
  useEffect(() => {
    let live = true;
    setHistory([]);
    if (playingId && shared) void api<CheckRecord[]>('check-history?id=' + encodeURIComponent(playingId))
      .then(rows => { if (live) setHistory(rows); }).catch(() => undefined);
    return () => { live = false; };
  }, [api, playingId, savedAt, shared]);

  checksRef.current = checks;
  useEffect(() => {
    setBefore(undefined);
    if (!playingId || !fixed[playingId]) return;
    setOpen(true);
    let live = true;
    void api<{ before: Record<string, unknown> | null }>('owner-check?before=' + encodeURIComponent(playingId))
      .then(value => { if (live && value.before) setBefore({ id: playingId, body: value.before }); }).catch(() => undefined);
    return () => { live = false; };
  }, [api, playingId]);
  const statesFor = (question: BankQuestion) => states[question.id] ?? NO_STATES;
  const labelFor = (question: BankQuestion, device: Device) => deviceLabels[statesFor(question)[device]] +
    (played[question.id]?.includes(device) ? '（遊び）' : '');
  const deviceText = (question: BankQuestion) => 'PC ' + labelFor(question, 'pc') + '・スマホ ' + labelFor(question, 'phone');
  const deviceColor = { ok: stateColor.ok, fix: stateColor.fix, none: stateColor.unchecked };
  useEffect(() => {
    // Read when the list opens and after the owner's check, not at every change of range.
    if (shared && !owner) void saves.current.then(() => api<{ states: Record<string, DeviceStates>; remaining: { phone: number; pc: number }; fixed?: Record<string, { devices: Device[] }>; played?: Record<string, Device[]> }>('owner-check?all=1'))
      .then(value => { setStates(value.states); setStatesRead(true); setOwnerLeft(value.remaining); setFixed(value.fixed ?? {}); setPlayed(value.played ?? {}); })
      .catch((problem: Error) => setNotice('本人検証の記録を読み込めませんでした：' + problem.message));
  }, [api, shared, Boolean(owner), reread]);
  const stageNameOf = (question: BankQuestion) => progress[question.id] ? stageText(progress[question.id]) : '';
  const duplicates = useMemo(() => duplicateIds(items.map(item => item.question)), [items]);
  const needle = query.normalize('NFKC').trim().toLowerCase();
  const found = (question: BankQuestion) => !needle || [question.id, questionIdLabel(question.id), question.question, question.answer]
    .join(' ').normalize('NFKC').toLowerCase().includes(needle);
  const aiStateOf = (question: BankQuestion) => progress[question.id]?.screenFail ? 'fix' : progress[question.id]?.screenPass ? 'ok' : 'none';
  const aiLabels = { ok: 'OK', fix: '要修正', none: 'なし' };
  const matches = (question: BankQuestion) => (!pcFilter || statesFor(question).pc === pcFilter) && (!phoneFilter || statesFor(question).phone === phoneFilter) && matchesButDevice(question);
  const matchesButDevice = (question: BankQuestion) => (!fixedOnly || Boolean(fixed[question.id])) && (!aiFilter || aiStateOf(question) === aiFilter) &&
    found(question) && (!duplicatesOnly || duplicates.has(question.id)) &&
    (!contentFilter || contentState(progress[question.id]) === contentFilter) && (!stageFilter || stageNameOf(question) === stageFilter);
  // Stages stay in their order; inside one stage, by question ID or in the order of play.
  // "Newest first" and "last edited first" go across islands and stages. Never edited comes last.
  const registered = (question: BankQuestion) => progress[question.id]?.createdAt ?? '';
  const edited = (question: BankQuestion) => progress[question.id]?.editedAt ?? '';
  const dated = sort === 'edited' ? edited : registered;
  const ordered = useMemo(() => sort === 'new' || sort === 'edited'
    ? [...items].sort((a, b) => dated(b.question).localeCompare(dated(a.question)) || a.question.id.localeCompare(b.question.id))
    : range.flatMap(target => {
      const list = items.filter(item => item.stage.id === target.id).map(item => item.question);
      const sorted = sort === 'play' ? devDraftOrder(list) : [...list].sort((a, b) => a.id.localeCompare(b.id));
      return sorted.map(question => ({ stage: target, question }));
    }), [items, range, sort, progress]);
  const shown = ordered.filter(item => matches(item.question));
  function downloadCsv() {
    const lines = [['問題ID', '難易度（6段階）', '地点', 'AI内容検証', 'AI画面検証', '本人検証PC', '本人検証スマホ', '本人が確認した日時', '段階', '問題文', '答え', 'コメント'],
      ...shown.map(({ stage: target, question }) => [question.id, question.difficulty, rubyBase(fullName(target)), contentLabels[contentState(progress[question.id])],
        aiLabels[aiStateOf(question)], labelFor(question, 'pc'), labelFor(question, 'phone'), checks[question.id] && checks[question.id].fingerprint !== WITHDRAWN ? when(checks[question.id].updatedAt) : '', stageNameOf(question), rubyBase(question.question), question.answer, checks[question.id]?.comment])];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.map(csvLine).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kazu-questions.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  // A random question is one I have not checked, unless the screen filter asks for another state.
  const randomPick = (question: BankQuestion) => matches(question) && forRandom(statesFor(question), Boolean(pcFilter || phoneFilter)) &&
    // A preschool question cannot be recorded, so it comes up only when the preschool island is chosen.
    (gradeId === 'preschool' || !oldPreschool(question.id));
  const randomLabel = [contentFilter && 'AI内容検証：' + contentLabels[contentFilter], aiFilter && 'AI画面検証：' + aiLabels[aiFilter], pcFilter && '本人検証PC：' + deviceLabels[pcFilter], phoneFilter ? '本人検証スマホ：' + deviceLabels[phoneFilter] : !pcFilter && '本人検証が未確認', stageFilter]
    .filter(Boolean).join('・');
  const chips = (question: BankQuestion) => <>
    <span style={chip(contentColor[contentState(progress[question.id])])}>AI内容検証 {contentLabels[contentState(progress[question.id])]}</span>
    <span style={chip(stateColor[aiStateOf(question) === 'none' ? 'unchecked' : progress[question.id]?.screenFail ? 'fix' : 'ok'])}>AI画面検証 {aiLabels[aiStateOf(question)]}</span>
    {(['pc', 'phone'] as const).map(device => <span key={device} style={chip(deviceColor[statesFor(question)[device]])}>本人検証{DEVICE_NAMES[device]} {labelFor(question, device)}</span>)}</>;
  // The stage label and the time of the owner's check are shown when a row is opened.
  const day = (value: string) => value ? when(value) : '';
  function rowOf(target: WorldStage, question: BankQuestion): RowData {
    const content = contentState(progress[question.id]), mine = statesFor(question), row = progress[question.id];
    const ai = row?.screenFail ? 'fix' : row?.screenPass ? 'ok' : 'unchecked';
    return { id: shownId(question.id), shortId: gradeId ? question.id.replace(/^draft:toc\.\w+\./, '') : questionIdLabel(question.id)!, difficulty: question.difficulty,
      text: ruby(question.question), plain: rubyBase(question.question), stage: stage ? undefined : ruby(fullName(target)),
      comment: checks[question.id]?.comment,
      content: { ok: content === 'pass', text: contentLabels[content], color: contentColor[content] },
      pc: { ok: mine.pc === 'ok' && !played[question.id]?.includes('pc'), text: labelFor(question, 'pc'), color: deviceColor[mine.pc] },
      phone: { ok: mine.phone === 'ok' && !played[question.id]?.includes('phone'), text: labelFor(question, 'phone'), color: deviceColor[mine.phone] },
      ai: { ok: ai === 'ok', text: ai === 'ok' ? 'OK' : ai === 'fix' ? '要修正' : 'なし', color: stateColor[ai] },
      registered: day(registered(question)), edited: day(edited(question)) };
  }
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);

  // Which devices have passed the question on screen; no entry for one the database does not judge this way.
  type Marks = { id: string; review: string; screen: string; state: DeviceStates };
  // 'failed' could not be read; null is a question the database does not judge.
  const [marks, setMarks] = useState<Marks | 'failed' | null>();
  // A press is taken at once, also while the question's record is still being read (owner, 2027-01-01):
  // the reading it will be saved with, and what is pressed but not yet saved.
  const marksLoad = useRef<{ id: string; promise: Promise<Marks | null> }>(undefined);
  const pending = useRef(new Map<string, Partial<DeviceStates>>());
  useEffect(() => {
    setMarks(undefined);
    if (!playingId || !shared) return;
    // The owner's check already said it with the question.
    if (known.current?.id === playingId) {
      marksLoad.current = { id: playingId, promise: Promise.resolve(known.current) };
      setMarks(known.current); known.current = undefined; return;
    }
    let left = false;
    setNotice('');
    // Not stopped when the question is left: a press made meanwhile still needs it.
    const promise = saves.current.then(() => api<{ question: Omit<Marks, 'id'> | null }>('owner-check?id=' + encodeURIComponent(playingId)))
      .then(value => value.question && { id: playingId, ...value.question });
    marksLoad.current = { id: playingId, promise };
    promise.then(value => { if (!left) setMarks(value && { ...value, state: { ...value.state, ...pending.current.get(playingId) } }); })
      .catch((problem: Error) => { if (!left) { setMarks('failed'); setNotice(problem.message); } });
    return () => { left = true; };
  }, [playingId, shared, reread]);
  const ready = marks && marks !== 'failed' ? marks : undefined;
  const unread = shared === false || marks === 'failed';
  const readAgain = () => { setShared(undefined); setMarks(undefined); setNotice(''); setReread(value => value + 1); };
  const since = useRef(Date.now());
  useEffect(() => { since.current = Date.now(); }, [playingId]);

  // Same as the owner's check: a fix is recorded at once, an OK when both devices have passed it.
  async function recordDevice(target: WorldStage, question: BankQuestion, value: DeviceResult,
    saved: { completed?: boolean; state: DeviceStates; remaining?: { phone: number; pc: number } }, note: string) {
    setStates(current => ({ ...current, [question.id]: { ...saved.state, ...pending.current.get(question.id) } }));
    if (saved.remaining) setOwnerLeft(saved.remaining);
    if (value === 'fix') return recordCheck(target, question, 'fix', note);
    if (saved.completed) return recordCheck(target, question, 'ok', ('[本人検証・スマホとPC] ' + note).trim());
    // A record these buttons made goes back to 未確認 once it no longer holds.
    const made = checksRef.current[question.id];
    if (made?.fingerprint === fingerprint(question) && made.comment.startsWith('[本人検証') && !Object.values(saved.state).includes('fix')) {
      const back = await api<Check>('checks', { ...made, result: 'ok', fingerprint: WITHDRAWN, comment: '', updatedAt: new Date().toISOString() });
      setChecks(current => ({ ...current, [back.questionId]: back }));
    }
  }

  async function judge(device: Device, value: DeviceResult) {
    const load = marksLoad.current;
    if (!playing || !shared || marks === null || !load || load.id !== playing.question.id) return;
    const name = DEVICE_NAMES[device];
    if (value === 'fix' && !comment.trim()) { setNotice('直しのときは、直してほしいことを書いてください。'); return; }
    const { stage: target, question } = playing, id = question.id, note = comment.trim();
    const shown = ready?.id === id ? ready.state : statesFor(question), was = shown[device];
    const seconds = Math.round((Date.now() - since.current) / 1000);
    const show = (result: DeviceResult) => {
      setMarks(current => current && current !== 'failed' && current.id === id ? { ...current, state: { ...current.state, [device]: result } } : current);
      setStates(current => ({ ...current, [id]: { ...(current[id] ?? shown), [device]: result } }));
      setPlayed(current => current[id]?.includes(device) ? { ...current, [id]: current[id].filter(item => item !== device) } : current);
    };
    const settle = () => { const held = pending.current.get(id); if (held?.[device] === value) delete held[device]; };
    pending.current.set(id, { ...pending.current.get(id), [device]: value });
    show(value);
    setNotice(name + 'を保存しています…');
    unsaved.current++;
    saves.current = saves.current.then(async () => {
      try {
        const read = await load.promise;
        if (!read) throw new Error('この問題はデータベースに無いので、記録できません。');
        const sent = { id: read.id, device, on: device, result: value, list: true, review: read.review, screen: read.screen, seconds };
        const answer = await api<{ completed: boolean; state: DeviceStates; remaining?: { phone: number; pc: number } }>('owner-check', sent);
        settle();
        saved.current++;
        // What comes next is read now, not when it is asked for. The last press of several reads it.
        if (owner && !owner.ids && unsaved.current === 1) void look(owner.device ?? deviceInHand()).catch(() => {});
        await recordDevice(target, question, value, answer, value === 'fix' ? '[本人検証・' + name + '] ' + note : note);
        // The counts are read afterwards: the press does not wait for them, and keeps if they fail.
        // Not during the owner's check: that reading takes seconds and would hold up the next question,
        // which brings the counts itself.
        if (!owner) void api<{ remaining: { phone: number; pc: number } }>('owner-check?all=1')
          .then(counts => setOwnerLeft(counts.remaining)).catch(() => {});
        setFixed(current => {
          const left = current[id]?.devices.filter(item => item !== device);
          if (!left) return current;
          const { [id]: gone, ...rest } = current;
          return left.length ? { ...rest, [id]: { devices: left } } : rest;
        });
        setNotice(value === 'fix' ? name + 'の直しを保存しました。' : value === 'none' ? name + 'を未確認に戻しました。'
          : answer.completed ? 'スマホとPCの両方がOKになりました。' : name + 'のOKを保存しました。');
      } catch (problem) {
        settle(); show(was);
        window.alert(shownId(id) + ' の' + name + 'の記録を保存できませんでした。もう一度押してください。\n' + (problem as Error).message);
      } finally { unsaved.current--; }
    });
  }
  // Each device is pressed, then this.
  async function goNext() {
    if (!playing) return;
    if (owner) { await ownerNext(); return; }
    if (playing.device) { playUnchecked(playing.device, playing.question.id); return; }
    if (playing.random) { await playRandom(playing.question.id); return; }
    const following = ordered.slice(ordered.findIndex(item => item.question.id === playing.question.id) + 1)
      .find(item => matches(item.question));
    if (following) play(following.stage, following.question, false);
    else { setPlaying(undefined); setNotice('一覧の最後の問題です。'); }
  }

  function play(target: WorldStage, question: BankQuestion, random: boolean, device?: Device) {
    const previous = checks[question.id];
    setComment((previous?.comment ?? '').replace(/^\[本人検証[^\]]*\]\s*/, ''));
    setNotice('');
    setOwner(undefined);
    setPlaying({ stage: target, question, random, run: Date.now(), device });
  }

  // What the list shows as 未確認 on one device, among the other chosen conditions. Taken from the questions
  // and records already read: nothing more is asked of the database.
  const uncheckedOn = (device: Device) => items.filter(({ question }) => ownerCheckable(question.id) &&
    statesFor(question)[device] === 'none' && matchesButDevice(question));
  function playUnchecked(device: Device, skip?: string) {
    const list = uncheckedOn(device).filter(item => item.question.id !== skip);
    const item = list[Math.floor(Math.random() * list.length)];
    if (!item) { setPlaying(undefined); setNotice('この範囲の本人検証' + DEVICE_NAMES[device] + 'の未確認は、ほかにありません。'); return; }
    play(item.stage, item.question, true, device);
  }

  const deviceInHand = (): Device => window.innerWidth < 640 ? 'phone' : 'pc';

  // Asks for what is next, after the presses being saved; the question files are read along with it.
  function look(device: Device): Promise<OwnerView> {
    const reading = looking.current.catch(() => {}).then(() => saves.current).then(async () => {
      const count = saved.current;
      const view = await api<OwnerView>('owner-check?device=' + device);
      looked.current = { device, view, saved: count, at: Date.now() };
      for (const item of [view.next, view.after?.next]) {
        const pin = item && pinOf(item.stageId);
        if (pin) void load(pin.stage).catch(() => {});
      }
      return view;
    });
    looking.current = reading;
    return reading;
  }

  // The next question the owner's check asks for, on the chosen device. A wide screen may check for the
  // smartphone too (owner, 2027-01-01): the question is then shown at the size of a small phone.
  async function ownerNext(ids = owner?.ids, fresh = false, device: Device = (!fresh && owner?.device) || deviceInHand()) {
    // What this question was pressed with, when going on from it in the same check.
    const current = !fresh && !ids && owner?.device === device ? playing?.question.id : undefined;
    const state = current && ready?.id === current ? { ...ready.state, ...pending.current.get(current) } : undefined;
    const kept = () => looked.current?.device === device && Date.now() - looked.current.at < 5 * 60_000 ? looked.current : undefined;
    // After an OK what follows is already known; anything sent back is read again.
    const followUp = () => state?.[device] === 'ok' && !Object.values(state).includes('fix') && kept()?.view.next?.id === current
      ? kept()!.view.after : undefined;
    setBusy(true); setNotice('次の問題を読み込んでいます…');
    const passed = fresh || !owner ? [] : owner.seen.slice(0, owner.at + 1);
    try {
      let value: OwnerPlan | undefined = ids ? undefined : followUp();
      if (!value) await saves.current;
      if (ids) {
        const id = ids.find(item => !passed.some(entry => entry.question.id === item));
        if (!id) { setOwner(undefined); setPlaying(undefined); setNotice('直し済みの見直しは最後まで出しました。'); return; }
        const pin = pinOf(id.replace(/^draft:/, ''));
        const question = pin && (await load(pin.stage)).find(item => item.id === id);
        if (!pin || !question) { setNotice('問題を読み込めませんでした。開き直してください。'); return; }
        const seen = [...passed, { stage: pin.stage, question }];
        play(pin.stage, question, false);
        setOwner({ seen, at: seen.length - 1, ids, device });
        return;
      }
      if (!value && state && Object.values(state).some(item => item !== 'none')) {
        await looking.current.catch(() => {});
        const last = kept();
        // Read after every press saved so far.
        if (last && last.saved === saved.current) value = last.view.next?.id === current ? followUp() : last.view;
      }
      value ??= await look(device);
      setOwnerLeft(value.remaining);
      if (!value.next) { setOwner(undefined); setPlaying(undefined); setNotice(value.remaining.phone + value.remaining.pc
        ? DEVICE_NAMES[device] + 'で確認する問題はありません。残り スマホ' + value.remaining.phone + '・PC' + value.remaining.pc + (device === 'pc'
          ? '（「本人の確認（スマホ）」を押すと出ます）。' : '（PCの分は横幅の広い画面で開くと出ます）。')
        : 'いま確認する問題はありません。'); return; }
      const asked = value.next, pin = pinOf(asked.stageId);
      const question = pin && (await load(pin.stage)).find(item => item.id === asked.id);
      if (!pin || !question) { setNotice('問題を読み込めませんでした。開き直してください。'); return; }
      if (owner && question.id === playing?.question.id) { setNotice('この問題はまだ押していません。OKか直しを押すと次へ進みます。'); return; }
      const seen = [...passed, { stage: pin.stage, question }];
      known.current = asked;
      play(pin.stage, question, false);
      setOwner({ seen, at: seen.length - 1, device });
    } catch (problem) {
      setNotice((problem as Error).message);
    } finally { setBusy(false); }
  }

  useEffect(() => {
    const wanted = pendingLink.current && ordered.find(item => item.question.id === pendingLink.current);
    if (wanted) { pendingLink.current = undefined; play(wanted.stage, wanted.question, false); }
  }, [ordered]);

  // Moving between questions records nothing.
  const listed = playing && shown.some(item => item.question.id === playing.question.id) ? shown : ordered;
  const here = playing ? listed.findIndex(item => item.question.id === playing.question.id) : -1;
  const move = (step: number) => {
    if (owner) {
      const seen = owner.seen[owner.at + step];
      if (!seen) { if (step > 0) void ownerNext(); return; }
      play(seen.stage, seen.question, false);
      setOwner({ ...owner, at: owner.at + step });
      return;
    }
    const target = here < 0 ? undefined : listed[here + step];
    // Looking back or ahead keeps a random run going.
    if (target) play(target.stage, target.question, playing!.random, playing!.device);
  };
  const first = owner ? owner.at <= 0 : here <= 0;
  const last = !owner && (here < 0 || here >= listed.length - 1);
  // The owner's check on a wider screen starts at the size of the chosen device and can be looked at in
  // both, with the buttons of both (owner, 2027-01-01). Answering the question does not move on: the
  // owner has two presses to make.
  const checkedOn = owner ? (owner.ids ? undefined : owner.device) : playing?.device;
  const ownerWide = Boolean(checkedOn && window.innerWidth >= 640);
  const framed = ownerWide ? (otherSize ? checkedOn === 'pc' : checkedOn === 'phone') : small;
  const again = () => setPlaying(current => current && { ...current, run: Date.now() });
  const forward = () => { if (last) setPlaying(undefined); else move(1); };
  const place = owner?.ids ? '直し済み ' + (owner.at + 1) + '/' + owner.ids.length : owner ? '代表の残り スマホ' + (ownerLeft?.phone ?? '…') + '・PC' + (ownerLeft?.pc ?? '…') : playing?.device ? DEVICE_NAMES[playing.device] + '未確認 残り' + uncheckedOn(playing.device).length : (here + 1) + '/' + listed.length;
  useEffect(() => {
    if (!playing) return;
    const key = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if ((event.target as HTMLElement | null)?.closest('input, textarea, select')) return;
      if (event.key === 'ArrowLeft') move(-1);
      if (event.key === 'ArrowRight') move(1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // Picks a stage in the chosen range first, so only the needed files are read.
  async function playRandom(skip?: string) {
    setBusy(true); setNotice('');
    try {
      const order = [...range].sort(() => Math.random() - 0.5);
      for (const target of order) {
        const list = (await load(target).catch(() => [] as BankQuestion[]))
          .filter(question => question.id !== skip && randomPick(question));
        if (list.length) { play(target, list[Math.floor(Math.random() * list.length)], true); return; }
      }
      setPlaying(undefined);
      setNotice('この範囲に「' + randomLabel + '」の問題はありません。');
    } finally { setBusy(false); }
  }

  // A sample looked at during a bundled approval is recorded like any other check.
  async function recordCheck(target: WorldStage, question: BankQuestion, value: CheckResult, note: string) {
    const check: Check = { questionId: question.id, stageId: target.id, fingerprint: fingerprint(question),
      result: value, comment: note, updatedAt: new Date().toISOString() };
    const saved = await api<Check>('checks', check);
    setChecks(current => ({ ...current, [saved.questionId]: saved }));
  }

  const stageCounts = () => {
    const found = new Map<string, number>();
    for (const item of items) {
      const row = progress[item.question.id];
      if (row) found.set(stageText(row), (found.get(stageText(row)) ?? 0) + 1);
    }
    // Later stages first: 承認待ち, 直し中, 審査中, 反映済み.
    return [...found].sort().reverse();
  };
  const clearFilters = () => { setGradeId(''); setKind(''); setStageId(''); setQuery(''); setContentFilter(''); setAiFilter(''); setPcFilter(''); setPhoneFilter(''); setStageFilter(''); setDuplicatesOnly(false); setFixedOnly(false); setPage(0); };
  const fixes = Object.values(checks).filter(check => check.result === 'fix');
  const counts = (id: string) => {
    const rows = Object.entries(states).filter(([question, state]) => question.startsWith('draft:' + id + ':') && (state.pc !== 'none' || state.phone !== 'none'));
    const fix = rows.filter(([, state]) => state.pc === 'fix' || state.phone === 'fix').length;
    return rows.length ? `［確認${rows.length}${fix ? '・要修正' + fix : ''}］` : '';
  };

  // Where this question would fall in a round of its stage.
  const asPlayed = () => {
    const total = playing!.stage.questions;
    const place = listed.filter(item => item.stage.id === playing!.stage.id).findIndex(item => item.question.id === playing!.question.id);
    return { index: Math.max(place, 0) % total, total };
  };

  // The question fills the window so it is laid out as in the app; the record is a strip below it.
  if (playing) return <section style={{ position: 'fixed', top: stripBottom, right: 0, bottom: 0, left: 0, zIndex: 1000, display: 'flex', flexDirection: wide ? 'row' : 'column', background: '#fff' }}
    onContextMenu={event => { if (noStrip) event.preventDefault(); }}
    onPointerDownCapture={event => { release(); if (noStrip) hold.current = { x: event.clientX, y: event.clientY, timer: setTimeout(() => { setBare(false); setBareHint(false); }, 1000) }; }}
    onPointerMoveCapture={event => { if (hold.current && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > 12) release(); }}
    onPointerUpCapture={release} onPointerCancelCapture={release}>
    {/* kazu-plain keeps the admin page's colours and wrapping off the question, as in the game. */}
    <div className="kazu-plain" style={{ flex: '1 1 0', minHeight: 0, minWidth: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', overflowWrap: 'normal', textAlign: 'left', ...(noStrip ? { userSelect: 'none', WebkitTouchCallout: 'none' } : {}) }}>
      {wide && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 6, alignItems: 'center', borderBottom: '1px solid #cbd5e1', color: '#172846' }}>
        <button type="button" style={button} disabled={first} onClick={() => move(-1)}>‹ 前の問題</button>
        <button type="button" style={button} disabled={last} onClick={() => move(1)}>次の問題 ›</button>
        <button type="button" style={{ ...button, background: allAtOnce ? '#cadbf9' : button.background }} aria-pressed={allAtOnce}
          onClick={() => setAllAtOnce(value => !value)}>{allAtOnce ? '出題画面に戻す' : 'ヒントと解説をまとめて見る'}</button>
        {ownerWide ? <button type="button" style={{ ...button, background: '#cadbf9' }}
          onClick={() => setOtherSize(value => !value)}>{framed ? 'PCの大きさで見る' : 'スマホの大きさで見る'}</button>
          : <button type="button" style={{ ...button, background: small ? '#cadbf9' : button.background }} aria-pressed={small}
          onClick={() => setSmall(!small)}>{small ? '普通の大きさに戻す' : '小さい画面で見る'}</button>}
        <small>{place}　移動では何も記録しません（← → キーも使えます）</small>
      </div>}
      {framed && !noStrip ? <SmallScreenPreview data={{ stage: playing.stage, question: playing.question, run: playing.run, allAtOnce, asPlayed: asPlayed() }}
        onDone={ownerWide ? again : forward}/> :
      allAtOnce ? <QuestionAllAtOnce key={playing.question.id} question={playing.question} gradeId={playing.stage.gradeId}/> :
      <ReviewQuestionPreview key={playing.question.id + playing.run} stage={playing.stage} questions={[playing.question]}
        phone={window.innerWidth < 640} detailed onClose={() => setPlaying(undefined)}
        {...(window.innerWidth < 640 ? { asPlayed: asPlayed(), onDone: forward } : {})}/>}
    </div>
    {noStrip && bareHint && <div role="status" style={{ position: 'absolute', left: 16, right: 16, top: '40%', zIndex: 5, pointerEvents: 'none', textAlign: 'center', padding: 12, borderRadius: 10, background: 'rgba(16,37,63,0.92)', color: '#fff', fontSize: 14 }}>操作に戻るには、画面を1秒長押し</div>}
    {!wide && !bare && <div style={{ display: 'flex', gap: 4, padding: 3, alignItems: 'center', borderTop: '2px solid #8495b3', background: '#f1f5f9', color: '#172846' }}>
      {([['‹', '前の問題', first, () => move(-1)], ['›', '次の問題', last, () => move(1)],
        [allAtOnce ? '出題' : '解説', allAtOnce ? '出題画面に戻す' : 'ヒントと解説をまとめて見る', false, () => setAllAtOnce(value => !value)],
        [open ? '記録▼' : '記録▲', '確認を記録する（' + deviceText(playing.question) + '）', false, () => setOpen(value => !value)],
        [small ? '普通' : '小画面', small ? '普通の大きさに戻す' : '小さい画面で見る', false, () => setSmall(!small)],
        ['本番の見え方', '操作を隠して、子どもが見るのと同じ高さにする', false, () => { setBare(true); setBareHint(true); setOpen(false); setAllAtOnce(false); }],
        ['一覧', '一覧へ戻る', false, () => { setPlaying(undefined); setNotice(''); }]] as const).map(([text, name, disabled, press]) =>
        <button key={name} type="button" aria-label={name} disabled={disabled} onClick={press}
          style={{ ...button, flex: '1 1 auto', minHeight: 32, padding: '2px 4px', fontSize: text.length === 1 ? 18 : 12, whiteSpace: 'nowrap', opacity: disabled ? 0.4 : 1 }}>{text}</button>)}
      <small style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{owner && !owner.ids ? DEVICE_NAMES[owner.device] + '残り' + (ownerLeft?.[owner.device] ?? '…') : place}</small>
    </div>}
    {(wide || (open && !bare)) && <div style={{ flex: wide ? '0 0 320px' : '0 0 auto', maxHeight: wide ? undefined : '45%', overflowY: 'auto', [wide ? 'borderLeft' : 'borderTop']: '3px solid #8495b3', background: '#f1f5f9', color: '#172846', padding: 8, fontSize: 13, boxSizing: 'border-box' }}>
      {(wide || open) && <><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <strong>{fullName(playing.stage)}</strong><small>{shownId(playing.question.id)}</small>
        <span>正しい答え：{ruby(String(playing.question.answer))}</span>
        {chips(playing.question)}<span>{shortStage(stageNameOf(playing.question))}</span>
        <span>難易度 {playing.question.difficulty}{registered(playing.question) ? '　登録日時 ' + when(registered(playing.question)) : ''}{edited(playing.question) ? '　更新日時 ' + when(edited(playing.question)) : ''}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6, alignItems: 'stretch' }}>
        {unread || marks === null ? <div role="alert" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <strong>{unread ? '本人検証の記録を読み込めませんでした。まだ記録できません。' : oldPreschool(playing.question.id) ? '幼児の問題は、本人検証をまだ記録できません。' : 'この問題はデータベースに無いので、本人検証を記録できません。'}</strong>
          <button type="button" style={{ ...button, background: '#cadbf9', fontWeight: 700 }} onClick={readAgain}>読み直す</button>
        </div> : <DeviceChoices state={ready?.id === playing.question.id ? ready.state : statesFor(playing.question)} busy={!shared} onPick={(device, value) => void judge(device, value)}/>}
        <textarea aria-label="直してほしいこと・メモ" placeholder="直してほしいこと・メモ" value={comment} maxLength={2000} rows={wide ? 6 : 2}
          onChange={event => setComment(event.target.value)} style={{ flex: wide ? '1 1 100%' : '1 1 220px', font: 'inherit', boxSizing: 'border-box' }}/>
        <button type="button" style={{ ...button, background: '#cadbf9', fontWeight: 700 }} disabled={busy} onClick={() => void goNext()}>{busy ? '読み込み中…' : '次の問題へ'}</button>
        {playing.random && <button type="button" style={button} disabled={busy} onClick={() => playing.device ? playUnchecked(playing.device, playing.question.id) : void playRandom(playing.question.id)}>とばす</button>}
        <button type="button" style={button} onClick={() => play(playing.stage, playing.question, playing.random, playing.device)}>最初から</button>
        <button type="button" style={button} onClick={() => { setPlaying(undefined); setNotice(''); }}>一覧へ戻る</button>
      </div>
      <p role="status" style={{ color: '#8a3a2f', margin: '8px 0 0' }}>{notice}</p>
      {before?.id === playing.question.id && <div style={{ marginBottom: 8, padding: 8, border: '2px solid #d9a441', borderRadius: 8, background: '#fff8e6', whiteSpace: 'pre-wrap' }}>
        <strong>直した内容（直しを付けた時 → 今）</strong>
        {changes(before.body, playing.question as unknown as Record<string, unknown>)}
        <small style={{ display: 'block' }}>前に書いたメモは「これまでの記録」にあります。</small>
      </div>}
      {history.length > 0 && <div><strong>これまでの記録</strong>
        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{history.map((record, i) =>
          <li key={record.recordedAt + i} style={{ whiteSpace: 'pre-wrap' }}>{historyLine(record, fingerprint(playing.question))}</li>)}</ul></div>}</>}
    </div>}
  </section>;


  const narrowed = Boolean(gradeId || kind || stage || needle || contentFilter || aiFilter || pcFilter || phoneFilter || stageFilter || duplicatesOnly || fixedOnly);
  const every = Object.values(progress);
  return <section>
    <div style={panel}>
      <CheckToolbar ownerLeft={ownerLeft} onOwner={device => void ownerNext(undefined, true, device)} fixedCount={Object.keys(fixed).length}
        onFixed={() => void ownerNext(Object.keys(fixed).sort(), true)} busy={busy} onRandom={() => void playRandom()}
        randomRange={(stage ? 'この地点' : (gradeId ? 'この学年' : '全学年') + (kind ? '・' + stageLabels[kind] : '')) + 'の' + randomLabel}
        onClear={clearFilters}
        first={<>
          <label>学年・島<br/><select value={gradeId} onChange={event => { setGradeId(event.target.value); setStageId(''); setPage(0); }}>
            <option value="">すべての学年</option>{grades.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>道<br/><select value={kind} onChange={event => { setKind(event.target.value as typeof kind); setStageId(''); setPage(0); }}>
            <option value="">すべて</option>{(['normal', 'extra', 'secret'] as const).map(value => <option key={value} value={value}>{stageLabels[value]}</option>)}</select></label>
          <label>地点<br/><select value={stage?.id ?? ''} onChange={event => { setStageId(event.target.value); setPage(0); }}>
            <option value="">すべての地点</option>{gradeId && scope.map(item => <option key={item.id} value={item.id}>{rubyBase(stageName(item))}{counts(item.id)}</option>)}</select></label>
          <label style={{ flex: '1 1 260px' }}>検索<br/><input value={query} placeholder="問題ID・問題文・答え" style={{ width: '100%', boxSizing: 'border-box' }}
            onChange={event => { setQuery(event.target.value); setPage(0); }}/></label>
        </>}
        second={<>
          <label>AI内容検証<br/><select value={contentFilter} onChange={event => { setContentFilter(event.target.value as typeof contentFilter); setPage(0); }}>
            <option value="">すべて</option>{(Object.keys(contentLabels) as ContentState[]).map(value => <option key={value} value={value}>{contentLabels[value]}</option>)}</select></label>
          <label>AI画面検証<br/><select value={aiFilter} onChange={event => { setAiFilter(event.target.value as typeof aiFilter); setPage(0); }}>
            <option value="">すべて</option>{(['ok', 'fix', 'none'] as const).map(value => <option key={value} value={value}>{aiLabels[value]}</option>)}</select></label>
          {([['PC', pcFilter, setPcFilter], ['スマホ', phoneFilter, setPhoneFilter]] as const).map(([name, value, choose]) =>
            <label key={name}>本人検証 {name}<br/><select value={value} onChange={event => { choose(event.target.value as typeof value); setPage(0); }}>
              <option value="">すべて</option>{(Object.keys(deviceLabels) as DeviceResult[]).map(item => <option key={item} value={item}>{deviceLabels[item]}</option>)}</select></label>)}
          <label>段階<br/><select value={stageFilter} onChange={event => { setStageFilter(event.target.value); setPage(0); }}>
            <option value="">すべて</option>{[...new Set(Object.values(progress).map(stageText))].sort().reverse().map(value => <option key={value} value={value}>{shortStage(value)}</option>)}</select></label>
          <label style={{ alignSelf: 'end' }}><input type="checkbox" checked={fixedOnly}
            onChange={event => { setFixedOnly(event.target.checked); if (event.target.checked) { setGradeId(''); setKind(''); setStageId(''); } setPage(0); }}/> 直し済み（見直し待ち）だけ {Object.keys(fixed).length}件</label>
          <label style={{ alignSelf: 'end' }} title="今の範囲で、問題文・答え・図が同じもの"><input type="checkbox" checked={duplicatesOnly}
            onChange={event => { setDuplicatesOnly(event.target.checked); setPage(0); }}/> 重複候補だけ</label>
        </>}/>
      {shared === false && <p role="alert">記録を読み込めませんでした。まだ記録できません。<button type="button" style={button} onClick={readAgain}>読み直す</button></p>}
      <p role="status">{notice}</p>
    </div>
    <div className="kazu-plain" style={panel}>
      <p style={{ marginTop: 0 }}>{stage ? fullName(stage) : (gradeId ? gradeTitle(gradeId) : 'すべての学年') + 'のすべての地点'}　{shown.length} / {items.length}問。問題を押すと、実際の出題画面が開きます。{loading}</p>
      <CheckCounts all={every.length ? checkTallies(every.map(row => ({ id: row.id, progress: row })), states) : undefined}
        range={narrowed ? checkTallies(shown.map(({ question }) => ({ id: question.id, progress: progress[question.id] })), states) : undefined}
        leftOut={every.filter(row => oldPreschool(row.id)).length}
        ownerRead={statesRead} loading={Boolean(loading)} busy={busy} onUnchecked={playUnchecked}
        left={{ pc: uncheckedOn('pc').length, phone: uncheckedOn('phone').length }}/>
      <OwnerDevicePanel api={api}/>
      <StageButtons counts={stageCounts()} selected={stageFilter} onSelect={value => { setStageFilter(value); setPage(0); }}/>
      <p style={{ color: '#526382', fontSize: 12 }}>{readAt}{readAt ? '。' : ''}本番の公開状況はここでは分かりません。</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'end', marginBottom: 8 }}>
        <label>並び順<br/><select value={sort} onChange={event => { setSort(event.target.value as typeof sort); setPage(0); }}>
          <option value="id">問題ID順</option><option value="play">出題の順（やさしい順）</option><option value="new">登録日時が新しい順</option><option value="edited">更新日時が新しい順</option></select></label>
        <details style={{ marginLeft: 'auto', textAlign: 'right' }}>
          <summary style={{ ...button, boxSizing: 'border-box', display: 'inline-block', cursor: 'pointer', listStyle: 'none' }}>その他の操作 ▼</summary>
          <div style={{ display: 'grid', gap: 6, marginTop: 6 }} onClick={event => event.currentTarget.parentElement?.removeAttribute('open')}>
            <button type="button" style={button} disabled={!fixes.length}
              onClick={() => void navigator.clipboard.writeText(fixReport(fixes)).then(() => setNotice('要修正の一覧をコピーしました。'))}>本人検証の要修正をコピー（{fixes.length}件）</button>
            <button type="button" style={button} disabled={!shown.length} onClick={downloadCsv}>表示中の一覧をCSVで保存（{shown.length}件）</button>
            <button type="button" style={button} disabled={!stage} aria-pressed={tiles} onClick={() => setTiles(value => !value)}>{tiles && stage ? '一覧表示に戻す' : '図と問題文を並べて見る' + (stage ? '' : '（先に地点を選ぶ）')}</button>
          </div>
        </details>
      </div>
      {tiles && stage ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 10 }}>
        {shown.map(({ stage: target, question }) => <div key={question.id} style={{ border: '1px solid #cbd5e1', borderRadius: 10, padding: 8, minWidth: 0 }}>
          <button type="button" style={{ ...button, width: '100%', textAlign: 'left' }} onClick={() => play(target, question, false)}>{shownId(question.id)}　難易度 {question.difficulty}{registered(question) ? <small style={{ display: 'block' }}>登録日時 {when(registered(question))}{edited(question) ? '　更新日時 ' + when(edited(question)) : ''}</small> : null}</button>
          <p style={{ whiteSpace: 'pre-wrap' }}>{ruby(question.question)}</p>
          {question.diagram && <QuestionDiagram story={question.question} diagram={question.diagram} phase="question"/>}
          {question.choices && <p>{question.choices.map(choice => <span key={choice} style={{ ...chip(choice === question.answer ? '#c8ecd5' : '#e2e8f0'), marginRight: 6 }}>{ruby(choice)}</span>)}</p>}
        </div>)}
      </div> :
      <>{wide && shown.length > 0 && <QuestionRowHeader/>}
      {shown.slice(at * PAGE, (at + 1) * PAGE).map(({ stage: target, question }) => <QuestionRow key={target.id + question.id} wide={wide}
        row={rowOf(target, question)} onOpen={() => play(target, question, false)}/>)}</>}
      {!(tiles && stage) && pages > 1 && <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="button" style={button} disabled={at === 0} onClick={() => setPage(at - 1)}>‹ 前へ</button>
        <span>{at + 1} / {pages}ページ</span>
        <button type="button" style={button} disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>次へ ›</button>
      </div>}
      {!items.length && <p>問題を読み込んでいるか、この範囲にはまだありません。</p>}
    </div>
  </section>;
}
