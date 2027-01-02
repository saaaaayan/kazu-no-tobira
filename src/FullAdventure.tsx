import { ruby } from './components/Ruby';
import { questionIdLabel } from './domain/questionIdLabel';
import { rubyBase, rubyReading } from './domain/ruby';
import FitBox, { wholeWords } from './components/FitBox';
import SolidChoice, { isSolidChoices } from './components/SolidChoice';
import { questionLines } from './domain/questionLines';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { createTapGuard } from './domain/tapGuard';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { worldGrades, worldIslands, worldStageById, type WorldGrade, type WorldStage } from './domain/worldCatalog';
import { isStandardPixelIsland } from './domain/standardPixelIslandMap';
import type { MathQuestion } from './domain/worldQuestions';
import { checkMathAnswer, isValidMathAnswer } from './domain/mathAnswer';
import { stageDisplayTitle,stageLabels,checkpointsFor, type Checkpoint } from './domain/stageStructure';
import { stageCategoryName } from './domain/islandCurriculumView';
import { preschoolStageMapInfo } from './domain/preschoolStageMapInfo';
import { gradeOnePreviewStageInfo } from './domain/gradeOnePreviewCurriculum';
import { shouldAutoGradePreschoolChoice } from './domain/preschoolAnswerFlow';
import { displayedChoiceOptions } from './domain/choicePresentation';
import { preschoolSpatialChoiceEmoji } from './domain/preschoolSpatialChoice';
import PreschoolTracePad from './components/PreschoolTracePad';
import PreschoolSequenceFillPanel, {PreschoolSequenceQuestion} from './components/PreschoolSequenceFillPanel';
import PreschoolPictureNumberMatch from './components/PreschoolPictureNumberMatch';
import { liveOrigin, requestLiveRound, requestLiveGrade, requestLiveHint, type LiveMode, type LiveRound } from './domain/liveQuestions';
import type { SkillId } from './domain/curriculum';
import { hasStageBank,isBankQuestion,type BankQuestion } from './domain/questionBank';
import { prepareStageRound } from './stageRounds';
import { QuestionDiagram, WorkedSolution, WrittenSolution } from './components/QuestionSupport';
import { gradeOneKana } from './domain/gradeOneKana';
import { difficultyLabel } from './domain/difficultyLabel';
import { emptyProgress, recordAttempt, type Progress } from './domain/progress';
import { uiPreviewRound, uiPreviewPreschoolCheckpointOne, uiPreviewPreschoolCheckpoint, uiPreviewGradeOneCheckpoint } from './domain/uiPreviewRound';
import { publicBankStageRound } from './domain/publicBankStageRound';
import { devBankName, hasDevDraftRound, loadDevDraftRound, questionDatabaseEnabled } from './domain/devDrafts';
import { CHECK_GRADES, passed, roundSize, serverBank } from './domain/serverStages';
import { pickPreschoolRound } from './domain/preschoolRound';
import { answerOnServer, departureOnServer, reportOnServer, saveTestAnswer, shownQuestion, startOnServer, startGrowthRound, submitTest, type GrowthUnit, type TestReview } from './domain/playServer';
import { GrowthPath } from './components/GrowthPath';
import { PlayerNameProvider, PlayerNameTag } from './components/PlayerName';
import { TestNav, TestReviewList, TestSubmitPanel } from './components/TestPanels';
import { DepartureDoor, type DepartureQuestion } from './components/DepartureDoor';
import ReportQuestion from './components/ReportQuestion';
import { MatchstickBoard } from './components/MatchstickBoard';
import { isMatchstickSolution } from './domain/matchstick';
import { FillableFigure } from './components/FillableFigure';
import { isEqualLineSums, judgedByLines } from './domain/lineSums';
import { canAsk, canDraw } from './domain/formatLevel';
import QuestionReadAloud from './components/QuestionReadAloud';
import { canAccessFeature, canAccessStage, freeAccess, hasPremium, type Entitlement } from './domain/accessPlan';
import { readServerEntitlement } from './domain/serverEntitlement';
import { canPlayWorldStage, progressAfterWorldAnswer, worldStageAction, type PlayMode } from './domain/playMode';
import { adventureTitles } from './domain/titles';
import { loadProgress, saveProgress, loadGuestRecord, saveGuestRecord, loadGuestStart, saveGuestStart } from './storage';
import { progressAfterGuestAnswer } from './domain/guestRecord';
import {useGuestActivity} from './domain/guestActivity';
import { applyNumberPadKey } from './domain/answerInput';
import { TitleAlbum, WorldChest } from './components/WorldMap780';
import { WorldMap780, IslandStageMap } from './components/WorldScenes780';
import VersionNotice from './components/VersionNotice';
import NoticeButton from './components/NoticeButton';
import { startLiveUpdate } from './domain/liveUpdate';
import { appText } from './domain/appSettings';
import { loadAppSettings, useAppSettings } from './domain/appSettingsLoad';
import ScreenSizeFrame, { useGameViewport } from './components/ScreenSizeFrame';
import { RELEASE_VERSION } from './releaseVersion';
import { releaseNotice } from './releaseStage';
import { CompanionMoment } from './components/AdventureCompanion';
import type { Teacher } from './domain/teachers';
import { MagicMeter, ComboBadge, SparkleBurst } from './components/AdventureJuice';
import { playSound, unlockSound, soundEnabled, setSoundEnabled, soundVolume, setSoundVolume } from './domain/gameSound';
import { musicEnabled, musicVolume, setMusicEnabled, setMusicVolume, setMusicScene, unlockMusic, refreshMusicVisibility, setAccountAudioSuppressed } from './domain/gameMusic';
import { preparationGameChannel,preparationAudioChannel,preparationLaunch,readPreparationPresentation,type PreparationPresentation } from './domain/preparationGameBridge';
import { CorrectSpark } from './components/AdventureEffects';
import CalculationMemo from './components/CalculationMemo';
import HandwritingAnswer from './components/HandwritingAnswer';
import { StudyFigureView } from './components/StudyFigureView';
import { ClockFace } from './components/ClockFace';
import { MathText } from './components/MathText';
import NumberPad from './components/NumberPad';
import {isPortraitTitleLayout} from './domain/titleMenuLayout';
import AdventureHome, { ModeBadge } from './components/AdventureHome';
import { requestLearnerProgress, onLearnerProgressRefreshed } from './domain/learnerProgress';
import { maintenanceAllows } from './domain/gameMaintenance';
import { finishWorldStage } from './domain/worldProgress';
import { trialStageForGrade, learnerTrialStart, learnerStageAvailable, learnerIslandAvailable, learnerCheckpointAvailable, checkpointPassed, learnerExamAvailable } from './domain/trialEntry';
import { StudyPlanner } from './components/StudyPlanner';
import { StudyWorkshop } from './components/StudyWorkshop';
import { completeLiveStudy } from './domain/studyPlans';
import { savePracticeAnswer, type PracticeItem } from './domain/studyPractice';
import { UnitLearning } from './components/UnitLearning';
import QuestionReviewAdmin from './components/QuestionReviewAdmin';
import { lessonForStage, newLessonProgress, type LessonProgress, type UnitLesson } from './domain/unitLessons';
import { stageLessonFor } from './domain/stageLessons';

type Feedback = 'correct' | 'incorrect';
type AnswerMode = 'keyboard' | 'panel' | 'handwriting';
type Screen = 'home' | 'world' | 'island' | 'titles' | 'lesson' | 'study' | 'study-plan' | 'growth' | 'admin';
type Learning = { lesson: UnitLesson; progress: LessonProgress; target?: WorldStage; practice: boolean };
const publicPreview = process.env.EXPO_PUBLIC_KAZU_UI_PREVIEW === '1';
// 幼児のステージ01〜05は、同じ「絵をさわる→大きな数字を1回さわって答える」画面を使う。
const preschoolGuideTitles: Readonly<Record<string,string>> = {
  'preschool.n01': '1〜3こを かぞえよう',
  'preschool.n02': '4・5こを かぞえよう',
  'preschool.n03': '6〜10こを かぞえよう',
  'preschool.n04': 'おなじ ものを かぞえよう',
  'preschool.n05': 'ならべても かずは おなじ',
};
type Round = {
  attempt?: string;
  stage: WorldStage;
  problems: MathQuestion[];
  index: number;
  correct: number;
  results: Feedback[];
  dialogueOffset: number;
  // A round of the growth path (C72): it belongs to a unit, not to a stage on the map.
  growth?: { unitName: string; kind: 'weak' | 'check' | 'daily'; teacher?: Teacher };
  usedHint: boolean;
  hintLevel: number;
  feedback?: Feedback;
  complete?: boolean;
  liveHints?: readonly string[];
  noMoreHints?: boolean;
  live?: {origin:string; mode:LiveMode; round:LiveRound; eventId?:string};
  checkpoint?: {id:string; number:number};
  // A midterm or final (preschool): answers are changed freely and judged only when handed in.
  exam?: {kind:'midterm'|'final'; answers:(string|null|undefined)[]; confirming?:boolean; review?:TestReview[]};
};

// onDone, when given, takes the place of the result screen: the reviewer goes straight on.
type ReviewPreview = { stage: WorldStage; questions: MathQuestion[]; phone: boolean; detailed: boolean; onClose: () => void; onDone?: () => void;
  // Lay the screen out exactly as a child playing the stage sees it, at this place in the round.
  // Nothing is recorded: it is still a review. Only the one question is shown; onDone moves on.
  asPlayed?: { index: number; total: number } };

