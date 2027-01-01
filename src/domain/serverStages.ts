// Which stages the server asks, judges and records (C62). The game, the server and the importer
// all read it. No imports: the edge functions bundle it.

// A grade is added here when its drafts (content/drafts/toc.<grade>.*.json) arrive.
export const SERVER_GRADES: readonly string[] = ['preschool', 'e1', 'e2'];

// Preschool stages 11–15 are tracing, judged on the device, and stay there until the owner
// decides how the server should take them. So does check test 3, which draws from them.
export const isTraceStage = (grade: string, number: number) => grade === 'preschool' && number >= 11 && number <= 15;
export const isTraceCheckpoint = (grade: string, number: number) => grade === 'preschool' && number === 3;

// How many trial doors the road of a grade holds.
export const trialCount = (grade: string) => /^(e[1-6]|j[1-3])$/.test(grade) ? 20 : 10;

// A question stage is toc.<grade>.<road><number>: n normal, t trial, s legend, c check test.
export function serverBank(grade: string, road: string, number: number): boolean {
  if (!SERVER_GRADES.includes(grade)) return false;
  // Only preschool and grade one have check tests so far.
  if (road === 'c') return (grade === 'preschool' || grade === 'e1') && number >= 1 && number <= 10 &&
    !isTraceCheckpoint(grade, number);
  const count = road === 'n' ? 50 : road === 't' ? trialCount(grade) : road === 's' ? 5 : 0;
  return number >= 1 && number <= count && !(road === 'n' && isTraceStage(grade, number));
}
