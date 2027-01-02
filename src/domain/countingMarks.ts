// How a picture is explained is decided here from the question's own words, so
// every counting question, including ones written later, gets the same numbers
// and plates without new fields in the question data.
const plain = (text: string) => text.replace(/《[^》]*》/g, '').replace(/｜/g, '');

/** A subtraction picture must show what was taken when the words do not say how many. */
export function takenMustShow(question: string, used: number): boolean {
  const numbers: string[] = plain(question).match(/[0-9]+/g) ?? [];
  return used > 0 && !numbers.includes(String(used));
}

/** The first color the story names is the color of the first marks. */
export function firstMarkIsRed(question: string): boolean {
  return /^あか/.test(plain(question).match(/あか|あお|きいろ/)?.[0] ?? '');
}

/** The rows are compared or shared out, so each row is counted from 1. */
export function countsEachRow(question: string, arrangement?: string): boolean {
  const text = plain(question);
  if (/どちら|どっち|ちがい|おおい|すくない|多い|少ない|ひとりぶん|1\/\d|わけると/.test(text)) return true;
  // "Which plate has ...?" looks into each one by itself.
  if (/どの ?(おさら|お皿|かご|はこ|ふくろ)|(おさら|お皿|かご|はこ|ふくろ)は どこ/.test(text)) return true;
  // Sorting separate rows to fill a table counts each kind from 1 (e2.n48:012, 013).
  if (/ひょうに (?:する|します)/.test(text)) return true;
  return arrangement === 'side-by-side' && !/あわせ|ぜんぶ|全部/.test(text);
}

/** The row's things sit on a plate in the story, so they are drawn on one. */
export function rowOnPlate(question: string, label: string | undefined, tokens: readonly string[]): boolean {
  if (tokens.every(token => token === 'empty')) return false;
  const name = plain(label ?? '');
  if (/かご|はこ|ふくろ/.test(name)) return false;
  if (/さら|皿/.test(name)) return true;
  const text = plain(question);
  // Sharing questions show the things before they are put on the plates.
  return /おさら|お皿/.test(text) && !/わけて/.test(text);
}

/**
 * The number written under each thing, row by row. 0 means no number. Rows that
 * mix kinds without a target are counted kind by kind.
 */
export function countingNumbers(rows: readonly { tokens: readonly string[] }[],
  eachRow: boolean, targetToken?: string): number[][] {
  const mixed = !targetToken && rows.some(row => new Set(row.tokens.filter(t => t !== 'empty')).size > 1);
  const totals = new Map<string, number>();
  return rows.map(row => {
    if (eachRow && !mixed) totals.clear();
    return row.tokens.map(token => {
      if (token === 'empty' || (targetToken && token !== targetToken)) return 0;
      const key = mixed ? token : '';
      const next = (totals.get(key) ?? 0) + 1;
      totals.set(key, next);
      return next;
    });
  });
}