// The departure door asks its questions on the same screen: no hints, no marking, no passing.
type PreparationPlay = Omit<PreparationPresentation,'grade'|'island'|'gradeLabel'|'preview'> & Partial<Pick<PreparationPresentation,'grade'|'island'|'gradeLabel'|'preview'>> & {
  round:Round;pending:boolean;error:string;onAnswer:(answer:string|null)=>void;onStop:()=>void;
  departure?:{title:string;index:number;total:number;onPrevious?:()=>void};
};
// `onAdminExit` marks the administrator's "play everything" screen: every stage is open
// and nothing at all is recorded.
type LessonLook={lesson:UnitLesson;page:number;onPage:(page:number)=>void};
function AdventureWorld({ review,preparation,onAdminExit,lessonLook }: { review?: ReviewPreview;preparation?:PreparationPlay;onAdminExit?:()=>void;lessonLook?:LessonLook }) {
  // The study page frame of the admin screen is treated the same way (C63).
  const adminPlay = Boolean(onAdminExit) || Boolean(lessonLook);
  const [learnerStart] = useState(()=>!review && !preparation && !onAdminExit && typeof window!=='undefined' && window.location.origin==='https://game.kazu-no-tobira.com' && window.location.pathname==='/' ? learnerTrialStart(window.location.search,process.env.EXPO_PUBLIC_KAZU_LEARNER_AUTH==='1') : undefined);
  const accountProgress=Boolean(learnerStart && typeof window!=='undefined' && window.parent!==window);
  const invalidLearnerFrame=!review && !preparation && !adminPlay && typeof window!=='undefined' && window.location.origin==='https://game.kazu-no-tobira.com' && window.parent!==window &&
    (!learnerStart || (new URLSearchParams(window.location.search).has('learner_release') && new URLSearchParams(window.location.search).get('learner_release')!==process.env.EXPO_PUBLIC_KAZU_UI_PREVIEW_SHA));
  const uiPreview = publicPreview || Boolean(learnerStart);
  const [tapGuard] = useState(createTapGuard);
  const isolated = uiPreview || Boolean(review) || Boolean(preparation) || adminPlay;
  // A visitor playing the public build without signing in. The account and
  // preparation frames keep their own records and never read these.
  const guest = publicPreview && !learnerStart && !review && !preparation && !invalidLearnerFrame && !adminPlay &&
    (typeof window==='undefined' || !window.parent || window.parent===window);
  const [progress, setProgress] = useState<Progress | undefined>(isolated && !guest && !accountProgress && !invalidLearnerFrame ? emptyProgress : undefined);
  const [guestSaveFailed, setGuestSaveFailed] = useState(false);
  // The island a guest first chose; like a registered player's, it is not chosen again.
  const [guestStart, setGuestStart] = useState<string>();
  // Whose island order the map follows. A guest who has not chosen yet sees the first island only.
  const [confirmedStart, setConfirmedStart] = useState<string>();
  // Open while the departure door is being taken.
  const [door, setDoor] = useState<{grade?:string}>();
  // The door was left for the title before a start was chosen: starting brings it back.
  const [doorWaiting, setDoorWaiting] = useState(false);
  const mapStart = learnerStart ? confirmedStart ?? learnerStart.grade.id : guest ? guestStart ?? 'preschool' : undefined;
  const [loadError, setLoadError] = useState(invalidLearnerFrame);
  const [soundOn, setSoundOn] = useState(soundEnabled);
  const [soundLevel, setSoundLevel] = useState(soundVolume);
  const [musicOn, setMusicOn] = useState(musicEnabled);
  const [musicLevel, setMusicLevel] = useState(musicVolume);
  const [screen, setScreen] = useState<Screen>('home');
  useLayoutEffect(()=>{if(lessonLook)setScreen('lesson');},[]);
  const [playMode] = useState<PlayMode>(isolated && !guest ? 'test' : 'normal');
  const [access, setAccess] = useState<Entitlement>(freeAccess);
  const [showPlanInfo, setShowPlanInfo] = useState(false);
  const [showWorkedSolution, setShowWorkedSolution] = useState(false);
  const starting = useRef(false);
  const gating = useRef(false);
  const [loadingRound, setLoadingRound] = useState(false);
  const [startError, setStartError] = useState('');
  const testRoundSeed = useRef(0);
  const testing = playMode === 'test';
  const gameOrigin=isolated ? undefined : liveOrigin();
  const [grade, setGrade] = useState<WorldGrade>(learnerStart?.grade??worldGrades.find(item=>item.id===lessonLook?.lesson.grade)??worldGrades[0]);
  const [normalRound, setRound] = useState<Round | undefined>(() => review ? {
    stage:review.stage,
    problems:review.asPlayed ? Array.from({length:review.asPlayed.total},()=>review.questions[0]) : review.questions,
    index:review.asPlayed?.index ?? 0, correct:review.asPlayed?.index ?? 0,
    results:Array.from({length:review.asPlayed?.index ?? 0},()=>'correct' as const), dialogueOffset:0, usedHint:false, hintLevel:0,
  } : undefined);
  const round=preparation?.round??normalRound;
  const [learning, setLearning] = useState<Learning | undefined>(() => lessonLook && {
    lesson: lessonLook.lesson, progress: { ...newLessonProgress(), page: lessonLook.page }, practice: true,
    target: worldStageById.get(lessonLook.lesson.linkedStageIds[0] as never),
  });
  useEffect(() => { if (lessonLook && learning) lessonLook.onPage(learning.progress.page); }, [learning?.progress.page]);
  const [lessonError, setLessonError] = useState('');
  const lessonWrite = useRef(false);
  const [studyError,setStudyError] = useState('');
  const [answer, setAnswer] = useState('');
  const [mode, setMode] = useState<AnswerMode>('panel');
  // With the number panel shown, a real keyboard still types the answer.
  const typing = useRef<(event: KeyboardEvent) => void>(undefined);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const key = (event: KeyboardEvent) => typing.current?.(event);
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, []);
  const [localMessage, setMessage] = useState('');
  const [normalSaving, setSaving] = useState(false);
  const message=preparation?.error||localMessage;
  const saving=normalSaving||Boolean(preparation?.pending);
  const [drawing, setDrawing] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const blockRef = useRef(false);
  const submitting = useRef(false);
  const autoTraceSubmitted = useRef<string | undefined>(undefined);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [returnStageId, setReturnStageId] = useState<string | undefined>();
  const [mapTop, setMapTop] = useState<number | undefined>();
  const [mapStageOffset, setMapStageOffset] = useState<number | undefined>();
  const [scrollViewportHeight, setScrollViewportHeight] = useState(0);
  const keyboard = useRef<ComponentRef<typeof TextInput>>(null);
  const {width:viewport,height:viewportHeight}=useGameViewport();
  const wide = !review?.phone && viewport > 800;
  const activity=useGuestActivity(!review && !learnerStart && !__DEV__ && !preparation && !adminPlay);
  const activityRound=useRef<{id:string;complete:boolean}|undefined>(undefined);
  useEffect(()=>{
    if(preparation||!round){activityRound.current=undefined;return;}
    const id=round.checkpoint?.id??round.stage.id;
    if(activityRound.current?.id!==id){
      activityRound.current={id,complete:false};
      activity.record('stage_start',id);
    }
    if(round.complete&&!activityRound.current.complete){
      activityRound.current.complete=true;activity.record('stage_complete',id);
    }
  },[round,activity.record]);

  useEffect(() => {
    if (review || typeof document === 'undefined') return;
    const unlock = () => { unlockSound(); unlockMusic(); };
    document.addEventListener('pointerup', unlock, true);
    document.addEventListener('click', unlock, true);
    document.addEventListener('touchend', unlock, true);
    document.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', refreshMusicVisibility);
    return () => {
      document.removeEventListener('pointerup', unlock, true);
      document.removeEventListener('click', unlock, true);
      document.removeEventListener('touchend', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      document.removeEventListener('visibilitychange', refreshMusicVisibility);
      setMusicScene(undefined);
    };
  }, [review]);

  useEffect(()=>accountProgress?onLearnerProgressRefreshed(setProgress):undefined,[accountProgress]);
  // Only the actual account parent can suspend the mounted, regular game
  // while the preparation frame temporarily owns the viewport and music.
  useEffect(()=>{
    if(!accountProgress||typeof window==='undefined')return;
    const receive=(event:MessageEvent)=>{
      if(event.origin!==window.location.origin||event.source!==window.parent||event.data?.channel!==preparationAudioChannel||typeof event.data.suppressed!=='boolean')return;
      setAccountAudioSuppressed(event.data.suppressed);
    };
    window.addEventListener('message',receive);
    return ()=>{window.removeEventListener('message',receive);};
  },[accountProgress]);
  // The administrator's screen has no title page: it starts on the map, and going to the
  // title goes back to the dashboard.
  const onMap=useRef(false);
  useEffect(()=>{
    if(!onAdminExit)return;
    if(screen!=='home'){onMap.current=true;return;}
    if(onMap.current)onAdminExit();else setScreen('world');
  },[screen,onAdminExit]);
  useAppSettings();
  useEffect(() => { void loadAppSettings(); }, []);
  useEffect(() => { void startLiveUpdate(); }, []);
  const musicScene = round || screen === 'lesson' ? 'study' : screen === 'home' ? 'title' : screen === 'admin' ? undefined : 'world';
  useEffect(() => {
    if (!review && !lessonLook) setMusicScene(musicScene);
  }, [musicScene, review]);

  useEffect(()=>{
    if(typeof window==='undefined'||window.parent===window||(!accountProgress&&!invalidLearnerFrame))return;
    if(loadError||progress)window.parent.postMessage({channel:'kazu-learner-launch-v1',action:loadError?'error':'ready'},window.location.origin);
  },[accountProgress,invalidLearnerFrame,loadError,progress]);

  useEffect(() => {
    if (invalidLearnerFrame || (isolated && !accountProgress)) return;
    let active = true;
    (accountProgress ? requestLearnerProgress({action:'load'}) : loadProgress()).then(
      saved => { if (active) setProgress(saved); },
      () => { if (active) setLoadError(true); },
    );
    return () => { active = false; };
  }, [isolated,accountProgress,invalidLearnerFrame]);

  // A player registered with the departure door chooses the start before anything else.
  useEffect(() => {
    if (!accountProgress || !questionDatabaseEnabled) return;
    let active = true;
    departureOnServer('status', {}, true).then(status => {
      if (!active) return;
      if (status.state === 'confirmed') setConfirmedStart(status.island);
      else setDoor({});
    }, () => { /* A start that is still open refuses the first stage and says so. */ });
    return () => { active = false; };
  }, [accountProgress]);

  useEffect(() => {
    if (!guest) return;
    let active = true;
    // A browser that blocks storage must still be able to play.
    // The record first: an expired one also forgets the chosen island.
    loadGuestRecord().then(async saved => [saved, await loadGuestStart()] as const).then(
      ([saved, startGrade]) => { if (active) { setGuestStart(startGrade); setProgress(saved); } },
      () => { if (active) { setGuestSaveFailed(true); setProgress(emptyProgress); } },
    );
    return () => { active = false; };
  }, [guest]);

  useEffect(() => {
    if (__DEV__ || isolated) return;
    const controller = new AbortController();
    const refresh = () => {
      void readServerEntitlement(process.env.EXPO_PUBLIC_ENTITLEMENT_URL, controller.signal).then(next => {
        if (!controller.signal.aborted) setAccess(next);
      });
    };
    refresh();
    const interval = setInterval(refresh, 60_000);
    return () => { controller.abort(); clearInterval(interval); };
  }, [isolated]);

  useEffect(() => {
    if (!isolated && round && (!round.live || ['stage','test'].includes(round.live.mode)) && !canAccessStage(access, round.stage)) {
      setRound(undefined);
      setScreen('island');
    }
  }, [access, isolated, round]);

  // Restore the most recently played stage once the returned map is measured.
  useEffect(() => {
    if (!returnStageId || round || screen !== 'island' || mapTop === undefined || mapStageOffset === undefined || scrollViewportHeight <= 0) return;
    scroll.current?.scrollTo({ y: Math.max(0, mapTop + mapStageOffset - scrollViewportHeight * 0.48), animated: false });
    setReturnStageId(undefined);
  }, [returnStageId, round, screen, mapTop, mapStageOffset, scrollViewportHeight]);

  function blockHandwriting(value: boolean) {
    blockRef.current = value;
    setBlocked(value);
  }
  function resetAnswer() {
    autoTraceSubmitted.current=undefined;
    setAnswer('');
    setShowWorkedSolution(false);
    setMessage('');
    setDrawing(false);
    blockHandwriting(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  useLayoutEffect(()=>{
    if(preparation)resetAnswer();
  },[preparation?.turn]);
  function openLesson(lesson: UnitLesson, target?: WorldStage) {
    if (!progress || lessonWrite.current || starting.current || submitting.current) return;
    const saved = progress.lessons?.[lesson.id];
    // A sample stage lesson records nothing and leads to the questions of its own stage.
    const sampleStage = lesson.linkedStageIds.find(id => stageLessonFor(id) === lesson);
    target ??= sampleStage ? worldStageById.get(sampleStage) : undefined;
    const practice = isolated || testing || Boolean(sampleStage) || Boolean(saved?.completedAt && !target);
    const record = practice ? newLessonProgress() : saved ?? newLessonProgress();
    setLessonError('');
    setStartError('');
    resetAnswer();
    setRound(undefined);
    setLearning({ lesson, progress: record, target, practice });
    setScreen('lesson');
  }

  async function updateLesson(next: LessonProgress) {
    if (!progress || !learning || lessonWrite.current || next === learning.progress) return;
    lessonWrite.current = true;
    setSaving(true);
    setLessonError('');
    try {
      if (!isolated && !learning.practice) {
        const updated = { ...progress, lessons: { ...progress.lessons, [learning.lesson.id]: next } };
        await saveProgress(updated);
        setProgress(updated);
      }
      if (next.page !== learning.progress.page) scroll.current?.scrollTo({ y: 0, animated: false });
      setLearning({ ...learning, progress: next });
    } catch {
      setLessonError('がくしゅうを きろくできなかったよ。もういちど おしてね。');
    } finally {
      lessonWrite.current = false;
      setSaving(false);
    }
  }

  function answerPractice(item: PracticeItem, value: number) {
    return updateStudy(previous=>savePracticeAnswer(access,previous,item,value,new Date().toISOString()));
  }

  async function updateStudy(update: (previous: Progress)=>Progress) {
    if (isolated || !progress || testing || submitting.current) return false;
    const next = update(progress);
    if (next === progress) return false;
    submitting.current = true;
    setSaving(true);
    setStudyError('');
    try {
      await saveProgress(next);
      setProgress(next);
      return true;
    } catch {
      setStudyError('練習を保存できませんでした。もう一度お試しください。');
      return false;
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  async function startLive(stage:WorldStage, mode:LiveMode, eventId?:string, skills?:SkillId[]) {
    if (!progress || !gameOrigin || starting.current || submitting.current || lessonWrite.current) return;
    starting.current=true;
    setLoadingRound(true);
    setStartError('');
    try {
      const remote=await requestLiveRound(gameOrigin,{
        mode,stageId:mode==='checkpoint'?eventId:skills?undefined:stage.id,skills,
        excludeIds:progress.attempts.slice(-100).map(attempt=>attempt.problemId),
      });
      const problems:MathQuestion[]=remote.questions.map(card=>({
        ...card,answer:'',hint:'',explanation:'',clock:card.clock && {...card.clock,end:card.clock.start},
      }));
      resetAnswer();
      setLearning(undefined);
      setRound({stage,problems,index:0,correct:0,results:[],dialogueOffset:Math.floor(Math.random()*1000),
        usedHint:false,hintLevel:0,live:{origin:gameOrigin,mode,round:remote,eventId}});
    } catch (error) {
      setStartError(error instanceof Error ? error.message : '問題を読み込めませんでした。');
    } finally { starting.current=false; setLoadingRound(false); }
  }

  // A stopped or closing service must not start anything new, and a child who
  // cannot reach the server does not move on to another question.
  async function passMaintenance(step:'stage'|'question'){
    if(review||preparation)return true;
    if(gating.current)return false;
    gating.current=true;
    try{return await maintenanceAllows(step);}finally{gating.current=false;}
  }

  async function startCheckpoint(item:Checkpoint) {
    if (tapGuard.blocks()) return;
    if (!await passMaintenance('stage')) return;
    if(invalidLearnerFrame || (mapStart && (!progress || !learnerIslandAvailable(progress,mapStart,grade.id)))) return;
    if (mapStart && (!progress||!learnerCheckpointAvailable(progress,mapStart,item))) return;
    if (!review) playSound('walk');
    if (uiPreview) {
      if(!CHECK_GRADES.includes(item.after.gradeId)||item.number<1||item.number>10){
        setStartError('この かくにんテストは じゅんびちゅうだよ。'); return;
      }
      // The server picks, judges and records the check test too (C62).
      if (questionDatabaseEnabled && !adminPlay && serverBank(item.after.gradeId,'c',item.number)) {
        const size=roundSize(item.after.gradeId,'c');
        if (item.after.gradeId==='preschool' && !window.confirm(
          'かくにんテスト：'+size+'もん。'+Math.ceil(size*0.8)+'もん せいかいで クリアだよ。ヒントが つかえるよ。じかんは きめないよ。はじめる？')) return;
        if (starting.current) return;
        starting.current=true;
        setLoadingRound(true);
        setStartError('');
        try {
          const played=await startOnServer(item.after.gradeId+'.c'+String(item.number).padStart(2,'0'),
            () => window.confirm('とちゅうの ぼうけんが あります。やめて、この テストを はじめますか？'), accountProgress, mapStart);
          if (!played) return;
          const results:Feedback[]=played.results.map(right=>right?'correct':'incorrect');
          resetAnswer();
          setScreen('island');
          setRound({stage:{...item.after,title:'かくにんテスト '+item.number},checkpoint:{id:item.id,number:item.number},
            problems:played.questions,attempt:played.attempt,index:results.length,
            correct:results.filter(result=>result==='correct').length,results,dialogueOffset:0,usedHint:played.usedHint,hintLevel:0});
        } catch(error) {
          setStartError(error instanceof Error ? error.message : '問題を読み込めませんでした。');
        } finally {
          starting.current=false;
          setLoadingRound(false);
        }
        return;
      }
      // The preschool test is one question from each of its five stages (SR-G05).
      // Grade two's test exists only on the server.
      if (item.after.gradeId==='e2') { setStartError('この かくにんテストは じゅんびちゅうだよ。'); return; }
      const problems=item.after.gradeId==='e1'
        ? uiPreviewGradeOneCheckpoint(item.number)
        : (item.number===1?uiPreviewPreschoolCheckpointOne()
          :uiPreviewPreschoolCheckpoint(item.number)).filter((_,i)=>i%2===0);
      if (problems.length!==roundSize(item.after.gradeId,'c')) {
        setStartError('かくにんテストの もんだいを ひらけなかったよ。'); return;
      }
      resetAnswer();
      setStartError('');
      setScreen('island');
      setRound({stage:{...item.after,title:'かくにんテスト '+item.number},checkpoint:{id:item.id,number:item.number},
        problems,index:0,correct:0,results:[],dialogueOffset:0,usedHint:false,hintLevel:0});
      return;
    }
    if (!gameOrigin) { setStartError('確認テストを準備しています。'); return; }
    void startLive({...item.after,title:'確認テスト '+item.number},'checkpoint',item.id);
  }

  // The midterm and final: always asked and judged by the server.
  async function startExam(kind:'midterm'|'final', island:WorldGrade) {
    if (tapGuard.blocks()) return;
    if (!await passMaintenance('stage')) return;
    if (invalidLearnerFrame || !progress || starting.current) return;
    if (mapStart && !learnerExamAvailable(progress,mapStart,island,kind)) return;
    const road=kind==='midterm'?'m':'f', name=kind==='midterm'?'ちゅうかんテスト':'がくねんまつテスト';
    if (!uiPreview || !questionDatabaseEnabled || adminPlay || !serverBank(island.id,road,1)) {
      setStartError('この テストは じゅんびちゅうだよ。'); return;
    }
    const size=roundSize(island.id,road);
    if (!window.confirm(name+'：'+size+'もん。'+Math.ceil(size*0.8)+'もん せいかいで クリアだよ。ヒントは ないよ。'
      +'もどって なおしたり、とばしたり できて、さいごに まとめて さいてんするよ。じかんは きめないよ。はじめる？')) return;
    if (!review) playSound('walk');
    starting.current=true;
    setLoadingRound(true);
    setStartError('');
    try {
      const played=await startOnServer(island.id+'.'+road+'01',
        () => window.confirm('とちゅうの ぼうけんが あります。やめて、この テストを はじめますか？'), accountProgress, mapStart);
      if (!played) return;
      const answers:(string|null|undefined)[]=played.questions.map(()=>undefined);
      for (const [seq,input] of played.exam?.answers ?? []) answers[seq]=input;
      const index=Math.min(played.exam?.position ?? 0,played.questions.length-1);
      saveRev.current=Math.max(saveRev.current,played.exam?.rev ?? 0);
      resetAnswer();
      setAnswer(answers[index] ?? '');
      setLearning(undefined);
      setScreen('island');
      setRound({stage:{...island.stages[kind==='midterm'?24:49],title:name},checkpoint:{id:island.id+'.'+kind,number:0},
        exam:{kind,answers},problems:played.questions,attempt:played.attempt,index,correct:0,results:[],
        dialogueOffset:0,usedHint:false,hintLevel:0});
    } catch(error) {
      setStartError(error instanceof Error ? error.message : '問題を読み込めませんでした。');
    } finally {
      starting.current=false;
      setLoadingRound(false);
    }
  }

  // Saves an answer (null: skipped; left out: only moving) and goes to the question `to`;
  // past the last one the screen that hands the test in is shown.
  const saveRev=useRef(0);
  async function keepTest(value:string|null|undefined, to:number) {
    if (!round?.exam || submitting.current || saving) return;
    submitting.current=true;
    setSaving(true);
    setMessage('');
    const length=round.problems.length, index=Math.min(to,length-1);
    try {
      saveRev.current=Math.max(Date.now(),saveRev.current+1);
      await saveTestAnswer(round.attempt ?? '',round.index,value,saveRev.current,index,accountProgress);
      const answers=[...round.exam.answers];
      if (value!==undefined) answers[round.index]=value;
      tapGuard.mark();
      resetAnswer();
      setAnswer(answers[index] ?? '');
      setRound({...round,index,exam:{...round.exam,answers,confirming:to>=length}});
    } catch(error) {
      setMessage(error instanceof Error ? error.message : 'きろくを ほぞんできなかったよ。もういちど おしてね。');
    } finally {
      submitting.current=false;
      setSaving(false);
    }
  }

  async function handInTest() {
    if (!round?.exam || !round.checkpoint || !progress || submitting.current || saving || tapGuard.blocks()) return;
    submitting.current=true;
    setSaving(true);
    setMessage('');
    try {
      const judged=await submitTest(round.attempt ?? '',accountProgress);
      const checkpoints={...progress.checkpoints,[round.checkpoint.id]:{correct:judged.correct,total:judged.total,completedAt:new Date().toISOString()}};
      if (accountProgress) {
        setProgress(await requestLearnerProgress({action:'load'}));
      } else if (!isolated) {
        const next={...progress,checkpoints};
        setProgress(next);
        if (guest) await saveGuestRecord(next).then(()=>setGuestSaveFailed(false),()=>setGuestSaveFailed(true));
        else if (!learnerStart) await saveProgress(next);
      }
      tapGuard.mark();
      resetAnswer();
      setRound({...round,correct:judged.correct,complete:true,exam:{...round.exam,confirming:false,review:judged.review}});
      if (!review) playSound(passed(judged.correct,judged.total)?'clear':'tap');
    } catch(error) {
      setMessage(error instanceof Error ? error.message : 'きろくを ほぞんできなかったよ。もういちど おしてね。');
    } finally {
      submitting.current=false;
      setSaving(false);
    }
  }

  function startLiveStudy(mode:'daily'|'review'|'remediation'|'diagnosis',skills:SkillId[]) {
    const stage=worldGrades[0].stages[0];
    const title={daily:'毎日の学習',review:'定期復習',remediation:'克服練習',diagnosis:'基礎をたしかめる'}[mode];
    void passMaintenance('stage').then(open=>{if(open)void startLive({...stage,title},mode,undefined,skills);});
  }

  // A round of the growth path. The stage here only gives the screen its school year.
  async function startGrowth(chosen: GrowthUnit | 'check' | 'daily', teacher?: Teacher) {
    if (tapGuard.blocks() || starting.current || submitting.current) return;
    if (!await passMaintenance('stage')) return;
    starting.current=true;
    setLoadingRound(true);
    setStartError('');
    try {
      const kind=typeof chosen==='string'?chosen:'weak';
      const played=await startGrowthRound(typeof chosen==='string'?{kind:chosen}:{kind:'weak',unit:chosen.unit},
        () => window.confirm('とちゅうの ぼうけんが あります。やめて、'+({weak:'にがての もんだい',check:'たしかめる もんだい',daily:'きょうの がくしゅう'}[kind])+'を はじめますか？'));
      if (!played) return;
      const island=worldIslands.find(g=>g.id===played.grade) ?? worldIslands[0];
      const results:Feedback[]=played.results.map(right=>right?'correct':'incorrect');
      playSound('walk');
      resetAnswer();
      setRound({stage:{...island.stages[0],id:(island.id+'.growth') as WorldStage['id'],title:{weak:'苦手克服',check:'定着確認',daily:'今日の学習'}[kind],kind:'normal',order:0,questions:played.questions.length},
        growth:{unitName:played.unitName,kind,teacher},problems:played.questions,attempt:played.attempt,index:results.length,
        correct:results.filter(item=>item==='correct').length,results,dialogueOffset:0,usedHint:played.usedHint,hintLevel:0});
    } catch(error) {
      setStartError(error instanceof Error ? error.message : '問題を読み込めませんでした。');
    } finally {
      starting.current=false;
      setLoadingRound(false);
    }
  }

  // `chosen` is the island a guest picked a moment ago, before the screen has redrawn.
  async function start(stage: WorldStage, chosen?: string) {
    if (!chosen && tapGuard.blocks()) return;
    const from = chosen ?? mapStart;
    if (invalidLearnerFrame || !progress || starting.current || submitting.current || lessonWrite.current) return;
    if (from && !learnerStageAvailable(progress,from,stage)) return;
    // The trial road and the legend doors are not for guests.
    if (guest && stage.kind !== 'normal') return;
    if (!await passMaintenance('stage')) return;
    if (!review) playSound('walk');
    if (uiPreview) {
      // Preschool is asked and recorded by the server too (C62); tracing is judged here. The administrator's
      // free play and builds without the question database keep picking on the device.
      const preschoolOnServer = stage.gradeId==='preschool' && questionDatabaseEnabled && !adminPlay &&
        serverBank('preschool', stage.kind==='normal'?'n':stage.kind==='extra'?'t':'s',
          stage.order-(stage.kind==='normal'?0:stage.kind==='extra'?50:70)+1);
      if (preschoolOnServer || hasDevDraftRound(stage.gradeId,stage.kind,stage.order)) {
        starting.current=true;
        setLoadingRound(true);
        setStartError('');
        try {
          const played=questionDatabaseEnabled && !adminPlay ? await startOnServer(devBankName(stage.order,stage.gradeId),
            () => window.confirm('とちゅうの ぼうけんが あります。やめて、この ステージを はじめますか？'), accountProgress, from) : undefined;
          if (questionDatabaseEnabled && !adminPlay && !played) return;
          const problems=played?.questions ?? await loadDevDraftRound(stage.order,stage.gradeId);
          // A round left part of the way goes on from the next question.
          const results:Feedback[]=(played?.results ?? []).map(right=>right?'correct':'incorrect');
          resetAnswer();
          setLearning(undefined);
          setScreen('island');
          setRound({stage,problems,attempt:played?.attempt,index:results.length,correct:results.filter(item=>item==='correct').length,results,
            dialogueOffset:0,usedHint:played?.usedHint ?? false,hintLevel:0});
        } catch(error) {
          setStartError(error instanceof Error ? error.message : '問題を読み込めませんでした。');
        } finally {
          starting.current=false;
          setLoadingRound(false);
        }
        return;
      }
      if (stage.gradeId==='e1' && stage.kind==='normal') {
        // Grade-one trial uses the newly reviewed scope of ten per stage.
        // Keep the archived 100-question banks intact for separate QA/migration.
        const problems=uiPreviewRound(stage);
        if(problems.length!==10){setStartError('この ステージは じゅんびちゅうだよ。');return;}
        resetAnswer();setStartError('');setScreen('island');
        setRound({stage,problems,index:0,correct:0,results:[],
          dialogueOffset:0,usedHint:false,hintLevel:0});
        return;
      }
      if (hasStageBank(stage.id)) {
        // Public trial: these existing banks are now playable in the normal
        // adventure screen, without a login or a separate admin route.
        starting.current=true;
        setLoadingRound(true);
        setStartError('');
        try {
          const problems=await publicBankStageRound(stage);
          resetAnswer();
          setLearning(undefined);
          setScreen('island');
          setRound({stage,problems,index:0,correct:0,results:[],
            dialogueOffset:Math.floor(Math.random()*1000),usedHint:false,hintLevel:0});
        } catch(error) {
          setStartError(error instanceof Error ? error.message : '問題を読み込めませんでした。');
        } finally {
          starting.current=false;
          setLoadingRound(false);
        }
        return;
      }
      // A preschool round picked on the device is as long as the server's.
      const problems=stage.gradeId==='preschool'
        ? pickPreschoolRound(uiPreviewRound(stage) as BankQuestion[],stage.questions) : uiPreviewRound(stage);
      if (!problems.length) { setStartError('このステージの体験用問題は準備中です。'); return; }
      setStartError('');
      resetAnswer();
      setScreen('island');
      setRound({stage,problems,index:0,correct:0,results:[],dialogueOffset:0,usedHint:false,hintLevel:0});
      return;
    }
    const action = worldStageAction(playMode, progress, stage, access);
    if (action === 'premium') { setShowPlanInfo(true); scroll.current?.scrollTo({ y: 0 }); return; }
    if (action === 'locked') return;
    if (action === 'learn') {
      const lesson = lessonForStage(stage.id);
      if (lesson) openLesson(lesson, stage);
      return;
    }
    if (gameOrigin) { await startLive(stage,testing?'test':'stage'); return; }
    starting.current = true;
    setLoadingRound(true);
    setStartError('');
    const attemptSeed = testing ? testRoundSeed.current++ : progress.attempts.length;
    try {
      const problems = await prepareStageRound(stage, playMode, attemptSeed, access);
      resetAnswer();
      setLearning(undefined);
      setScreen('island');
      setRound({
        stage,
        problems,
        index: 0,
        correct: 0,
        results: [],
        dialogueOffset: Math.floor(Math.random() * 1000),
        usedHint: false,
        hintLevel: 0,
      });
    } catch {
      setStartError(appText('start.failed', 'もんだいを ひらけなかったよ。もういちど えらんでね。'));
    } finally {
      starting.current = false;
      setLoadingRound(false);
    }
  }

  const question = round?.problems[round.index];
  const bankQuestion = question && isBankQuestion(question) ? question : undefined;
  const canReadWorkedSolution = review ? review.detailed : uiPreview || canAccessFeature(access, 'workedSolutions');
  const liveCard=round?.live?.round.questions[round.index];
  const diagram=preparation?.diagram ?? bankQuestion?.diagram ?? liveCard?.diagram;
  // A part this build does not have: the question is not asked, with a way back (C75).
  const updateNeeded=Boolean(question && (!canDraw(diagram) || (bankQuestion && !canAsk(bankQuestion))));
  const preschoolStage=Boolean(round?.stage.gradeId==='preschool' && (preschoolGuideTitles[round.stage.id] || uiPreview));
  const countingGuide=Boolean(preschoolStage && diagram?.kind==='countingBoard' && diagram.guide);
  // Grade one reads these labels in kana.
  const kana=round?.stage.gradeId==='e1';
  // Grade 2 reads kanji with their reading above, on the headings around a question too.
  const secondGrade=round?.stage.gradeId==='e2';
  const label=(text:string)=>kana?gradeOneKana(text):secondGrade?text.replace('単元・カテゴリ','｜単元《たんげん》・カテゴリ').replace('試練の道','｜試練《しれん》の ｜道《みち》').replace('伝説のトビラ','｜伝説《でんせつ》の トビラ'):text;
  // Legend doors (owner, 2026-12-27): a miss never shows the answer or the explanation.
  // The server also says so for a legend question asked again outside its stage.
  const hideAnswer=Boolean(round?.feedback==='incorrect' && (round.stage.kind==='secret' || (question as {withheld?:boolean}|undefined)?.withheld));
  const numeralGuide=Boolean(preschoolStage && bankQuestion?.preschoolNumberActivity);
  const pictureMatching=Boolean(preschoolStage && bankQuestion?.preschoolNumberMatch);
  const sequenceFill=Boolean(preschoolStage && bankQuestion?.preschoolSequenceFill && !review && !round?.live);
  const traceActivity=Boolean(uiPreview && bankQuestion?.preschoolTrace && !round?.feedback);
  const autoTraceEnabled=Boolean(uiPreview && !review && bankQuestion?.preschoolTrace);
  const autoGradePreschoolChoice=shouldAutoGradePreschoolChoice(
    round?.stage,question?.type,Boolean(review),
    Boolean(bankQuestion?.preschoolTrace || bankQuestion?.preschoolNumberMatch),
  );
  // Every ordinary choice question is answered below the problem with a
  // single tap, also on the admin check screen, so it plays as the game does.
  // Tracing and picture-to-number linking keep their own input flows.
  const inlineChoice=Boolean(question?.type==='choice' && !countingGuide && !numeralGuide &&
    !pictureMatching && !sequenceFill && !bankQuestion?.preschoolTrace);
  // The memo is absent for choice questions, so the results must not keep
  // the old two-column desktop layout with an empty left side.
  const choiceFeedback=Boolean(round?.feedback && question?.type==='choice');
  const displayedChoices=displayedChoiceOptions(question?.choices);
  const directionalChoices=Boolean(displayedChoices && displayedChoices!==question?.choices);
  // Toy-identity questions should show the SAME toy picture as the scene,
  // whether it is laid out vertically or left-to-right.
  const youngest=round?.stage.gradeId==='e1' || round?.stage.gradeId==='preschool';
  // Shape names stay side by side under their pictures.
  const solidChoices=!diagram&&!question?.figure&&isSolidChoices(question?.choices);
  const longestChoice=Math.max(0,...(question?.choices??[]).map(choice=>rubyBase(choice).length));
  const formulaChoices=Boolean(question?.choices?.length) && question!.choices!.every(choice=>/[0-9□△○)）]\s*[×÷＋−+\-＝=＜＞<>]\s*[0-9□△○(（]/.test(rubyBase(choice)));
  const spatialPictureChoices=Boolean(diagram?.kind==='countingBoard' &&
    (diagram.arrangement==='vertical-position' || diagram.arrangement==='position-row'));
  const hints = preparation ? [] : liveCard ? round?.liveHints ?? [] : round?.exam ? [] : bankQuestion?.hints ?? question?.guidedHints ?? (question ? [question.hint] : []);
  const handwritingAllowed = question?.type === 'number' && (Boolean(preparation) || Boolean(liveCard) || Boolean(bankQuestion?.wholeAnswer) || !bankQuestion?.serverGraded && Number.isInteger(Number(question.answer)) && Number(question.answer) >= 0);
  const shownMode: AnswerMode = mode === 'handwriting' && !handwritingAllowed ? 'panel' : mode;

  async function showHint() {
    if (preparation || !round || !question || round.feedback || submitting.current) return;
    if (!review) playSound('tap');
    if (!round.live) {
      setRound({...round,hintLevel:round.hintLevel+1,usedHint:true});
      return;
    }
    submitting.current=true;
    setSaving(true);
    setMessage('');
    try {
      const result=await requestLiveHint(round.live.origin,round.live.round.token,question.id,round.hintLevel);
      setRound({...round,liveHints:result.hint?[...hints,result.hint]:hints,noMoreHints:!result.more,
        hintLevel:result.hint?round.hintLevel+1:round.hintLevel,usedHint:round.usedHint||Boolean(result.hint)});
    } catch(error) {
      setMessage(error instanceof Error ? error.message : label('ヒントを読み込めませんでした。'));
    } finally { submitting.current=false; setSaving(false); }
  }

  typing.current = event => {
    if (shownMode !== 'panel' || question?.type !== 'number' || !round || round.feedback || saving || bankQuestion?.preschoolTrace ||
      bankQuestion?.diagram?.kind === 'matchstick' || judgedByLines(bankQuestion?.diagram) || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select')) return;
    if (event.key === 'Enter') {
      // A button reached with the keyboard keeps its own Enter.
      if (target?.matches?.(':focus-visible')) return;
      event.preventDefault(); event.stopPropagation(); void submit(); return;
    }
    if (/^[0-9]$/.test(event.key)) setAnswer(value => applyNumberPadKey(value, event.key));
    else if (event.key === 'Backspace') setAnswer(value => applyNumberPadKey(value, 'けす'));
    else if (event.key === '-') setAnswer(value => value.startsWith('-') ? value.slice(1) : '-' + value);
    else if (event.key === '.') setAnswer(value => value.includes('.') ? value : value + '.');
    else return;
    event.preventDefault(); setMessage('');
  };

  async function submit(selectedAnswer?: string) {
    if (tapGuard.blocks()) return;
    if (!round || !progress || !question || (!isolated && !round.growth && !round.live && !canAccessStage(access, round.stage)) || round.feedback || submitting.current || saving ||
      (shownMode === 'handwriting' && (blockRef.current || drawing))) return;
    // 幼児の1タップ回答では、setStateの完了を待たず、押された数字をそのまま採点する。
    if (!review) unlockSound();
    const submittedAnswer = selectedAnswer ?? answer;
    if (selectedAnswer !== undefined) setAnswer(selectedAnswer);
    const sticks=bankQuestion?.diagram?.kind==='matchstick' ? bankQuestion.diagram : undefined;
    const placing=judgedByLines(bankQuestion?.diagram);
    if (sticks && !submittedAnswer) { setMessage('ぼうを 1ぽん うごかしてね。'); return; }
    if (placing && !submittedAnswer) { setMessage('ぜんぶの ○に すうじを おいてね。'); return; }
    if (!sticks && !placing && !isValidMathAnswer(question, submittedAnswer)) {
      setMessage(question.type === 'choice' ? 'こたえを ひとつ えらんでね。' : 'こたえを すうじで いれてね。');
      if (shownMode === 'keyboard') keyboard.current?.focus();
      return;
    }

    // Preparation never enters local grading, normal progress or rewards.
    if(preparation){preparation.onAnswer(submittedAnswer);return;}
    if(round.exam){await keepTest(submittedAnswer,round.index+1);return;}
    const now = new Date().toISOString();
    submitting.current = true;
    setSaving(true);
    setMessage('');
    const serverGraded = bankQuestion?.serverGraded ? bankQuestion : undefined;
    const submitted = sticks ? Number(isMatchstickSolution(sticks,submittedAnswer)) : placing ? Number(isEqualLineSums(placing,submittedAnswer)) : question.type === 'choice'
      ? question.choices?.indexOf(submittedAnswer) ?? -1
      : Number(submittedAnswer.normalize('NFKC').replaceAll('−', '-'));
    try {
      const graded=round.live ? await requestLiveGrade(round.live.origin,round.live.round.token,question.id,submittedAnswer) : undefined;
      const judged=serverGraded ? await answerOnServer(round.attempt ?? '',round.index,submittedAnswer,round.hintLevel>0,accountProgress) : undefined;
      const correctAnswer=judged?.correct ?? graded?.correct ?? (sticks ? isMatchstickSolution(sticks,submittedAnswer) : placing ? isEqualLineSums(placing,submittedAnswer) : checkMathAnswer(question,submittedAnswer));
      const newCorrect=round.correct+Number(correctAnswer);
      const result:Feedback=correctAnswer?'correct':'incorrect';
      const attempt = {
        problemId: question.id,
        stageId: liveCard?.stageId ?? round.stage.id,
        skillId: question.skillId,
        submitted,
        correct: correctAnswer,
        answeredAt: now,
      };
      const liveMode=round.live?.mode;
      const activity=liveMode==='daily'||liveMode==='review'||liveMode==='remediation'||liveMode==='diagnosis' ? liveMode : undefined;
      const last=round.index===round.problems.length-1;
      const special=round.live && !['stage','test'].includes(round.live.mode);
      // A growth round clears no stage: only the server records it (DD_GROWTH 2).
      let saved=isolated ? undefined : round.growth ? undefined : special ? (testing ? undefined : recordAttempt(progress,{...attempt,activity},false))
        : progressAfterWorldAnswer(playMode,progress,attempt,last
          // A round left unfinished before the round length changed is scored on its own length.
          ? {stage:{...round.stage,questions:round.problems.length},correct:newCorrect,usedHint:round.usedHint}: undefined);
      if (saved && last && round.live?.mode==='checkpoint' && round.live.eventId) {
        saved={...saved,checkpoints:{...saved.checkpoints,[round.live.eventId]:{correct:newCorrect,total:round.problems.length,completedAt:now}}};
      }
      if (saved && last && (activity==='daily'||activity==='review')) {
        saved=completeLiveStudy(saved,activity,question.skillId,newCorrect,round.problems.length,new Date(now));
      }
      const problems=graded ? round.problems.map((item,index)=>index===round.index
        ? {...item,answer:graded.answer,explanation:graded.explanation,steps:graded.steps,clock:graded.clock??item.clock}
        : item) : judged ? round.problems.map((item,index)=>index===round.index
        ? {...item,...judged,clock:judged.clock??item.clock}
        : item) : round.problems;
      if (accountProgress && last && !round.stage.sampleOnly && !round.growth) {
        // A round the server judged is already recorded: the map is read back, not reported.
        const restored=await requestLearnerProgress(serverGraded ? {action:'load'}
          : {action:'save',stageId:round.checkpoint?.id??round.stage.id,correct:newCorrect,perfect:newCorrect===10&&!round.usedHint&&!round.checkpoint});
        setProgress(restored);
      } else if (learnerStart && last && !round.checkpoint && !round.stage.sampleOnly && !round.growth) {
        setProgress(previous=>previous ? finishWorldStage(previous,{...round.stage,questions:round.problems.length},newCorrect,round.usedHint,now) : previous);
      }
      if (saved) {
        await saveProgress(saved);
        setProgress(saved);
      }
      if (guest && !testing) {
        const next=progressAfterGuestAnswer(progress,attempt,last
          ? {stage:{...round.stage,questions:round.problems.length},checkpointId:round.checkpoint?.id,correct:newCorrect,total:round.problems.length,usedHint:round.usedHint}
          : undefined);
        setProgress(next);
        // Failing to write must not stop the game; the notice says so.
        await saveGuestRecord(next).then(()=>setGuestSaveFailed(false),()=>setGuestSaveFailed(true));
      }
      tapGuard.mark();
      setRound({ ...round, problems, correct: newCorrect, results: [...round.results, result], feedback: result });
      if (!review) playSound(result);
    } catch (error) {
      setMessage((round.live || serverGraded) && error instanceof Error ? error.message : 'きろくを ほぞんできなかったよ。もういちど おしてね。');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  async function advance() {
    if (!round || !round.feedback) return;
    if (tapGuard.blocks()) return;
    // The last answer only opens the result; anything before it asks a new question.
    if (round.index < round.problems.length - 1 && !await passMaintenance('question')) return;
    tapGuard.mark();
    resetAnswer();
    if (round.index === round.problems.length - 1) {
      setRound({ ...round, complete: true, hintLevel: 0 });
      if (!review && !round.checkpoint && !round.growth && (!round.live || ['stage','test'].includes(round.live.mode)) && round.correct >= Math.ceil(Math.min(round.stage.questions,round.problems.length) * 0.8)) playSound('clear');
      else if (!review) playSound('tap');
    } else {
      setRound({ ...round, index: round.index + 1, feedback: undefined, hintLevel: 0, liveHints:undefined, noMoreHints:false });
      if (!review) playSound('tap');
    }
  }

  // Digit recognition grades the tracing automatically. Moving to the next
  // question is always an explicit tap on the feedback screen's button.

  // The guest confirmed where to start (DD_PROGRESS 4): fix it and show that island's map.
  // No stage is started for them.
  async function startTrial(next: WorldGrade) {
    if (tapGuard.blocks()) return;
    if (!uiPreview || learnerStart || review || starting.current || submitting.current || !progress) return;
    if (!await passMaintenance('stage')) return;
    if (!trialStageForGrade(next)) return;
    if (guest) {
      setGuestStart(next.id);
      await saveGuestStart(next.id).catch(()=>setGuestSaveFailed(true));
    }
    resetAnswer();
    setRound(undefined);
    setStartError('');
    setGrade(next);
    setScreen('island');
    playSound('walk');
  }

  // The start is fixed: the map of that island is shown. No stage is started.
  async function departed(island: string) {
    const next = worldIslands.find(item => item.id === island);
    setDoor(undefined);
    setDoorWaiting(false);
    if (!next) return;
    if (guest) {
      setGuestStart(next.id);
      await saveGuestStart(next.id).catch(()=>setGuestSaveFailed(true));
    } else setConfirmedStart(next.id);
    resetAnswer();
    setRound(undefined);
    setStartError('');
    setGrade(next);
    setScreen('island');
    playSound('walk');
  }

  function goToIsland() {
    if (tapGuard.blocks()) return;
    if (starting.current || submitting.current || lessonWrite.current) return;
    if(preparation){if(!saving)preparation.onStop();return;}
    if (review) { review.onClose(); return; }
    if (round?.growth) { setStartError(''); resetAnswer(); setRound(undefined); setScreen('growth'); return; }
    const returningToIsland = !round?.live || ['stage', 'test'].includes(round.live.mode);
    setReturnStageId(returningToIsland ? round?.stage.id ?? learning?.target?.id : undefined);
    setMapTop(undefined);
    setMapStageOffset(undefined);
    setLearning(undefined);
    setStartError('');
    resetAnswer();
    setRound(undefined);
    setScreen(round?.live?.mode==='daily'||round?.live?.mode==='review'?'study-plan':
      round?.live?.mode==='diagnosis'||round?.live?.mode==='remediation'?'study':'island');
  }
  function openGrade(next: WorldGrade) {
    if(!progress || invalidLearnerFrame || (mapStart && !learnerIslandAvailable(progress,mapStart,next.id))) return;
    if (!review) playSound('walk');
    if (!uiPreview && next.id === 'sage' && !hasPremium(access)) { setShowPlanInfo(true); scroll.current?.scrollTo({ y: 0 }); return; }
    resetAnswer();
    setStartError('');
    setReturnStageId(undefined);
    setMapTop(undefined);
    setMapStageOffset(undefined);
    setGrade(next);
    setScreen('island');
  }

  // For registered players, whose rounds the server records (C72).
  // A registered player's screen counts as an isolated one, so `testing` is true there: it cannot
  // be used to hide the growth path.
  const growthOpen = Boolean(accountProgress && questionDatabaseEnabled && !review);
  function openGrowth() { playSound('tap'); resetAnswer(); setStartError(''); setScreen('growth'); }

  const perfect = Boolean(round && round.correct === round.problems.length && !round.usedHint);
  const specialRound=Boolean(round?.checkpoint || (round?.live && !['stage','test'].includes(round.live.mode)) || round?.growth);
  const cleared = Boolean(round && !specialRound && round.correct >= Math.ceil(Math.min(round.stage.questions,round.problems.length) * 0.8));
  const nextStage = round && !round.checkpoint && !round.growth && (!round.live || ['stage','test'].includes(round.live.mode)) && worldIslands.find(g=>g.id===round.stage.gradeId)?.stages[round.stage.order + 1];
  const canContinue = !review && nextStage && progress && (uiPreview
    ? (mapStart ? learnerStageAvailable(progress,mapStart,nextStage) : (hasDevDraftRound(nextStage.gradeId,nextStage.kind,nextStage.order)||hasStageBank(nextStage.id)||Boolean(uiPreviewRound(nextStage).length)))
    : ['play', 'learn'].includes(worldStageAction(playMode, progress, nextStage, access)));
  const roundCheckpoint=round&&checkpointsFor(worldIslands.find(g=>g.id===round.stage.gradeId)??grade).find(c=>c.after.id===round.stage.id);
  const checkpointCleared=Boolean(round?.checkpoint&&passed(round.correct,round.problems.length));
  const testName=round?.exam ? (round.exam.kind==='midterm'?'ちゅうかんテスト':'がくねんまつテスト')
    : round?.checkpoint ? 'かくにんテスト '+round.checkpoint.number : '';
  // The midterm or final that now stands next on the road, offered on the result screen.
  const roundIsland=round && worldIslands.find(g=>g.id===round.stage.gradeId);
  const examDue=mapStart&&progress&&round&&!round.exam&&roundIsland&&(round.stage.order===24||round.stage.order===49)
    ? ([round.stage.order===24?'midterm':'final'] as const).find(kind=>
      learnerExamAvailable(progress,mapStart,roundIsland,kind)&&!checkpointPassed(progress,roundIsland.id+'.'+kind))
    : undefined;
  const checkpointDue=Boolean(mapStart&&progress&&roundCheckpoint&&!round?.checkpoint&&learnerCheckpointAvailable(progress,mapStart,roundCheckpoint)&&!checkpointPassed(progress,roundCheckpoint.id));
  const afterCheckpoint=round?.checkpoint&&checkpointCleared&&worldIslands.find(g=>g.id===round.stage.gradeId)?.stages[round.stage.order+1];
  const canContinueCheckpoint=mapStart&&progress&&afterCheckpoint&&learnerStageAvailable(progress,mapStart,afterCheckpoint);
  const lessonStage = learning && (learning.target ?? grade.stages.find(stage => learning.lesson.linkedStageIds.includes(stage.id)));
  const canChallenge = lessonStage && progress && (Boolean(stageLessonFor(lessonStage.id)) || canPlayWorldStage(playMode, progress, lessonStage, access));
  const newlyEarnedTitles = round && progress && !testing && !guest ? adventureTitles(progress).filter(t=>t.unlocked).length : 0;
  // Both maps and the question screen prioritize the child's next action.
  // The release notice remains on the title and in a small world-map footer.
  const worldMapFirst = !round && screen === 'world';
  const preschoolMapFirst = !round && screen === 'island' && grade.id === 'preschool';
  const preschoolChildView = preschoolMapFirst || Boolean((!review || review.asPlayed) && round?.stage.gradeId === 'preschool');
  const standardIslandMapFirst = !round && screen === 'island' && isStandardPixelIsland(grade.id);
  const compactHome = isPortraitTitleLayout(viewport,viewportHeight) && screen === 'home' && !round;
  const compactQuestion = Boolean(round && question && !round.complete);
  // One phone screen holds the whole question: back link, header, diagram, choices and hint button.
  const phoneFit = compactQuestion && round?.stage.gradeId!=='preschool' && !preschoolStage && !preparation && viewport<600;
  // A study page fits its first screen the way a question does: the release notice and title bar are left out.
  const lessonFirst = !round && screen === 'lesson' && Boolean(learning);
  const standardIslandChildView = worldMapFirst || (!round && screen === 'growth') || compactQuestion || preschoolChildView || standardIslandMapFirst || lessonFirst ||
    Boolean((!review || review.asPlayed) && round?.stage.gradeId === 'e1');

  // The number pad and the writing paper need the room: Euler and the lights step aside on phones.
  const roomForInput = phoneFit && !round?.feedback && question?.type==='number' && !bankQuestion?.preschoolTrace && shownMode!=='keyboard';
  // A low PC window (a laptop browser) packs a number question the way a phone does, with the
  // pad under the question, so the whole pad is on screen (owner, 2027-01-01).
  const lowPc = compactQuestion && round?.stage.gradeId!=='preschool' && !preschoolStage && !preparation && viewport>=600 && viewportHeight<850
    && !round?.feedback && (question?.type==='number' || question?.type==='choice') && !bankQuestion?.preschoolTrace;
  const packed = phoneFit || lowPc;
  // On a wide screen the question sits in the middle, in line with its picture and choices.
  const centerQuestion = !preschoolStage && viewport>=600;
  // Sized by the height that is visible, not by the model: a low screen gets smaller room
  // around the same things, a very low one leaves out Euler and the lights (owner, 2026-12-31).
  const lowScreen = phoneFit && viewportHeight<640;
  const tinyScreen = phoneFit && viewportHeight<560;
  // On a low phone screen, three short answers under a picture share one row, so all can be seen.
  const wideRow = viewport>=600 && Boolean(question?.choices?.every(choice=>rubyBase(choice).length<=8));
  const shortRow = wideRow || (lowScreen && question?.choices?.length===3 && question.choices.every(choice=>rubyBase(choice).length<=4))
    || Boolean(lowScreen && question?.choices?.length===4 && question.choices.every(choice=>rubyBase(choice).length<=12
      // Half a phone's width holds a word of seven characters, set a little smaller.
      && rubyBase(choice).split(/[ 　、（）]/u).every(word=>word.length<=7)));
  // On a PC four answers sit two to a row, so a picture and every choice share one screen.
  const pairRows = viewport>=600 && !preschoolStage && !shortRow && question?.choices?.length===4 && question.choices.every(choice=>rubyBase(choice).length<=24);
  // A small phone leaves out Euler and the lights so the question fits (owner, 2027-01-01).
  const smallPhone = phoneFit && viewportHeight<660;
  const difficultyMark = round && !preparation && !countingGuide && <Text style={styles.difficulty}>{ruby(label(round.stage.kind==='secret'?stageLabels.secret:round.stage.kind==='extra'?stageLabels.extra:bankQuestion ? difficultyLabel(bankQuestion.difficulty)
    : round.index<3?'● きほん':round.index<8?'● ひょうじゅん':'★ おうよう'))}</Text>;
  if (door) {
    const asked = (question: DepartureQuestion) => <AdventureWorld preparation={{ turn: question.turn, stage: question.stage,
      question: question.question, pending: question.pending, error: question.error, onStop: question.onStop,
      onAnswer: answer => { if (answer !== null) question.onAnswer(answer); },
      departure: { title: question.title, index: question.index, total: question.total, onPrevious: question.onPrevious },
      round: { stage: question.stage, problems: [question.question], index: 0, correct: 0, results: [],
        dialogueOffset: question.turn, usedHint: false, hintLevel: 0 } }}/>;
    return <DepartureDoor grade={door.grade} signedIn={accountProgress} renderQuestion={asked}
      renderFigure={question => <>
        {question.figure && <StudyFigureView figure={question.figure}/>}
        {question.diagram && <QuestionDiagram diagram={question.diagram} phase="solution" story={question.question}/>}
      </>}
      onDone={island => void departed(island)} onClose={guest ? () => { setDoor(undefined); setScreen('home'); } : undefined}
      onHome={accountProgress ? () => { setDoor(undefined); setDoorWaiting(true); setScreen('home'); } : undefined}/>;
  }
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView ref={scroll} style={[styles.scrollViewport,compactQuestion&&scrollGutterViewport]} keyboardShouldPersistTaps="handled" scrollEnabled={!round||!drawing}
        onLayout={event=>setScrollViewportHeight(event.nativeEvent.layout.height)}
        contentContainerStyle={[styles.scroll,standardIslandMapFirst&&styles.preschoolScroll,screen==='world' && !round && styles.worldMapScroll,compactHome && styles.portraitHomeScroll,compactQuestion && styles.questionScroll,phoneFit && styles.phoneScroll]}>
        <View pointerEvents={loadingRound ? 'none' : 'auto'} accessibilityState={{ busy: loadingRound }}
          style={[styles.shell,standardIslandMapFirst&&styles.preschoolShell,round && !round.complete && styles.playShell,screen==='world' && !round && styles.worldMapSlightlyWider,compactHome && styles.portraitHomeShell,phoneFit && styles.phoneShell]}>
          {!round && screen !== 'lesson' && screen !== 'study-plan' && screen !== 'growth' && screen!=='home' && !worldMapFirst && !standardIslandMapFirst && <VersionNotice/>}
          {screen!=='home' && uiPreview && !standardIslandChildView && <View style={[styles.playPanel,compactHome && styles.portraitPreview]} testID="kazu-sample-only-preview">
            {compactHome ? <Text accessibilityRole="header" style={styles.portraitPreviewText}>{accountProgress?'限定テスト・プレイヤー別記録':'試作版・幼児65／小1 50ステージ'}</Text> : <>
            <Text accessibilityRole="header" style={styles.answerHeading}>数のトビラ 試作版</Text>
            <Text style={styles.explanation}>小1は全50ステージのカリキュラム確認用10問ずつを公開中です。以前の100問バンクは別途保管し、教材の見直し後に再統合します。幼児65ステージも遊べます。{accountProgress?'ステージの結果はプレイヤーごとに保存されます。':guest?(questionDatabaseEnabled?'ログインしないときの記録は、この端末とサーバーに保存されます。名前などは取りません。90日使わないと消え、ブラウザのデータを消すと戻せません。アカウントを作るときに引き継げます。':'ログインしないときの記録は、この端末だけに保存されます。'):'試作版の回答記録は保存されません。'}</Text></>}
            <Text selectable style={compactHome ? styles.portraitVersion : styles.hintNote}>バージョン {RELEASE_VERSION}</Text>
          </View>}
          {__DEV__ && !review && !standardIslandChildView && <View style={styles.navigation}>
            <Text style={styles.logo}>開発用プラン　{hasPremium(access) ? '有料ユーザー' : '無料ユーザー'}</Text>
            <View style={styles.navigationHeader}>
              <GameButton label="無料ユーザー" secondary disabled={loadingRound || saving} onPress={() => { setAccess(freeAccess); setShowPlanInfo(false); }} />
              <GameButton label="有料ユーザー" secondary disabled={loadingRound || saving} onPress={() => { setAccess({ plan: 'premium', verifiedUntil: Infinity }); setShowPlanInfo(false); }} />
            </View>
          </View>}
          {showPlanInfo && <View style={styles.playPanel}>
            <Text accessibilityRole="header" style={styles.rewardMessage}>プレミアムのご案内</Text>
            <Text style={styles.explanation}>試練の道・伝説のトビラ・賢者の島でのプレイと、途中式や図を使った詳しい解説はプレミアムで利用できます。冒険の道、単元学習、基本の解説は無料です。</Text>
            <GameButton label="とじる" secondary onPress={() => setShowPlanInfo(false)} />
          </View>}
          {loadingRound && <Text accessibilityLiveRegion="polite">もんだいを よみこんでいるよ…</Text>}
          {!!startError && <Text accessibilityLiveRegion="polite" style={styles.error}>{startError}</Text>}
          {screen === 'home' && !round ? (
            <>
              <AdventureHome compact={compactHome} hasAdventureHistory={Boolean(progress&&(progress.attempts.length||Object.keys(progress.stages).length||Object.keys(progress.checkpoints??{}).length))} mode={playMode} loading={!progress} preview={uiPreview} onTrialStart={uiPreview && !learnerStart && !(guest && guestStart) ? startTrial : undefined} onDeparture={guest && questionDatabaseEnabled ? grade => { playSound('walk'); setDoor({grade}); } : undefined} onGuestContinue={guest && guestStart ? () => { playSound('walk'); resetAnswer(); setScreen('world'); } : undefined}
                onStart={() => { playSound('walk'); resetAnswer(); if (doorWaiting) setDoor({}); else setScreen('world'); }} onTitles={() => { playSound('tap'); setScreen('titles'); }} onGrowth={growthOpen ? () => { if (doorWaiting) setDoor({}); else openGrowth(); } : undefined}
                soundOn={soundOn} onSoundChange={next => { setSoundEnabled(next); setSoundOn(next); if (next) playSound('correct'); }}
                soundLevel={soundLevel} onSoundLevelChange={next => { setSoundVolume(next); setSoundLevel(next); if (soundOn && next > 0) playSound('correct'); }}
                musicOn={musicOn} musicLevel={musicLevel} onMusicChange={next=>{setMusicEnabled(next);setMusicOn(next);if(next)unlockMusic();}}
                onMusicLevelChange={next=>{setMusicVolume(next);setMusicLevel(next);}} guest={guest} guestActivity={activity.available?activity:undefined} />
              {/* Under everything on the title, small: the owner keeps the words and the version, not the strip on top (2027-01-02). */}
              {uiPreview && <View testID="kazu-sample-only-preview" style={styles.titleFootnote}><Text testID={accountProgress?'learner-record-notice':'guest-record-notice'} style={styles.titleFootnoteText}>{releaseNotice({account:Boolean(accountProgress),guestSaveFailed,server:questionDatabaseEnabled})}</Text><NoticeButton/><Text testID="title-release-version" selectable style={styles.titleFootnoteText}>ver. {RELEASE_VERSION}</Text></View>}

            </>
          ) : !standardIslandChildView ? (
            <View style={styles.navigation}>
              <View style={styles.navigationHeader}>
                {round ? <Text style={styles.logo}>数のトビラ</Text> : (
                  <Pressable accessibilityRole="button" accessibilityLabel="トップへもどる" disabled={saving}
                    onPress={() => { resetAnswer(); setLearning(undefined); setScreen('home'); }} style={styles.homeLink}>
                    <Text style={styles.logo}>‹ 数のトビラ</Text>
                  </Pressable>
                )}
                <PlayerNameTag/>
                {!learnerStart && <ModeBadge mode={playMode} />}
              </View>
            </View>
          ) : null}
          {!progress && (
            <Text style={styles.loading}>{loadError ? 'きろくを よみこめなかったよ。アプリを ひらきなおしてね。' : 'ぼうけんの じゅんびを しているよ…'}</Text>
          )}
          {__DEV__ && process.env.EXPO_PUBLIC_KAZU_DB_ONLY !== '1' && !round && screen === 'home' && <GameButton label="開発用・端末内の問題レビュー" onPress={() => setScreen('admin')}/>}
          {__DEV__ && process.env.EXPO_PUBLIC_KAZU_DB_ONLY !== '1' && !round && screen === 'admin' && <QuestionReviewAdmin onBack={() => setScreen('home')}/>}
          {progress && !round && screen === 'study' && <GameButton label="個別学習・復習・成長レポート"
            disabled={saving} onPress={()=>{setStudyError('');setScreen('study-plan');}}/>}
          {progress && !round && screen === 'study-plan' && <StudyPlanner access={access} progress={progress} busy={saving}
            error={studyError} onLiveStart={gameOrigin?startLiveStudy:undefined} onUpdate={updateStudy} onBack={()=>setScreen('study')}/>}
          {progress && !round && screen === 'study' && <StudyWorkshop access={access} progress={progress} busy={saving}
            error={studyError} onLiveStart={gameOrigin?startLiveStudy:undefined} onAnswer={answerPractice} onBack={()=>setScreen('world')}/>}
          {progress && !round && screen === 'world' &&
            <WorldMap780 progress={progress} mode={playMode} access={access} onGrade={openGrade} onTitles={()=>setScreen('titles')} onHome={()=>{resetAnswer();setLearning(undefined);setScreen('home');}} preview={uiPreview} learnerStartGrade={mapStart} hideTitles={guest}/>}
          {progress && !round && growthOpen && screen === 'world' && <GameButton label="成長の道" gold onPress={openGrowth}/>}
          {progress && !round && !testing && !guest && screen === 'world' && <GameButton label="まなびの広場" onPress={()=>{ setStudyError(''); setScreen('study'); }}/>}
          {worldMapFirst && uiPreview && <View style={{alignItems:'center',padding:4}} testID="world-map-release-footer"><Text style={{color:'#596579',fontSize:11,textAlign:'center'}}>{releaseNotice({account:Boolean(accountProgress),guestSaveFailed,server:questionDatabaseEnabled})}</Text><Text selectable style={{color:'#596579',fontSize:10}}>ver. {RELEASE_VERSION}</Text></View>}
          {progress && !round && screen === 'growth' &&
            <GrowthPath busy={loadingRound} onStart={(unit,teacher)=>void startGrowth(unit,teacher)} onCheck={teacher=>void startGrowth('check',teacher)} onDaily={teacher=>void startGrowth('daily',teacher)} onBack={()=>{resetAnswer();setStartError('');setScreen('world');}}/>}
          {progress && !round && screen === 'island' &&
            <IslandStageMap key={grade.id} grade={grade} progress={progress} mode={playMode} access={access} onCheckpoint={startCheckpoint} onExam={startExam} onBack={()=>setScreen('world')} onHome={()=>{resetAnswer();setLearning(undefined);setScreen('home');}}
              onTitles={()=>setScreen('titles')} onStart={start} onLearn={openLesson} preview={uiPreview} learnerStartGrade={mapStart} hideTitles={guest}
              focusStageId={returnStageId} onFocusStagePosition={setMapStageOffset} onMapLayout={setMapTop}/>}
          {progress && !round && screen === 'titles' &&
            <TitleAlbum progress={guest ? emptyProgress : progress} onBack={()=>setScreen('world')}/>}
          {progress && screen === 'lesson' && !round && learning &&
            <UnitLearning key={learning.lesson.id} lesson={learning.lesson} progress={learning.progress}
              practice={testing && !lessonLook} busy={saving} error={lessonError} onChange={updateLesson} onBack={lessonLook ? () => {} : goToIsland}
              onChallenge={canChallenge ? () => { if (!lessonLook) void start(lessonStage); } : undefined}/>}
          {round && question && (round.growth || isolated || canAccessStage(access, round.stage)) && (
            <View style={[styles.playPanel,compactQuestion&&styles.compactPlayPanel,phoneFit&&styles.phonePlayPanel]}>
              <View style={styles.topRow}>
                <Pressable accessibilityRole="button" disabled={saving} onPress={goToIsland} style={[styles.back,compactQuestion&&styles.compactBack,phoneFit&&styles.phoneBack,lowScreen&&question?.type==='number'&&styles.lowBack]}>
                  <Text style={styles.backText}>{preparation?.departure?'‹ たびだちを やめる':preparation?'‹ クエストを やめる':review && !review.asPlayed ? '‹ 審査に戻る' : round.growth ? ruby(label(round.growth.kind !== 'weak' ? '‹ ｜成長《せいちょう》の ｜道《みち》へ' : '‹ ｜苦手《にがて》｜克服《こくふく》へ')) : label('‹ '+grade.island+'のマップへ')}</Text>
                </Pressable>
                <PlayerNameTag/>
                {/* Every question a player sees can be reported. A round the server recorded knows which
                    question it was; for the others the question as shown goes along. */}
                {questionDatabaseEnabled && !review && !preparation?.departure && question && !round.complete && <ReportQuestion key={round.stage.id+':'+round.index+':'+question.id} grade={round.stage.gradeId}
                  send={(reason,note)=>reportOnServer(round.attempt ? {attempt:round.attempt,seq:round.index}
                    : {shown:shownQuestion(round.stage.id,question,{diagram,figure:question.figure,clock:question.clock})},reason,note,accountProgress)}/>}
              </View>
              {round.complete ? (
                <View style={styles.finish}>
                  <View style={styles.finishHero}>
                    {!testing && cleared && <SparkleBurst big/>}
                    {!testing && <Text style={styles.finishEmoji}>{perfect?'🌟':cleared?'✨':'🌱'}</Text>}
                    <Text style={styles.finishStage}>{ruby(label(round.growth ? (round.growth.kind === 'weak' ? '苦手克服　'+round.growth.unitName : round.growth.unitName) : uiPreview && gradeOnePreviewStageInfo(round.stage)?.title || stageDisplayTitle(round.stage)))}</Text>
                    <Text accessibilityRole="header" style={styles.finishTitle}>
                      {round.checkpoint&&(learnerStart||round.exam)?(checkpointCleared?(round.exam?testName+' クリア！':'かくにんテスト クリア！'):'もういちど ちょうせんしよう！'):(testing && !learnerStart) || specialRound ? 'けっか' : perfect?'パーフェクト！':cleared?'ステージ クリア！':'おつかれさま！'}
                    </Text>
                    <Text style={styles.finishCount}>{round.problems.length}もんのうち {round.correct}もん せいかい</Text>
                  </View>
                  <CompanionMoment teacher={round.growth?.teacher} mood={!testing && cleared?'clear':'encourage'} variation={round.dialogueOffset + round.index}/>
                  {testing ? <Text style={styles.hintNote}>{learnerStart?(accountProgress?'ぼうけんの きろくを ほぞんしたよ。':'この ぼうけんの あいだだけ きろくが のこるよ。'):kana?'テストの けっかは のこりません。':'テストの結果は 記録されません。'}</Text> : !specialRound && <WorldChest opened={cleared} perfect={perfect} stage={round.stage}/>}
                  {!testing && !specialRound && cleared && round.usedHint && (
                    <Text style={styles.hintNote}>{round.correct<round.problems.length?'まちがいと ヒントが あったので':'ヒントを つかったので'}、パーフェクトは つぎの チャレンジで めざそう！</Text>
                  )}
                  {!testing && !guest && cleared && <Text style={styles.rewardMessage}>しょうごう ずかん：{newlyEarnedTitles}こ はっけんずみ</Text>}
                  {checkpointDue&&roundCheckpoint&&<GameButton label="かくにんテストへ" onPress={()=>startCheckpoint(roundCheckpoint)} gold/>}
                  {examDue&&!checkpointDue&&roundIsland&&<GameButton label={examDue==='midterm'?'ちゅうかんテストへ':'がくねんまつテストへ'} onPress={()=>startExam(examDue,roundIsland)} gold/>}
                  {round.exam&&!checkpointCleared&&roundIsland&&<><Text style={styles.hintNote}>{Math.ceil(round.problems.length*0.8)}もん せいかいすると クリアだよ。</Text><GameButton label="もういちど ちょうせん" onPress={()=>startExam(round.exam!.kind,roundIsland)} gold/></>}
                  {round.exam?.review&&<TestReviewList questions={round.problems as BankQuestion[]} review={round.exam.review}/>}
                  {round.checkpoint&&!round.exam&&learnerStart&&!checkpointCleared&&roundCheckpoint&&<><Text style={styles.hintNote}>{Math.ceil(round.problems.length*0.8)}もん せいかいすると つぎに すすめるよ。</Text><GameButton label="もういちど ちょうせん" onPress={()=>startCheckpoint(roundCheckpoint)} gold/></>}
                  {canContinueCheckpoint&&afterCheckpoint&&<GameButton label="つぎの ステージへ" onPress={()=>start(afterCheckpoint)} gold/>}
                  {canContinue && <GameButton label="つぎの ステージへ" onPress={()=>start(nextStage)} gold={cleared} secondary={!cleared}/>}
                  {!review && !specialRound && <GameButton label="この ステージに もういちど ちょうせん" onPress={()=>start(round.stage)} gold={!cleared && !specialRound} secondary={cleared}/>}
                  {!isolated && !specialRound && lessonForStage(round.stage.id) && <GameButton label="がくしゅうを みなおす" secondary
                    onPress={() => { const lesson = lessonForStage(round.stage.id); if (lesson) openLesson(lesson); }}/>}
                  {round.growth && <Text style={styles.hintNote}>{round.growth.kind === 'weak' ? 'もとの もんだいに せいかいすると、にがての いちらんから きえるよ。' : round.growth.kind === 'check' ? 'せいかいした もんだいは、日を おいて もう一ど たしかめるよ。' : 'きょうの がくしゅう、1かい おわったよ。'}</Text>}
                  <GameButton label={review ? '審査に戻る' : round.growth ? (round.growth.kind === 'weak' ? 'にがての いちらんへ' : '成長の道へ') : specialRound && !round.checkpoint && round.live?.mode!=='checkpoint'?(kana?'がくしゅうの がめんへ':'学習画面へ'):label(kana?'しまの マップへ':'島のマップへ')} onPress={goToIsland}/>
                </View>
              ) : updateNeeded ? (
                <View testID="format-update-needed" style={styles.questionFlow}>
                  <Text style={styles.updateText}>この もんだいは、アプリを あたらしくすると あそべるよ。</Text>
                  <GameButton label={review ? '審査に戻る' : 'もどる'} onPress={goToIsland}/>
                </View>
              ) : round.exam?.confirming ? (
                <TestSubmitPanel answers={round.exam.answers} disabled={saving} message={message}
                  onMove={to=>void keepTest(undefined,to)} onSubmit={()=>void handInTest()}/>
              ) : (
                <View style={[styles.questionFlow,phoneFit&&styles.phoneFill,wide&&Boolean(round.feedback)&&styles.feedbackColumns]}>
                  <View style={[styles.questionPanel,styles.compactQuestionPanel,phoneFit&&styles.phoneQuestionPanel,phoneFit&&inlineChoice&&!round.feedback&&styles.phoneFill,wide&&Boolean(round.feedback)&&styles.feedbackColumn]}>
                    <View style={styles.questionHeader}>
                      <Text style={styles.stageTitle}>{ruby(label(round.growth ? {weak:'｜苦手《にがて》｜克服《こくふく》',check:'｜定着《ていちゃく》｜確認《かくにん》',daily:'｜今日《きょう》の ｜学習《がくしゅう》'}[round.growth.kind] : preparation?.departure?preparation.departure.title:preparation?'じゅんびクエスト':round.exam ? testName : round.checkpoint ? 'かくにんテスト '+round.checkpoint.number : countingGuide ? preschoolGuideTitles[round.stage.id] : round.stage.gradeId==='preschool' ? preschoolStageMapInfo(round.stage).title : uiPreview && gradeOnePreviewStageInfo(round.stage)?.title || stageDisplayTitle(round.stage)))}</Text>
                      {preparation?.departure && <Text style={styles.questionIndex}>第{preparation.departure.index+1}問 / {preparation.departure.total}</Text>}
                      {!preparation && <Text style={styles.questionIndex}>{countingGuide ? round.index+1 : kana ? (round.index+1)+'もんめ' : secondGrade ? ruby('｜第《だい》'+(round.index+1)+'｜問《もん》') : '第'+(round.index+1)+'問'} / {round.problems.length}</Text>}
                      {preparation?.preview&&<Text style={styles.questionIndex}>動作確認用</Text>}
                      {questionIdLabel(question.id)&&<Text testID="question-id" selectable style={styles.questionId}>{questionIdLabel(question.id)}</Text>}
                    </View>
                    {!((lowPc||lowScreen&&question.type==='number')&&(rubyBase(question.question).length>60||lowScreen&&Boolean(diagram||question.clock||question.figure)))&&<View style={packed&&styles.phoneUnitRow}>
                    <Text style={[styles.stageCategory,packed&&styles.phoneCategory]}>{ruby(label(round.growth ? {weak:'単元：'+round.growth.unitName,check:'日を おいて たしかめる',daily:'きょうの おすすめ'}[round.growth.kind] : preparation?.departure?'こたえは さいごに まとめて わかるよ':preparation?preparation.island+'（'+preparation.gradeLabel+'）':round.exam
                      ? (round.exam.kind==='midterm'?'ステージ1〜25から でるよ':'ステージ1〜50から でるよ')
                      : round.checkpoint
                      ? (kana ? 'まえの 5ステージから でるよ' : '学習範囲：直前の冒険5ステージ')
                      : '単元・カテゴリ：'+(uiPreview && gradeOnePreviewStageInfo(round.stage)?.unit ||
                          stageCategoryName(worldIslands.find(island=>island.id===round.stage.gradeId)!,round.stage))))}</Text>
                    {packed && difficultyMark}
                    </View>}
                    {!roomForInput&&!lowPc&&!smallPhone&&!round.exam&&!preparation&&<MagicMeter results={round.results} total={round.problems.length} dense/>}
                    {!roomForInput && !lowPc && !smallPhone && <CompanionMoment teacher={round.growth?.teacher} compact onDark dense
                      mood={round.feedback === 'correct' ? 'correct' : round.feedback === 'incorrect' ? 'incorrect' : 'ready'}
                      variation={round.dialogueOffset + round.index}/>}
                    {!packed && difficultyMark}
                    {preschoolStage && bankQuestion?.preschoolTwoRules && !round.feedback && (
                      <View testID="preschool-two-rule-conditions" style={styles.preschoolRulesPanel}>
                        <Text style={styles.preschoolRuleText}>① いろは　{bankQuestion.preschoolTwoRules.color}</Text>
                        <Text style={styles.preschoolRuleText}>② かたちは　{bankQuestion.preschoolTwoRules.shape}</Text>
                      </View>
                    )}
                    {sequenceFill ? (
                      <PreschoolSequenceQuestion question={question.question}/>
                    ) : round.stage.gradeId==='preschool' && question.question.includes('\n') ? (
                      <View testID="preschool-sequence-two-line-question"
                        accessibilityLabel={question.question} style={styles.preschoolSequenceQuestion}>
                        {question.question.split('\n').map((line,index)=>(
                          <MathText key={index} value={line} style={index===0
                            ? styles.preschoolSequenceNumbers
                            : styles.preschoolSequenceInstruction}/>
                        ))}
                      </View>
                    ) : <MathText style={[styles.questionText,phoneFit&&styles.phoneQuestionText,tinyScreen&&styles.tinyQuestionText,centerQuestion&&styles.centeredText,lowPc&&styles.lowPcQuestionText,phoneFit&&questionLines(question.question).length<2&&rubyBase(question.question).length>26&&styles.phoneQuestionTextLong,
                      lowScreen&&Boolean(diagram)&&rubyBase(question.question).length>20&&styles.lowQuestionTextPicture,
                      lowScreen&&rubyBase(question.question).length>48&&styles.lowQuestionTextLong]} value={question.question} headline/>}
                    {numeralGuide && bankQuestion?.preschoolNumeral!==undefined && !round.feedback && (
                      <View testID="preschool-numeral-target" style={styles.preschoolNumeralTarget}>
                        <Text style={styles.preschoolNumeralTargetText}>{bankQuestion.preschoolNumeral}</Text>
                      </View>
                    )}
                    {preschoolStage && !round.feedback &&
                      <QuestionReadAloud text={[
                        ...(bankQuestion?.preschoolTwoRules
                          ? ['いろは '+bankQuestion.preschoolTwoRules.color,
                             'かたちは '+bankQuestion.preschoolTwoRules.shape] : []),
                        question.question,question.prompt,
                        round.hintLevel ? hints[round.hintLevel-1] : ''
                      ].filter(Boolean).join('。')}/>}
                    {(question.figure || question.clock || diagram) && <FitBox key={question.id} when={shownMode} smallest={lowPc ? 0.35 : roomForInput ? 0.3 : lowScreen || !phoneFit ? 0.45 : 0.55} wholeWindow={Boolean(review && !review.asPlayed)} active={(phoneFit || viewport>=600) && !round.feedback && !round.hintLevel}>
                      {question.figure && <StudyFigureView figure={question.figure}/>}
                      {question.clock && !round.feedback && <ClockFace time={question.clock.start} read={question.clock.read} size={diagram ? 124 : undefined}/>}
                      {diagram && !(round.feedback && (countingGuide || diagram.kind==='preschoolSplit')) && (
                        <QuestionDiagram diagram={diagram} phase={round.hintLevel && !round.feedback ? 'hint' : round.feedback && !hideAnswer ? 'solution' : 'question'} key={question.id} story={question.question} compact={Boolean(question.clock)} />
                      )}
                    </FitBox>}
                    {/* On phones, a line that only says "answer" is dropped: the choices or the input say it. */}
                    {!(packed && !round.feedback && /こたえ|｜答《こた》え/u.test(question.prompt)) && <MathText style={[styles.prompt,centerQuestion&&styles.centeredText]} value={question.prompt}/>}
                    {traceActivity && bankQuestion?.preschoolTrace && <PreschoolTracePad key={question.id}
                      digit={bankQuestion.preschoolTrace} disabled={saving} autoGrade={autoTraceEnabled}
                      onChange={value=>{
                        setAnswer(value);
                        setMessage('');
                        // Pass the recognized result directly: React may not
                        // have committed setAnswer yet. The ref also prevents
                        // StrictMode replays / repeated recognition from grading twice.
                        if(value==='できた' && autoTraceEnabled &&
                          !round?.feedback && autoTraceSubmitted.current!==question.id){
                          autoTraceSubmitted.current=question.id;
                          void submit('できた');
                        }
                      }}/>}
                    {countingGuide && !round.feedback && (
                      <View style={styles.preschoolAnswerSection}>
                        <Text style={styles.preschoolInstruction}>すうじを さわってね</Text>
                        <View style={styles.preschoolNumberRow}>
                          {question.choices?.map(option => (
                            <Pressable key={option} testID={'preschool-answer-'+option}
                              accessibilityRole="button"
                              accessibilityLabel={option+'こ と こたえる'}
                              accessibilityHint="さわると こたえあわせを するよ"
                              accessibilityState={{disabled:saving}}
                              disabled={saving} onPress={()=>void submit(option)}
                              style={({pressed})=>[styles.preschoolNumberButton,pressed&&styles.dim]}>
                              <Text style={styles.preschoolNumberText}>{option}</Text>
                            </Pressable>
                          ))}
                        </View>
                        {hints.slice(0,round.hintLevel).map((hint,i)=>(
                          <View key={i} style={styles.preschoolHintBox}>
                            <MathText style={styles.preschoolHintText} value={hint}/>
                          </View>
                        ))}
                        {(round.live ? !round.noMoreHints : round.hintLevel<hints.length) && (
                          <Pressable accessibilityRole="button" disabled={saving}
                            onPress={showHint} style={styles.preschoolHintButton}>
                            <Text style={styles.preschoolHintButtonText}>💡 ヒントを みる</Text>
                          </Pressable>
                        )}
                        {!!message && <Text accessibilityLiveRegion="polite" style={styles.preschoolError}>{message}</Text>}
                      </View>
                    )}
                    {pictureMatching && bankQuestion?.preschoolNumberMatch && !round.feedback && (
                      <View testID="preschool-connect-picture-number-panel"
                        style={styles.preschoolNumeralAnswerSection}>
                        <PreschoolPictureNumberMatch key={question.id} match={bankQuestion.preschoolNumberMatch}
                          disabled={saving} onChange={value=>{setAnswer(value);setMessage('');}}
                          onSubmit={value=>void submit(value)}/>
                        {hints.slice(0,round.hintLevel).map((hint,i)=>(
                          <View key={i} style={styles.preschoolHintBox}>
                            <MathText style={styles.preschoolHintText} value={hint}/>
                          </View>
                        ))}
                        {round.hintLevel<hints.length && (
                          <Pressable accessibilityRole="button" disabled={saving}
                            onPress={showHint} style={styles.preschoolHintButton}>
                            <Text style={styles.preschoolHintButtonText}>💡 ヒントを みる</Text>
                          </Pressable>
                        )}
                        {!!message && <Text accessibilityLiveRegion="polite"
                          style={styles.preschoolError}>{message}</Text>}
                      </View>
                    )}
                    {numeralGuide && !pictureMatching && !round.feedback && (
                      <View testID="preschool-numeral-choice-panel" style={styles.preschoolNumeralAnswerSection}>
                        <Text style={styles.preschoolInstruction}>こたえを ひとつ さわってね</Text>
                        <View style={styles.preschoolNumeralChoices}>
                          {question.choices?.map(option=>(
                            <Pressable key={option} testID={'preschool-numeral-choice-'+option}
                              accessibilityRole="button" accessibilityLabel={option+' を えらぶ'}
                              accessibilityHint="さわると こたえあわせを するよ"
                              accessibilityState={{disabled:saving}}
                              disabled={saving} onPress={()=>void submit(option)}
                              style={({pressed})=>[styles.preschoolNumeralOption,(saving||pressed)&&styles.dim]}>
                              <Text numberOfLines={2} adjustsFontSizeToFit
                                style={[styles.preschoolNumeralOptionText,rubyBase(option).length>8&&styles.preschoolNumeralOptionTextLong]}>
                                {option}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                        {hints.slice(0,round.hintLevel).map((hint,i)=>(
                          <View key={i} style={styles.preschoolHintBox}>
                            <MathText style={styles.preschoolHintText} value={hint}/>
                          </View>
                        ))}
                        {round.hintLevel<hints.length && (
                          <Pressable accessibilityRole="button" disabled={saving}
                            onPress={showHint} style={styles.preschoolHintButton}>
                            <Text style={styles.preschoolHintButtonText}>💡 ヒントを みる</Text>
                          </Pressable>
                        )}
                        {!!message && <Text accessibilityLiveRegion="polite" style={styles.preschoolError}>{message}</Text>}
                      </View>
                    )}
                    {sequenceFill && bankQuestion?.preschoolSequenceFill && !round.feedback && (
                      <View testID="preschool-sequence-interactive-answer" style={styles.preschoolAnswerSection}>
                        <PreschoolSequenceFillPanel key={question.id}
                          sequence={bankQuestion.preschoolSequenceFill} disabled={saving}
                          onSubmit={value=>void submit(value)}/>
                        {hints.slice(0,round.hintLevel).map((hint,i)=>(
                          <View key={i} style={styles.preschoolHintBox}>
                            <MathText style={styles.preschoolHintText} value={hint}/>
                          </View>
                        ))}
                        {round.hintLevel<hints.length && (
                          <Pressable accessibilityRole="button" disabled={saving}
                            onPress={showHint} style={styles.preschoolHintButton}>
                            <Text style={styles.preschoolHintButtonText}>💡 ヒントを みる</Text>
                          </Pressable>
                        )}
                        {!!message && <Text accessibilityLiveRegion="polite"
                          style={styles.preschoolError}>{message}</Text>}
                      </View>
                    )}
                    {inlineChoice && !round.feedback && (
                      <View testID="kazu-inline-choice-panel" style={[styles.preschoolAnswerSection,phoneFit&&styles.phoneAnswerSection]}>
                        {!tinyScreen && <Text style={[styles.preschoolInstruction,lowScreen&&styles.lowInstruction]}>
                          {question.choices?.every(option=>/^\d+$/u.test(option)) ? 'すうじを さわってね' : 'こたえを さわってね'}
                        </Text>}
                        <View style={[styles.preschoolNumberRow,styles.inlineChoiceRow,phoneFit&&styles.phoneChoiceRow]}>
                          {displayedChoices?.map(option=>(
                            <Pressable key={option} testID={'kazu-inline-choice-'+option}
                              accessibilityRole="button" accessibilityLabel={option+' と こたえる'}
                              accessibilityHint="さわると こたえあわせを するよ"
                              accessibilityState={{disabled:saving}}
                              disabled={saving} onPress={()=>void submit(option)}
                              style={({pressed})=>[styles.preschoolNumberButton,styles.inlineChoiceButton,wholeWords,
                                question.choices && question.choices.length>3 && styles.inlineChoiceWrap,
                                // Long choices get a row each, so words are not cut in the middle on phones.
                                question.choices && !shortRow && question.choices.some(choice=>rubyBase(choice).length>(question.choices!.length===3?3:7)) && styles.inlineChoiceRowEach,
                                pairRows&&styles.inlineChoicePair,
                                lowPc&&styles.lowPcChoiceButton,
                                phoneFit&&styles.phoneChoiceButton,
                                phoneFit&&viewportHeight>=650&&styles.phoneChoiceTall,
                                phoneFit&&!shortRow&&question.choices?.some(choice=>rubyBase(choice).length>(question.choices!.length===3?3:7))&&styles.phoneChoiceButtonLong,
                                lowScreen&&styles.lowChoiceButton,
                                lowScreen&&!shortRow&&longestChoice>4&&styles.lowLongChoiceButton,
                                solidChoices&&styles.solidChoiceButton,
                                solidChoices&&question.choices&&question.choices.length>3&&styles.solidChoiceHalf,
                                // A fraction is two lines high and needs air above and below.
                                question.choices?.some(choice=>/^\d+\/\d+$/u.test(rubyBase(choice)))&&styles.fractionChoiceButton,
                                (saving||pressed)&&styles.dim]}>
                              {spatialPictureChoices ? (
                                <View style={[styles.verticalPictureChoice,lowScreen&&styles.lowPictureChoice]}>
                                  <Text style={[styles.verticalPictureChoiceEmoji,lowScreen&&styles.lowPictureChoiceEmoji]}>
                                    {preschoolSpatialChoiceEmoji(diagram,option)}
                                  </Text>
                                  <Text style={styles.verticalPictureChoiceName}>{option}</Text>
                                </View>
                              ) : solidChoices ? (
                                <View style={styles.verticalPictureChoice}>
                                  <SolidChoice name={option}/>
                                  <Text style={styles.solidChoiceName}>{option}</Text>
                                </View>
                              ) : (
                                <MathText value={option} style={[styles.preschoolNumberText,
                                  lowScreen&&styles.lowChoiceText,
                                  longestChoice>2&&styles.inlineChoiceMedium,
                                  longestChoice>5&&styles.inlineChoiceLong,
                                  longestChoice>9&&styles.inlineChoiceVeryLong,
                                  // Expressions have a row each; they can be read at a larger size than words.
                                  // Every choice that is an expression is set large (owner, e2.t14:008).
                                  formulaChoices&&(longestChoice<=9?styles.formulaChoiceShort
                                    :longestChoice<=14?styles.inlineChoiceFormula:styles.formulaChoiceLong),
                                  // Two equations are two lines each; on a low screen the lines stand closer.
                                  lowScreen&&formulaChoices&&option.includes('、')&&styles.lowTwoEquations,
                                  directionalChoices&&styles.inlineDirectionalChoiceText,
                                  directionalChoices&&viewport<400&&styles.inlineDirectionalChoiceTextNarrow,
                                  shortRow&&styles.shortRowText,
                                  shortRow&&question.choices?.some(choice=>rubyBase(choice).split(/[ 　、（）]/u).some(word=>word.length>6))&&styles.shortRowLongWordText,
                                  // Long answers under a picture are set smaller on a low phone, so the picture stays readable.
                                  lowScreen&&Boolean(diagram)&&!formulaChoices&&longestChoice>7&&styles.lowChoiceTextPicture]}/>
                              )}
                            </Pressable>
                          ))}
                        </View>
                        {hints.slice(0,round.hintLevel).map((hint,i)=>(
                          <View key={i} style={styles.preschoolHintBox}>
                            <MathText style={styles.preschoolHintText} value={hint}
                              prefix={preschoolStage?'':'ヒント '+(i+1)+'　'}/>
                          </View>
                        ))}
                        {(round.live ? !round.noMoreHints : round.hintLevel<hints.length) && (
                          <Pressable accessibilityRole="button" disabled={saving}
                            onPress={showHint} style={[styles.preschoolHintButton,phoneFit&&styles.phoneHintButton]}>
                            <Text style={styles.preschoolHintButtonText}>{preschoolStage ? '💡 ヒントを みる'
                              : ['ヒント1を みる','もうすこし ヒントを みる','さいごの ヒントを みる'][round.hintLevel] ?? '💡 ヒントを みる'}</Text>
                          </Pressable>
                        )}
                        {!!message && <Text accessibilityLiveRegion="polite" style={styles.preschoolError}>{message}</Text>}
                      </View>
                    )}
                  </View>
                  {/* Right under the question, where a choice question shows it too: not beside the answer box. */}
                  {!round.feedback && !countingGuide && !numeralGuide && !inlineChoice && !sequenceFill && hints.length>0 && (!packed || round.hintLevel>0) &&
                    <View testID="question-hints" style={styles.hintArea}>
                      {hints.slice(0, round.hintLevel).map((hint, i) => (
                        <View key={i} style={styles.hintBox}>
                          <MathText style={styles.hintText} prefix={hints.length > 1 ? 'ヒント ' + (i + 1) + '　' : '💡 '} value={hint}/>
                        </View>
                      ))}
                      {!packed && (round.live ? !round.noMoreHints : round.hintLevel<hints.length) && (
                        <Pressable accessibilityRole="button"
                          disabled={saving} onPress={showHint} style={styles.hintButton}>
                          <Text style={styles.hintButtonText}>{hints.length > 1
                            ? ['ヒント1を みる', 'もうすこし ヒントを みる', 'さいごの ヒントを みる'][round.hintLevel]
                            : '💡 ヒントを みる'}</Text>
                        </Pressable>
                      )}
                    </View>}
                  {((!countingGuide && !numeralGuide && !inlineChoice && !sequenceFill) || round.feedback) && <View testID={choiceFeedback?'choice-feedback-centered':undefined}
                    style={[styles.workArea,packed&&!round.feedback&&styles.phoneWorkArea,wide&&!countingGuide&&!numeralGuide&&question.type!=='choice'&&styles.workWide,
                      choiceFeedback&&styles.choiceFeedbackWork,round.feedback&&styles.feedbackWork,wide&&Boolean(round.feedback)&&styles.feedbackColumn,
                      bankQuestion?.diagram?.kind==='matchstick'&&styles.feedbackColumn]}>
                    <View style={[styles.answerArea,
                      wide&&!countingGuide&&!numeralGuide&&question.type!=='choice'&&styles.answerWide,
                      choiceFeedback&&styles.choiceFeedbackArea,round.feedback&&styles.feedbackAnswerFull,styles.compactAnswerArea,packed&&!round.feedback&&styles.phoneAnswerArea,
                      bankQuestion?.diagram?.kind==='matchstick'&&styles.feedbackAnswerFull,
                      Boolean(round.feedback)&&styles.feedbackAnswerFlush,wide&&Boolean(round.feedback)&&styles.feedbackGrow]}>
                      {round.feedback ? (
                        <>
                          <View accessibilityLiveRegion="polite" style={[styles.feedbackBox,
                            choiceFeedback&&styles.choiceFeedbackBox,
                            round.feedback==='incorrect'&&styles.wrongBox,styles.compactFeedbackBox,
                            wide&&styles.feedbackGrow]}>
                            {round.feedback==='correct' && <SparkleBurst/>}
                            <View style={styles.feedbackTop}>
                              <Text style={[styles.feedbackMark,round.feedback==='incorrect'&&styles.wrongMark,styles.compactFeedbackMark]}>{round.feedback==='correct'?'〇':'✕'}</Text>
                              <View style={styles.feedbackHeading}>
                                <Text style={[styles.feedbackTitle,round.feedback==='incorrect'&&styles.wrongTitle]}>
                                  {round.feedback==='correct'?'せいかい！':'ちがうよ'}
                                </Text>
                                {round.feedback==='correct'&&<CorrectSpark/>}
                              </View>
                            </View>
                            {pictureMatching ? (
                              <Text style={styles.yourAnswer}>きみが つないだ すうじ：{answer.split('-').join('・')}</Text>
                            ) : judgedByLines(bankQuestion?.diagram) ? null : (
                              <MathText style={styles.yourAnswer} prefix="きみの こたえ：" value={answer==='?' ? 'すうじの かたちに なって いないよ' : answer} format={question.type === 'choice'}/>
                            )}
                            {hideAnswer && <Text style={styles.answerHint}>こたえは まだ ないしょ。もういちど ちょうせんしてね。</Text>}
                            {!hideAnswer && <>
                            {round.feedback==='incorrect' && (pictureMatching ? (
                              <Text style={styles.answerHint}>ただしい つなぎかた：{question.answer.split('-').join('・')}</Text>
                            ) : judgedByLines(bankQuestion?.diagram) ? (
                              <Text style={styles.answerHint}>どの れつも おなじ かずに なる ならべかたが せいかいだよ。</Text>
                            ) : (
                              <MathText style={styles.answerHint} prefix="ただしい こたえ：" value={question.answer}/>
                            ))}
                            {question.clock && <View style={{flexDirection:'row', flexWrap:'wrap', justifyContent:'center', gap:8}}>
                              <ClockFace time={question.clock.start} caption={question.clock.read ? 'よみとった じこく' : 'もとの とけい'}/>
                              {!question.clock.read && <ClockFace time={question.clock.end} caption="はりを うごかした あと"/>}
                            </View>}
                            <Text style={styles.answerHeading}>{countingGuide ? 'こたえの わけ' : kana ? 'きほんの かいせつ' : secondGrade ? ruby('｜基本《きほん》の かいせつ') : '基本の かいせつ'}</Text>
                            {(countingGuide || diagram?.kind==='preschoolSplit') && diagram &&
                              <QuestionDiagram diagram={diagram} phase="solution" story={question.question}/>}
                            <MathText style={styles.explanation} value={question.explanation}/>
                            {preschoolStage && <QuestionReadAloud text={question.explanation}/>}
                            {bankQuestion?.solutionFigure && !(showWorkedSolution && canReadWorkedSolution) && <QuestionDiagram story={question.question} diagram={bankQuestion.solutionFigure} phase="solution"/>}
                            {!guest && (bankQuestion || question.steps) && <>
                              <GameButton secondary label={canReadWorkedSolution
                                ? showWorkedSolution ? 'くわしい かいせつを とじる' : 'くわしい かいせつを みる'
                                : 'くわしい かいせつ（プレミアム）'}
                                onPress={() => {
                                  if (canReadWorkedSolution) setShowWorkedSolution(value => !value);
                                  else { setShowPlanInfo(true); scroll.current?.scrollTo({ y: 0 }); }
                                }} />
                              {showWorkedSolution && canReadWorkedSolution && (bankQuestion
                                ? <WorkedSolution kana={kana} question={bankQuestion} wrongAnswer={round.feedback === 'incorrect' ? answer : undefined}/>
                                : question.steps ? <WrittenSolution kana={kana} steps={question.steps}/> : null)}
                            </>}
                            </>}
                          </View>
                          {round.feedback==='correct'&&<ComboBadge results={round.results}/>}
                        </>
                      ) : (
                        <>
                          {!packed && <Text style={styles.answerHeading}>こたえ</Text>}
                          {traceActivity ? (
                            <Text style={styles.preschoolTraceNotice}>{autoTraceEnabled
                              ? 'すうじを かけたら、じどうで せいかいに なるよ。'
                              : 'おてほんを なぞったら、「こたえあわせ」を おしてね。'}</Text>
                          ) : question.type==='choice' ? (
                            <View style={styles.options}>
                              {question.choices?.map(option => (
                                <Pressable key={option} accessibilityRole="button" accessibilityLabel={rubyReading(option)}
                                  accessibilityState={{selected:answer===option,disabled:saving}}
                                  disabled={saving} onPress={()=>{
                                    if(autoGradePreschoolChoice){
                                      // Read the tapped option, not potentially stale React state.
                                      void submit(option);
                                    } else {
                                      setAnswer(option);
                                      setMessage('');
                                    }
                                  }}
                                  style={[styles.option,answer===option&&styles.optionSelected]}>
                                  <MathText style={[styles.optionText,answer===option&&styles.optionTextSelected]} value={option}/>
                                </Pressable>
                              ))}
                            </View>
                          ) : bankQuestion?.diagram?.kind==='matchstick' ? (
                            <MatchstickBoard key={question.id} equation={bankQuestion.diagram.equation} moves={bankQuestion.diagram.moves}
                              disabled={saving} onChange={value=>{setAnswer(value);setMessage('');}}/>
                          ) : bankQuestion?.diagram?.kind==='devFigure' && judgedByLines(bankQuestion.diagram) ? (
                            <FillableFigure key={question.id} diagram={bankQuestion.diagram} width={Math.min(viewport-48,360)}
                              disabled={saving} onChange={value=>{setAnswer(value);setMessage('');}}/>
                          ) : (
                            <>
                              <View style={styles.modes}>
                                {([
                                  ['panel','すうじパネル'] as const,
                                  ['keyboard','キーボード'] as const,
                                  ...(handwritingAllowed ? [['handwriting','てがき'] as const] : []),
                                ]).map(([id,label])=>(
                                  <Pressable key={id} accessibilityRole="button"
                                    disabled={saving||drawing} accessibilityState={{selected:shownMode===id}}
                                    onPress={()=>{if (shownMode !== id) { setMode(id);setMessage('');blockHandwriting(false); }}}
                                    style={[styles.mode,shownMode===id&&styles.modeActive,packed&&styles.phoneMode,lowScreen&&question.type==='number'&&styles.lowMode]}>
                                    <Text style={[styles.modeLabel,shownMode===id&&styles.modeLabelActive]}>{label}</Text>
                                  </Pressable>
                                ))}
                              </View>
                              {shownMode==='keyboard' ? (
                                <TextInput ref={keyboard} key={question.id} style={[styles.input,phoneFit&&styles.phoneInput]}
                                  accessible accessibilityLabel="こたえ" inputMode="decimal"
                                  placeholder="すうじを いれてね" placeholderTextColor="#697188" value={answer}
                                  onChangeText={value=>{setAnswer(value);setMessage('');}}
                                  editable={!saving} onSubmitEditing={()=>void submit()}/>
                              ) : shownMode==='panel' ? (
                                <>
                                  <View style={[styles.readout,packed&&styles.phoneReadout,lowScreen&&styles.lowReadout]}><Text style={styles.readoutText}>{answer||'すうじ'}</Text></View>
                                  <NumberPad kana={kana} secondGrade={secondGrade} compact={packed} low={lowScreen} disabled={saving} onChange={key=>{
                                    setAnswer(value=>applyNumberPadKey(value,key));setMessage('');
                                  }}/>
                                  {!youngest && !secondGrade && <View style={styles.specialRow}>
                                    <Pressable accessibilityRole="button" onPress={()=>setAnswer(value=>value.startsWith('-')?value.slice(1):'-'+value)} style={styles.specialKey}><Text style={styles.specialLabel}>±</Text></Pressable>
                                    <Pressable accessibilityRole="button" onPress={()=>setAnswer(value=>value.includes('.')?value:value+'.')} style={styles.specialKey}><Text style={styles.specialLabel}>.</Text></Pressable>
                                  </View>}
                                </>
                              ) : (
                                <HandwritingAnswer key={question.id} compact={packed} value={answer} disabled={saving}
                                  onBlockedChange={blockHandwriting} onDrawingChange={setDrawing}
                                  onChange={value=>{setAnswer(value);setMessage('');}}/>
                              )}
                            </>
                          )}
                          {!!message&&<Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>}
                        </>
                      )}
                    </View>
                    {/* Beside the result card a memo would leave the two cards with different heights. */}
                    {!(wide&&round.feedback) && bankQuestion?.diagram?.kind!=='matchstick' && !judgedByLines(bankQuestion?.diagram) && !countingGuide && !numeralGuide && !bankQuestion?.preschoolTrace && question.type!=='choice' &&
                      <CalculationMemo kana={kana} secondGrade={secondGrade} key={question.id} onDrawingChange={setDrawing} collapsedByDefault={!wide||Boolean(round.feedback)}/>}
                  </View>}
                  {round.exam && <TestNav index={round.index} answers={round.exam.answers} disabled={saving} message={message}
                    onMove={to=>void keepTest(undefined,to)} onSkip={()=>void keepTest(null,round.index+1)}/>}
                </View>
              )}
              {preparation&&!preparation.departure&&<GameButton label="このもんだいを パスする" secondary disabled={saving||drawing} onPress={()=>preparation.onAnswer(null)}/>}
              {preparation?.departure?.onPrevious&&<GameButton label="ひとつ まえの もんだいに もどる" secondary disabled={saving||drawing} onPress={preparation.departure.onPrevious}/>}
            </View>
          )}
        </View>
      </ScrollView>
      {round && question && !updateNeeded && !round.complete && (isolated || canAccessStage(access,round.stage)) &&
        (round.feedback || (!countingGuide && !numeralGuide && !inlineChoice && !sequenceFill && !autoTraceEnabled && !autoGradePreschoolChoice)) && (
        <View testID="question-action-dock" style={[styles.actionDock,scrollGutter,phoneFit&&styles.phoneDock]}>
          <View style={styles.actionDockInner}>
            {round.feedback ? <>
              <Text style={[styles.dockStatus,round.feedback==='incorrect'&&styles.dockWrong]}>
                {round.feedback==='correct'?'〇 せいかい！':'✕ ちがうよ'}
              </Text>
              <View style={styles.dockButton}>
                {review?.onDone?<GameButton gold label="つぎの もんだいへ" onPress={review.onDone}/>:<GameButton gold label={round.index+1===round.problems.length?'けっかを みる':'つぎの もんだいへ'} onPress={advance}/>}
              </View>
            </> : <>
              {packed && hints.length>0 && (round.live ? !round.noMoreHints : round.hintLevel<hints.length) &&
                <Pressable accessibilityRole="button" disabled={saving} onPress={showHint} style={styles.dockHint}>
                  <Text style={styles.hintButtonText}>{round.hintLevel ? '💡 つぎの ヒント' : '💡 ヒント'}</Text>
                </Pressable>}
              <View style={styles.dockButton}>
              {!autoTraceEnabled && !autoGradePreschoolChoice && <GameButton gold label={saving?(preparation?'かくにんしているよ…':'きろくしているよ…'):preparation?.departure?'これで こたえる':'こたえあわせ'} onPress={()=>void submit()}
                disabled={saving||(traceActivity&&answer!=='できた')||Boolean(judgedByLines(bankQuestion?.diagram))&&!answer||(shownMode==='handwriting'&&(blocked||drawing))}/>}
              </View>
            </>}
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

// A desktop scroll bar narrows the question above the button. Reserving the same
// space in both keeps their edges aligned; touch screens reserve nothing.
const scrollGutter = {overflow:'hidden',scrollbarGutter:'stable'} as object;
const scrollGutterViewport = {scrollbarGutter:'stable'} as object;

function GameButton({label,onPress,disabled=false,secondary=false,gold=false}: {
  label:string;onPress:()=>void;disabled?:boolean;secondary?:boolean;gold?:boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{disabled}} onPress={onPress}
    style={({pressed})=>[styles.button,gold&&styles.goldButton,secondary&&styles.secondaryButton,(disabled||pressed)&&styles.dim]}>
    <Text style={[styles.buttonText,(gold||secondary)&&styles.buttonTextDark]}>{label}</Text>
  </Pressable>;
}
// The preparation frame is a presentation-only adapter of the actual game.
// No Auth session, answers, tokens or progress are passed into it.
function preparationFrameLaunch(){
  try{
    if(typeof window==='undefined'||window.parent===window||window.location.origin!=='https://game.kazu-no-tobira.com'||window.location.pathname!=='/'||process.env.EXPO_PUBLIC_KAZU_LEARNER_AUTH!=='1')return;
    const p=window.parent.location;
    const accountParent=p.origin===window.location.origin&&/^\/account\/(?:[0-9a-f]{40}\/)?(?:index\.html)?$/.test(p.pathname);
    return preparationLaunch(window.location.search,process.env.EXPO_PUBLIC_KAZU_UI_PREVIEW_SHA,accountParent);
  }catch{return undefined;}
}
function PreparationGame({launch}:{launch:string}){
  const [presentation,setPresentation]=useState<(PreparationPresentation&{round:Round})>();
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const currentTurn=useRef(0),waiting=useRef(false);
  useEffect(()=>{
    const receive=(event:MessageEvent)=>{
      const data=event.data;
      if(event.origin!==window.location.origin||event.source!==window.parent||data?.channel!==preparationGameChannel||data.launch!==launch)return;
      if(data.action==='question'){
        const next=readPreparationPresentation(data);
        if(!next){window.parent.postMessage({channel:preparationGameChannel,launch,action:'render-error'},window.location.origin);return;}
        if(next.turn<=currentTurn.current)return;
        currentTurn.current=next.turn;waiting.current=false;setPending(false);setError('');
        if(typeof next.previousCorrect==='boolean')playSound(next.previousCorrect?'correct':'incorrect');
        setPresentation({...next,round:{stage:next.stage,problems:[next.question],index:0,correct:0,results:[],dialogueOffset:next.turn,usedHint:false,hintLevel:0}});
        window.parent.postMessage({channel:preparationGameChannel,launch,action:'presented',turn:next.turn},window.location.origin);
      }else if(data.action==='error'&&data.turn===currentTurn.current&&typeof data.message==='string'){
        waiting.current=false;setPending(false);setError(data.message);
      }
    };
    window.addEventListener('message',receive);
    window.parent.postMessage({channel:preparationGameChannel,launch,action:'ready'},window.location.origin);
    return ()=>window.removeEventListener('message',receive);
  },[launch]);
  function send(action:'answer'|'stop',answer?:string|null){
    if(!presentation||waiting.current)return;
    waiting.current=true;setPending(true);setError('');
    window.parent.postMessage({channel:preparationGameChannel,launch,turn:currentTurn.current,action,...(action==='answer'?{answer}:{})},window.location.origin);
  }
  return presentation?<AdventureWorld preparation={{...presentation,pending,error,onAnswer:answer=>send('answer',answer),onStop:()=>send('stop')}}/>:
    <SafeAreaView style={styles.safe}><Text style={styles.loading}>もんだいを よみこんでいるよ…</Text></SafeAreaView>;
}
export default function FullAdventure() {
  const [launch]=useState(preparationFrameLaunch);
  return <SafeAreaProvider><ScreenSizeFrame><PlayerNameProvider>{launch?<PreparationGame launch={launch}/>:<AdventureWorld/>}</PlayerNameProvider></ScreenSizeFrame></SafeAreaProvider>;
}

export function AdminPlay({ onExit }: { onExit: () => void }) {
  return <SafeAreaProvider><AdventureWorld onAdminExit={onExit}/></SafeAreaProvider>;
}

export function LessonLookPreview(props: LessonLook) {
  return <SafeAreaProvider><AdventureWorld lessonLook={props}/></SafeAreaProvider>;
}

export function ReviewQuestionPreview(props: ReviewPreview) {
  return <SafeAreaProvider><AdventureWorld review={props}/></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f0edf6' },
  scrollViewport: {flex:1,minHeight:0},
  questionScroll: {padding:6,paddingBottom:8},
  compactPlayPanel: {padding:8,gap:6,borderRadius:14},
  compactBack: {minHeight:40,paddingVertical:2},
  questionFlow: {gap:8},
  feedbackColumns: {flexDirection:'row',alignItems:'stretch'},
  feedbackColumn: {flex:1,minWidth:0},
  compactQuestionPanel: {padding:10,gap:5,borderRadius:13},
  feedbackWork: {flexDirection:'column',alignItems:'stretch',gap:6},
  feedbackAnswerFull: {width:'100%',alignSelf:'stretch'},
  compactAnswerArea: {padding:8,gap:6},
  compactFeedbackBox: {padding:10,gap:6,borderRadius:13},
  // After grading, the result card must line up with the question card on every side.
  feedbackAnswerFlush: {padding:0,backgroundColor:'transparent'},
  feedbackGrow: {flexGrow:1},
  phonePlayPanel: {padding:0,gap:0,borderRadius:0,flexGrow:1},
  phoneScroll: {padding:0,paddingBottom:0,flexGrow:1},
  phoneShell: {gap:0,flexGrow:1},
  phoneFill: {flexGrow:1},
  phoneDock: {paddingHorizontal:6,paddingVertical:4},
  phoneBack: {minHeight:44,paddingVertical:0,paddingHorizontal:8},
  phoneQuestionPanel: {padding:8,gap:4,borderRadius:0},
  phoneUnitRow: {flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  phoneCategory: {flex:1,minWidth:0},
  phoneQuestionText: {fontSize:26,lineHeight:35},
  lowPcQuestionText: {fontSize:21,lineHeight:38},
  phoneAnswerSection: {gap:6,paddingTop:0},
  phoneChoiceButton: {minHeight:54,paddingVertical:0},
  phoneChoiceButtonLong: {minHeight:46,borderWidth:2},
  phoneChoiceRow: {gap:6},
  shortRowText: {fontSize:20,lineHeight:30},
  shortRowLongWordText: {fontSize:18,lineHeight:28},
  lowTwoEquations: {lineHeight:32},
  lowChoiceTextPicture: {fontSize:18,lineHeight:28},
  fractionChoiceButton: {paddingVertical:9},
  // Taller phones: the room left over goes to the buttons.
  phoneChoiceTall: {minHeight:72},
  tinyQuestionText: {fontSize:21,lineHeight:28},
  lowInstruction: {fontSize:16},
  lowChoiceButton: {minHeight:46,borderWidth:2},
  lowChoiceText: {fontSize:30},
  lowLongChoiceButton: {minHeight:36},
  lowQuestionTextPicture: {fontSize:20,lineHeight:28},
  lowQuestionTextLong: {fontSize:17,lineHeight:24},
  phoneHintButton: {minHeight:44},
  phoneQuestionTextLong: {fontSize:20,lineHeight:28},
  phoneAnswerArea: {padding:4,gap:4,borderRadius:0},
  phoneWorkArea: {gap:4},
  centeredText: {textAlign:'center'},
  phoneReadout: {minHeight:44},
  phoneMode: {minHeight:44},
  lowMode: {minHeight:36,paddingVertical:4},
  lowReadout: {minHeight:38},
  lowBack: {minHeight:34},
  phoneInput: {minHeight:60,fontSize:28},
  dockHint: {flex:1,minWidth:0,minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:14,borderWidth:2,borderColor:'#8d84bd',backgroundColor:'white'},

  compactFeedbackMark: {fontSize:40,lineHeight:46},
  actionDock: {flexShrink:0,backgroundColor:'#fffdf7',borderTopWidth:1,borderColor:'#d5cce5',paddingHorizontal:14,paddingVertical:6},
  actionDockInner: {width:'100%',maxWidth:1074,alignSelf:'center',flexDirection:'row',alignItems:'center',gap:8},
  dockStatus: {color:'#236d58',fontWeight:'900',fontSize:15,flexShrink:1},
  dockWrong: {color:'#b02f44'},
  dockButton: {flex:1,minWidth:0},
  scroll: { flexGrow: 1, padding: 14, paddingBottom: 55 },
  portraitHomeScroll: { padding: 6, paddingBottom: 6, backgroundColor:'#0c2140' },
  portraitHomeShell: { gap:6, flexGrow:1 },
  titleFootnote: { flexDirection:'row', flexWrap:'wrap', justifyContent:'center', alignItems:'center', columnGap:8, paddingHorizontal:8, paddingVertical:1, backgroundColor:'#10253f', borderRadius:6 },
  titleFootnoteText: { color:'#b8ab8c', fontSize:10, lineHeight:14, textAlign:'center' },
  portraitPreview: { padding:5, gap:3, borderRadius:8 },
  portraitPreviewText: { fontSize:12, fontWeight:'700', color:'#27335c' },
  portraitVersion: { fontSize:10, color:'#46516b', flexShrink:1 },
  preschoolScroll: { paddingTop: 4, paddingHorizontal: 8, paddingBottom: 36 },
  // Remove only the 14px outer inset for the world atlas. The 1030px shell
  // maxWidth is intentionally unchanged (PR #187 made the map oversized).
  worldMapScroll: { paddingTop: 0, paddingHorizontal: 0 },
  shell: { width: '100%', maxWidth: 1030, alignSelf: 'center', gap: 15 },
  // Fill most desktop width without letting the atlas grow without limit.
  worldMapSlightlyWider: { maxWidth: 1120 },

  preschoolShell: { gap: 5 },
  playShell: { maxWidth: 1090 },
  navigation: { borderRadius: 16, backgroundColor: '#162d48', padding: 12, gap: 7 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  homeLink: { minHeight: 44, justifyContent: 'center' },
  logo: { fontWeight: '900', color: '#ffedb8', fontSize: 19 },
  loading: { padding: 22, color: '#3e4569' },
  playPanel: { backgroundColor: '#fffdf7', borderRadius: 22, padding: 14, gap: 13 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  back: { alignSelf: 'flex-start', paddingVertical: 7, minHeight: 40, justifyContent: 'center' },
  backText: { color: '#305a87', fontWeight: '900', fontSize: 15 },
  questionPanel: { backgroundColor: '#27335c', borderRadius: 19, padding: 17, gap: 9, overflow: 'hidden' },
  questionId: { color: '#aab6dd', fontSize: 11 },
  questionHeader: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  stageTitle: { color: '#f9e3b7', fontWeight: '900', fontSize: 17, ...({wordBreak:'keep-all',overflowWrap:'anywhere'} as object) },
  stageCategory: { color:'#f2e2ad',fontSize:14,fontWeight:'800',lineHeight:20,...({wordBreak:'keep-all',overflowWrap:'anywhere'} as object) },
  questionIndex: { color: '#e1e7ff', fontWeight: '800', fontSize: 13 },
  difficulty: { color: '#ffe09f', fontSize: 12, fontWeight: '800', paddingTop: 4 },
  questionText: { color: 'white', fontWeight: '900', fontSize: 29, lineHeight: 40 },
  preschoolRulesPanel:{alignSelf:'flex-start',width:'100%',maxWidth:520,marginBottom:14,
    backgroundColor:'#fff5d6',borderRadius:9,paddingVertical:13,paddingHorizontal:18,gap:9},
  preschoolRuleText:{color:'#293757',fontWeight:'900',fontSize:24,lineHeight:34},
  preschoolSequenceQuestion:{alignItems:'flex-start',justifyContent:'center',gap:14,
    marginBottom:8,minWidth:0,maxWidth:'100%'},
  preschoolSequenceNumbers:{color:'#fff0b5',fontWeight:'900',fontSize:38,
    lineHeight:54,letterSpacing:2,flexShrink:1},
  preschoolSequenceInstruction:{color:'white',fontWeight:'900',fontSize:27,
    lineHeight:38,flexShrink:1},
  prompt: { color: '#e3e9fc', fontSize: 13, fontWeight: '700' },
  workArea: { gap: 13 },
  workWide: { flexDirection: 'row-reverse', alignItems: 'stretch' },
  answerArea: { gap: 9, backgroundColor: '#f0f4fc', borderRadius: 16, padding: 14, minWidth: 0 },
  answerWide: { width: 360 },
  choiceFeedbackWork: { alignItems: 'center' },
  choiceFeedbackArea: { width: '100%', alignSelf: 'stretch', padding: 0, backgroundColor: 'transparent' },
  choiceFeedbackBox: { borderRadius: 19, padding: 18 },
  answerHeading: { color: '#29345d', fontWeight: '900', fontSize: 19 },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  mode: { backgroundColor: '#dfe5f5', borderRadius: 9, paddingVertical: 9, paddingHorizontal: 9, flex: 1, minHeight: 43, alignItems: 'center', justifyContent: 'center' },
  modeActive: { backgroundColor: '#445695' },
  modeLabel: { color: '#343d72', fontSize: 12, fontWeight: '900' },
  modeLabelActive: { color: 'white' },
  input: { borderWidth: 1, borderColor: '#92a0ba', backgroundColor: 'white', borderRadius: 11, paddingHorizontal: 12, color: '#233152', fontSize: 24, minHeight: 52, fontWeight: '900' },
  readout: { borderWidth: 1, borderColor: '#92a0ba', backgroundColor: 'white', borderRadius: 11, minHeight: 52, paddingHorizontal: 12, justifyContent: 'center' },
  readoutText: { color: '#29345d', fontSize: 25, fontWeight: '900' },
  specialRow: { flexDirection: 'row', gap: 6 },
  specialKey: { flex: 1, backgroundColor: '#dfe6f8', minHeight: 43, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  specialLabel: { color: '#36447c', fontSize: 21, fontWeight: '900' },
  options: { gap: 8 },
  option: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#c4cbe0', borderRadius: 12, padding: 12, minHeight: 50, justifyContent: 'center' },
  optionSelected: { backgroundColor: '#dfebff', borderColor: '#4763aa' },
  optionText: { fontWeight: '800', fontSize: 17, color: '#344061', textAlign: 'center' },
  optionTextSelected: { color: '#244b97' },
  // 幼児は問題のすぐ下で「すうじを1回さわる→採点」。右下の小さな回答欄は使わない。
  preschoolAnswerSection: { gap: 10, alignItems:'center', paddingTop: 4 },
  preschoolInstruction: { color:'#fff4ce', fontSize:20, fontWeight:'900', textAlign:'center' },
  preschoolTraceNotice:{fontSize:15,fontWeight:'800',color:'#344454',lineHeight:22},
  preschoolNumeralTarget:{minHeight:126,maxWidth:420,width:'100%',alignSelf:'center',
    justifyContent:'center',alignItems:'center',borderRadius:9,borderWidth:3,
    borderColor:'#8b997e',backgroundColor:'#fff8e2',paddingHorizontal:10},
  preschoolNumeralTargetText:{fontSize:100,lineHeight:118,fontWeight:'900',color:'#344454',textAlign:'center'},
  preschoolNumeralAnswerSection:{width:'100%',alignItems:'center',gap:11,paddingTop:6},
  preschoolNumeralChoices:{width:'100%',maxWidth:520,gap:9,flexDirection:'row'},
  preschoolNumeralOption:{minHeight:78,flex:1,minWidth:0,backgroundColor:'#fff2c8',
    borderWidth:3,borderColor:'#e8bf66',borderRadius:18,
    paddingHorizontal:3,paddingVertical:10,justifyContent:'center',alignItems:'center'},
  preschoolNumeralOptionText:{color:'#27335c',fontWeight:'900',fontSize:40,textAlign:'center'},
  preschoolNumeralOptionTextLong:{fontSize:18},

  preschoolNumberRow: { flexDirection:'row', width:'100%', maxWidth:440, gap:10 },
  preschoolNumberButton: { flex:1, minWidth:0, minHeight:78, borderWidth:3,
    borderColor:'#e8bf66', borderRadius:18, backgroundColor:'#fff2c8',
    alignItems:'center', justifyContent:'center' },
  preschoolNumberText: { color:'#27335c', fontSize:40, fontWeight:'900',textAlign:'center' },
  inlineChoiceRow:{maxWidth:560,flexWrap:'wrap'},
  inlineChoiceButton:{paddingHorizontal:4,paddingVertical:10},
  inlineChoiceWrap:{flexBasis:'40%'},
  inlineChoiceRowEach:{flexBasis:'100%'},
  inlineChoicePair:{flexBasis:'45%'},
  lowPcChoiceButton:{minHeight:52,paddingVertical:4},
  solidChoiceButton: {flexBasis:'30%',flexGrow:1,minWidth:0,paddingHorizontal:2,paddingVertical:4},
  solidChoiceHalf: {flexBasis:'45%'},
  solidChoiceName: {fontSize:16,lineHeight:22,fontWeight:'900',color:'#223052',textAlign:'center'},
  inlineChoiceMedium:{fontSize:26},
  inlineChoiceLong:{fontSize:20},
  inlineChoiceVeryLong:{fontSize:13},
  inlineChoiceFormula:{fontSize:24,lineHeight:34},
  formulaChoiceShort:{fontSize:32,lineHeight:44},
  formulaChoiceLong:{fontSize:20,lineHeight:28},
  inlineDirectionalChoiceText:{fontSize:30},
  inlineDirectionalChoiceTextNarrow:{fontSize:22},
  verticalPictureChoice:{alignItems:'center',justifyContent:'center',gap:3},
  verticalPictureChoiceEmoji:{fontSize:54,lineHeight:70,textAlign:'center'},
  verticalPictureChoiceName:{fontSize:19,lineHeight:27,fontWeight:'900',color:'#27335c',textAlign:'center'},
  // A low screen puts the picture beside its name, so the figure above stays readable.
  lowPictureChoice:{flexDirection:'row',gap:8},
  lowPictureChoiceEmoji:{fontSize:28,lineHeight:36},
  preschoolHintButton: { minHeight:56, backgroundColor:'#fff0be',
    borderRadius:14, paddingHorizontal:24, justifyContent:'center', alignItems:'center' },
  preschoolHintButtonText: { color:'#29345d', fontSize:19, fontWeight:'900' },
  preschoolHintBox: { width:'100%', maxWidth:480, backgroundColor:'#3c4b7c',
    borderRadius:12, padding:12 },
  preschoolHintText: { color:'#eef1fb', fontSize:17, fontWeight:'800', textAlign:'center' },
  preschoolError: { color:'#fff1bb', fontWeight:'800', fontSize:16 },
  hintArea: {gap:8},
  hintButton: { alignSelf:'center', width:'100%', maxWidth:480, paddingVertical:10, paddingHorizontal:16, borderRadius:14,
    backgroundColor:'#ffffff', borderWidth:2, borderColor:'#8d84c4', minHeight:52, justifyContent:'center', alignItems:'center' },
  hintButtonText: { color: '#4d4e79', fontWeight: '900', fontSize: 17 },
  hintBox: { borderRadius: 10, backgroundColor: '#e9edf6', padding: 12 },
  hintText: { color: '#3d4663', fontSize: 15, lineHeight: 23, fontWeight: '700' },
  updateText: { color: '#223c52', fontSize: 17, fontWeight: '900', textAlign: 'center', padding: 8 },
  hintNote: { color: '#775a43', fontSize: 14, textAlign: 'center' },
  error: { color: '#a42641', fontWeight: '800', fontSize: 14 },
  button: { minHeight: 50, borderRadius: 13, backgroundColor: '#465a9a', justifyContent: 'center', alignItems: 'center', padding: 12 },
  goldButton: { backgroundColor: '#f4d17f', borderWidth: 2, borderColor: '#d7a04d' },
  secondaryButton: { backgroundColor: '#e8e2f3' },
  buttonText: { fontWeight: '900', color: 'white', fontSize: 16, textAlign: 'center' },
  buttonTextDark: { color: '#424061' },
  dim: { opacity: 0.64 },
  feedbackBox: { position: 'relative', backgroundColor: '#e5f4ed', borderColor: '#399a7b', borderWidth: 2, borderRadius: 13, padding: 14, gap: 9, overflow: 'hidden' },
  wrongBox: { backgroundColor: '#fff0f1', borderColor: '#c84857' },
  feedbackTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  feedbackMark: { color: '#238567', fontWeight: '900', fontSize: 62, lineHeight: 70 },
  wrongMark: { color: '#c43548' },
  feedbackHeading: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  feedbackTitle: { fontWeight: '900', fontSize: 25, color: '#236d58' },
  wrongTitle: { color: '#b02f44' },
  yourAnswer: { color: '#4f5c72', fontSize: 15, ...wholeWords },
  answerHint: { color: '#a72e41', fontSize: 18, fontWeight: '900', ...wholeWords },
  explanation: { color: '#3c4b61', lineHeight: 22, fontSize: 14, ...wholeWords },
  finish: { gap: 14 },
  finishHero: { position: 'relative', backgroundColor: '#333864', borderRadius: 17, padding: 19, alignItems: 'center', gap: 7, overflow: 'hidden' },
  finishEmoji: { fontSize: 56 },
  finishStage: { color: '#f4d89a', fontSize: 16, fontWeight: '900' },
  finishTitle: { color: 'white', fontWeight: '900', fontSize: 28 },
  finishCount: { color: '#f2e9d8', fontWeight: '900', fontSize: 18 },
  rewardMessage: { textAlign: 'center', color: '#705e3f', fontWeight: '900', fontSize: 14 },
});
