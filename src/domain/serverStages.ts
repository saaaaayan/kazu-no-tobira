// Which stages the server asks, judges and records (C62). The game, the server and the importer
// all read it. No imports: the edge functions bundle it.

// A grade is added here when its drafts (content/drafts/toc.<grade>.*.json) arrive.
export const SERVER_GRADES: readonly string[] = ['preschool', 'e1', 'e2'];

// How many trial doors the road of a grade holds.
export const trialCount = (grade: string) => /^(e[1-6]|j[1-3])$/.test(grade) ? 20 : 10;

// Tracing is the one thing judged on the device: it reports 'できた', which the server records.
// A question stage is toc.<grade>.<road><number>: n normal, t trial, s legend, c check test.
export function serverBank(grade: string, road: string, number: number): boolean {
  if (!SERVER_GRADES.includes(grade)) return false;
  // Only preschool and grade one have check tests so far.
  if (road === 'c') return (grade === 'preschool' || grade === 'e1') && number >= 1 && number <= 10;
  const count = road === 'n' ? 50 : road === 't' ? trialCount(grade) : road === 's' ? 5 : 0;
  return number >= 1 && number <= count;
}
