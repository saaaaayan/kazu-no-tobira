/** One-stick (or n-stick) equation puzzles. A digit is a seven-segment shape;
 * "-" is the middle bar, "+" adds the upright, "=" adds a lower bar.
 */
export const digitSlots = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
export const signSlots = ['m', 'v', 'l'] as const;

const digits: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg',
  '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
};
const signs: Record<string, string> = { '-': 'm', '+': 'mv', '=': 'lm' };

export type Cell = { sign: boolean; on: string };
const sorted = (value: Iterable<string>) => [...value].sort().join('');

export function toCells(equation: string): Cell[] {
  return [...equation].map(char => {
    const sign = char in signs;
    const on = sign ? signs[char] : digits[char];
    if (on === undefined) throw new Error('Not a stick character: ' + char);
    return { sign, on: sorted(on) };
  });
}

/** The equation the sticks spell, or undefined when a shape is not a character. */
export function readCells(cells: readonly Cell[]): string | undefined {
  const chars = cells.map(cell => Object.entries(cell.sign ? signs : digits)
    .find(([, on]) => sorted(on) === sorted(cell.on))?.[0]);
  return chars.includes(undefined) ? undefined : chars.join('');
}

export function isTrueEquation(equation: string): boolean {
  const sides = equation.split('=');
  if (sides.length !== 2 || !sides.every(side => /^\d+([+-]\d+)*$/.test(side))) return false;
  const value = (side: string) => side.match(/[+-]?\d+/g)!.reduce((sum, term) => sum + Number(term), 0);
  return value(sides[0]) === value(sides[1]);
}

/** How many sticks sit somewhere else than at the start. */
export function movedSticks(start: readonly Cell[], now: readonly Cell[]): number {
  return start.reduce((count, cell, i) => count + [...cell.on].filter(slot => !now[i].on.includes(slot)).length, 0);
}

export function moveStick(cells: readonly Cell[], from: [number, string], to: [number, string]): Cell[] {
  return cells.map((cell, i) => {
    let on = [...cell.on];
    if (i === from[0]) on = on.filter(slot => slot !== from[1]);
    if (i === to[0] && !on.includes(to[1])) on.push(to[1]);
    return { sign: cell.sign, on: sorted(on) };
  });
}

/** Every true equation reachable by moving exactly one stick. */
export function oneMoveSolutions(equation: string): string[] {
  const start = toCells(equation);
  const found = new Set<string>();
  start.forEach((cell, i) => [...cell.on].forEach(from => start.forEach((target, j) =>
    (target.sign ? signSlots : digitSlots).forEach(to => {
      if (target.on.includes(to)) return;
      const read = readCells(moveStick(start, [i, from], [j, to]));
      if (read && isTrueEquation(read)) found.add(read);
    }))));
  return [...found].sort();
}

/** The answer is the equation the child built. Any true one made with the allowed moves counts. */
export function isMatchstickSolution(puzzle: { equation: string; moves: number }, answer: string): boolean {
  if (!isTrueEquation(answer) || answer.length !== puzzle.equation.length) return false;
  const start = toCells(puzzle.equation), now = toCells(answer);
  const total = (cells: Cell[]) => cells.reduce((sum, cell) => sum + cell.on.length, 0);
  return start.every((cell, i) => cell.sign === now[i].sign) && total(start) === total(now) &&
    movedSticks(start, now) === puzzle.moves;
}
