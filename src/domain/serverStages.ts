// Which stages the server asks, judges and records (C62), and the make-up of an island (C64).
// The game, the server and the importer all read it. No imports: the edge functions bundle it.

// A grade is added here when its drafts (content/drafts/toc.<grade>.*.json) arrive.
export const SERVER_GRADES: readonly string[] = ['preschool', 'e1', 'e2'];

// How many trial doors the road of a grade holds (SR-G01: twenty from preschool to junior high).
export const trialCount = (grade: string) => /^(preschool|e[1-6]|j[1-3])$/.test(grade) ? 20 : 10;

// Places that are on the map while their questions are still being made (C64: K40 makes the
// preschool trial doors 11 to 20). Nothing waits for them.
export const preparing = (grade: string, road: string, number: number) =>
  grade === 'preschool' && road === 't' && number > 10;

// Islands with check tests, and with the midterm and final tests (SR-G05). Both draw from the
// adventure road, so they need no questions of their own. Other grades follow when their
// drafts do.
export const CHECK_GRADES: readonly string[] = ['preschool', 'e1', 'e2'];
export const EXAM_GRADES: readonly string[] = ['preschool', 'e1', 'e2'];

// Grade two's check tests arrived after its road could be played: a player who was already
// past one is not sent back to it (`normals` from its first stage, `later` the other roads).
export const checkWaived = (grade: string, number: number, normals: readonly string[], later: readonly string[],
  played: (id: string) => boolean, wentOn: boolean) =>
  grade === 'e2' && (wentOn || later.some(played) || normals.slice(number * 5).some(played));

// Questions in one round (SR-G02, SR-G05). Road: n normal, t trial, s legend, c check test,
// m midterm, f final. A legend of another grade plays what its bank holds (0).
export function roundSize(grade: string, road: string): number {
  if (grade === 'preschool') return { n: 5, t: 5, s: 1, c: 5, m: 10, f: 15 }[road] ?? 0;
  return { n: 10, t: 5, c: 10, m: 20, f: 30 }[road] ?? 0;
}

// Midterm and final: answers can be changed until the whole test is handed in (SR-G06).
export const isExamRoad = (road: string) => road === 'm' || road === 'f';

// Tracing is the one thing judged on the device: it reports 'できた', which the server records.
// A question stage is toc.<grade>.<road><number>.
export function serverBank(grade: string, road: string, number: number): boolean {
  if (!SERVER_GRADES.includes(grade) || preparing(grade, road, number)) return false;
  if (road === 'c') return CHECK_GRADES.includes(grade) && number >= 1 && number <= 10;
  if (isExamRoad(road)) return EXAM_GRADES.includes(grade) && number === 1;
  const count = road === 'n' ? 50 : road === 't' ? trialCount(grade) : road === 's' ? 5 : 0;
  return number >= 1 && number <= count;
}

// The rule for passing: eight of ten (4 of 5, 12 of 15).
export const passed = (correct: number, total: number) => total > 0 && correct * 10 >= total * 8;

// The order of one island's road (B03 §3): five stages, a check test, and so on; the midterm
// after the 25th stage, the final after the 50th, then the trial doors. `clear` is whether a
// place is cleared or a test passed, `played` whether there is any clear record of it.
// A player who was already further along before the tests existed is not sent back.
export function testGates(grade: string, normals: readonly string[], later: readonly string[],
  played: (id: string) => boolean, wentOn: boolean) {
  const has = EXAM_GRADES.includes(grade);
  const beyond = wentOn || later.some(played);
  return {
    midterm: grade + '.midterm', final: grade + '.final',
    // Whether the stages from the 26th on still wait for the midterm.
    needsMidterm: has && !beyond && !normals.slice(Math.floor(normals.length / 2)).some(played),
    // Whether the trial road and the next island still wait for the midterm and the final.
    needsExams: has && !beyond,
  };
}
