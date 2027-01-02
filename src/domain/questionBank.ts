import { bankStageIds } from './bankStageIds.ts';
export { bankStageIds };
import type { SolutionStep } from './writtenSolution.ts';
import type { MathQuestion } from './worldQuestions.ts';

import type { CountingToken } from './countingTokens.ts';
import type { PictureNumberMatch } from './preschoolNumberConnections.ts';
import type { PreschoolSequenceFill } from './preschoolSequenceFill.ts';
export type { CountingToken } from './countingTokens.ts';
export type FigurePicture = { svg: string; width: number; height: number;
  taps?: readonly { x: number; y: number; size: number; name: string; skip?: true; group?: number }[] };
export type FigurePictures = FigurePicture & { hint?: FigurePicture; solution?: FigurePicture; low?: FigurePicture };
// `picture`, where given, is drawn instead of the component's own drawing (C75).
export type BankDiagram = BankFigure & { picture?: FigurePictures };
export type BankFigure = { kind:'gradeOneNumberLine'; start:number; end:number; hidden:number; step:1|10 }
  | { kind:'gradeOneShapes'; symbols:readonly ('●'|'▲'|'■')[]; arrangement?:'row'|'house' }
  | { kind:'gradeOneCapacity'; first:number; second:number }
  | { kind:'gradeOnePictureGraph'; rows:readonly {label:string;token:CountingToken;count:number}[] }
  | { kind: 'preschoolSplit'; token: CountingToken; total: number; placedLeft: number }
  | { kind: 'magnitudeCompare'; metric: 'length' | 'size'; first: number; second: number }
  | { kind: 'plateCount'; token: CountingToken; count: 0 | 1 | 2 }
  | { kind: 'countingBoard'; guide?: true; spacing?: 'wide'; arrangement?: 'side-by-side' | 'position-row' | 'vertical-position'; rows: readonly { label?: string; tokens: readonly CountingToken[] }[]; targetToken?: CountingToken; layoutComparison?: { before:'wide-gaps'|'even-gaps'|'small'|'large'|'left-packed'; after:'wide-gaps'|'even-gaps'|'small'|'large'|'left-packed'; beforeRows?: readonly number[] } }
  | { kind: 'tenFrame'; first: number; second?: number; third?: number; firstColor?: 'red' }
  | { kind: 'transferToTen'; inside: number; outside: number }
  | { kind: 'takeAway'; total: number; used: number }
  | { kind: 'borrowTen'; total: number; used: number }
  | { kind: 'bundlesAndOnes'; tens: number; ones: number }
  | { kind: 'matchstick'; equation: string; moves: number }
  | { kind: 'devFigure'; svg: string; width: number; height: number; label: string;
      slots?: [number, number][]; numbers?: number[]; judge?: 'equalLineSums'; lines?: number[][] }; // DEV drafts only (C37).
export type BankQuestion = MathQuestion & {
  solutionFigure?: Extract<BankDiagram, { kind: 'devFigure' }>; // DEV drafts only (C37).
  format: 'tracing' | 'numeral' | 'counting' | 'calculation' | 'missingPart' | 'story' | 'decomposition' | 'comparison' | 'position' | 'interval' | 'sequence' | 'line' | 'reverseTransfer'
    | 'joinThree' | 'target' | 'splitTotal' | 'compareGroups' | 'returnSome' | 'refill' | 'twoCollections'
    | 'takeAway' | 'takeTwice' | 'startAmount' | 'unknownLast' | 'compareAfter' | 'moveAway' | 'equalize' | 'comparedStart'
    | 'tenCompareGaps' | 'tenAfterRemoval' | 'tenSecondSource' | 'tenReserved' | 'tenEqualShare' | 'tenTrimAfterTwo' | 'tenShift'
    | 'twentyBundle' | 'twentyOnes' | 'twentyPosition' | 'twentyInner' | 'twentyMiddle' | 'twentyNearest' | 'twentyTwoMoves' | 'twentyOrder'
    | 'carryThenUse' | 'carryFindFirstGain' | 'carryCompare' | 'carryThreeGroups' | 'carryPackTarget'
    | 'borrowDirect' | 'borrowThenUse' | 'borrowFindLater' | 'borrowNeedMore' | 'borrowCompare'
    | 'hundredBundle' | 'hundredTensForward' | 'hundredComparePlaces' | 'hundredNextBundle' | 'hundredStepsToTarget';
  preschoolTrace?: string; // Public prototype: finger-drawn number practice only.
  preschoolNumberActivity?: true; // Preschool numeral-recognition/matching, not plain counting.
  preschoolNumeral?: string; // Large printed numeral shown above choices.
  preschoolNumberMatch?: PictureNumberMatch; // Tap pairs to draw real connecting lines.
  preschoolTwoRules?: {color:'あか'|'あお';shape:'まる'|'さんかく'|'しかく'}; // Two visual criteria.
  preschoolSequenceFill?: PreschoolSequenceFill; // Prototype-only individually filled number-order gaps.
  topic?: string;
  // From the question database: the answer is not on the device; the server judges it.
  serverGraded?: boolean;
  wholeAnswer?: boolean;
  screenVersion?: string;
  difficulty: 1 | 2 | 3 | 4 | 5 | 6;
  hints: readonly [string, string, string];
  steps: readonly SolutionStep[];
  mistakes: readonly { answer?: string; explanation: string }[];
  diagram?: BankDiagram;
};

export type StageBank = {
  version: number;
  selection?: 'balanced';
  stageId: string;
  gradeId: string;
  islandId: string;
  unit: string;
  objective: string;
  questions: readonly BankQuestion[];
};

export type BankStageId = typeof bankStageIds[number];

export function hasStageBank(id: string): id is BankStageId {
  return bankStageIds.some(stageId => stageId === id);
}

export function isBankQuestion(question: MathQuestion): question is BankQuestion {
  return 'hints' in question;
}

export function mistakenReason(question: BankQuestion, answer: string): string | undefined {
  const plain = (value: unknown) => String(value).normalize('NFKC').trim().replaceAll('−', '-');
  const typed = plain(answer);
  // Choice answers are words (「3まい」), so compare the text first and the number only after that.
  return (question.mistakes.find(item => item.answer !== undefined && plain(item.answer) === typed)
    ?? question.mistakes.find(item => item.answer !== undefined && Number(item.answer) === Number(typed)))?.explanation;
}
