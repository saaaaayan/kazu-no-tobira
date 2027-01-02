// What this build of the screens can show (C75). An app that has been handed out cannot be
// taught later, so a question with a part it lacks is not asked: it says to update instead.
import { countingTokenArt } from './countingTokens.ts';
import type { BankDiagram } from './questionBank';

// This is format level 1. A round start that names no level is taken as 1, so nothing is sent yet:
// the build that adds the first new part sends 2, and the server then holds those questions back.
const diagramKinds: Record<BankDiagram['kind'], true> = {
  gradeOneNumberLine: true, gradeOneShapes: true, gradeOneCapacity: true, gradeOnePictureGraph: true,
  preschoolSplit: true, magnitudeCompare: true, plateCount: true, countingBoard: true, tenFrame: true,
  transferToTen: true, takeAway: true, borrowTen: true, bundlesAndOnes: true, matchstick: true, devFigure: true,
};

const known = (table: object, name: unknown) => typeof name === 'string' && Object.hasOwn(table, name);

export function canDraw(diagram: unknown): boolean {
  if (!diagram) return true;
  const figure = diagram as { picture?: unknown; kind?: unknown; judge?: unknown; token?: unknown; targetToken?: unknown; rows?: readonly { token?: unknown; tokens?: readonly unknown[] }[] };
  // A figure that comes with its picture needs no part of its own.
  if (figure.picture) return true;
  if (!known(diagramKinds, figure.kind)) return false;
  if (figure.kind === 'devFigure') return figure.judge === undefined || figure.judge === 'equalLineSums';
  const tokens = [figure.token, figure.targetToken,
    ...(figure.rows ?? []).flatMap(row => [row.token, ...(row.tokens ?? [])])];
  return tokens.every(token => token === undefined || known(countingTokenArt, token));
}

export function canAsk(question: { type?: unknown; diagram?: unknown }): boolean {
  return (question.type === 'number' || question.type === 'choice') && canDraw(question.diagram);
}
