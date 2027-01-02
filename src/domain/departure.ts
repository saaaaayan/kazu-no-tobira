// The departure door (DD_QUIZ 6): which school grade to ask next, and which to recommend.
// The server runs it; the screen only reads the labels. No imports but the grades with questions.
import { SERVER_GRADES } from './serverStages.ts';

export const departureGrades = ['preschool', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'j1', 'j2', 'j3', 'h1', 'h2', 'h3'] as const;
export const blockSize = 5;
export const blockLimit = 5;

// The highest island a departure may ask: every grade from the first up to it has questions.
// It rises by itself as grades are added to SERVER_GRADES.
export function departureCap(served: readonly string[] = SERVER_GRADES): number {
  let cap = 0;
  while (cap < departureGrades.length && served.includes(departureGrades[cap])) cap += 1;
  return cap;
}

// The island of the present school grade; a grown-up with none starts at the first (SR-G08).
export const ownIsland = (grade: string): string =>
  (departureGrades as readonly string[]).includes(grade) ? grade : 'preschool';

// The islands a start can be chosen from once the door has recommended one: every island between
// the present grade's and the recommended one, both included, whichever is higher (owner,
// 2027-01-02). Before a recommendation, the present grade's only. The screen and the server use this.
export function startChoices(grade: string, recommended?: string): string[] {
  const own = (departureGrades as readonly string[]).indexOf(ownIsland(grade));
  const other = recommended ? (departureGrades as readonly string[]).indexOf(recommended) : -1;
  const to = other < 0 ? own : other;
  return departureGrades.slice(Math.min(own, to), Math.max(own, to) + 1);
}

// Islands are numbered from 1. `top` is the first limit (G), `cap` the published one (p),
// `upper` the limit that moves (U).
export type Search = { top: number; cap: number; lower: number; upper: number; next: number;
  expanded: boolean; asked: number[]; recommended?: number };

// `grade` is the present school grade, or anything else for a grown-up.
export function startSearch(grade: string, cap: number): Search {
  const own = (departureGrades as readonly string[]).indexOf(grade) + 1;
  // Two grades below; a grown-up starts from grade six.
  const from = own ? own - 2 : departureGrades.indexOf('e6') + 1;
  const top = own ? Math.min(cap, own + 1) : cap;
  return { top, cap, lower: 1, upper: top, next: Math.min(Math.max(from, 1), top), expanded: false, asked: [] };
}

// The search after the block of `search.next` was answered with `score` of five.
export function afterBlock(search: Search, score: number): Search {
  const grade = search.next;
  const state = { ...search, asked: [...search.asked, grade] };
  if (score >= blockSize) {
    if (grade === state.cap) return { ...state, recommended: grade };
    if (grade === state.top && state.top < state.cap) { state.upper = state.cap; state.expanded = true; }
    state.lower = grade + 1;
  } else if (score <= 2) state.upper = grade;
  else return { ...state, recommended: grade };
  if (state.asked.length >= blockLimit) return { ...state, recommended: state.lower };
  if (state.lower >= state.upper) {
    // The first limit itself is asked before it is recommended unasked.
    const topLeft = !state.expanded && state.lower === state.top && state.upper === state.top &&
      state.top < state.cap && !state.asked.includes(state.top);
    return topLeft ? { ...state, next: state.top } : { ...state, recommended: state.lower };
  }
  return { ...state, next: Math.floor((state.lower + state.upper) / 2) };
}

// Every grade some run of answers can reach: only these need questions (DD_QUIZ 6).
export function reachableIslands(first: Search): number[] {
  const found = new Set<number>();
  const walk = (search: Search) => {
    if (search.recommended !== undefined) return;
    found.add(search.next);
    for (const score of [5, 3, 0]) walk(afterBlock(search, score));
  };
  walk(first);
  return [...found].sort((a, b) => a - b);
}
