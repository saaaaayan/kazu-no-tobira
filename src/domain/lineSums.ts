// A figure answered by placing numbers: any placing in which every line has the same sum is right
// (owner, 2027-01-01). The answer is the numbers in the order of the places, joined by commas.
export type LineSums = { judge: 'equalLineSums'; lines: readonly (readonly number[])[] };

export function judgedByLines(diagram: unknown): LineSums | undefined {
  const figure = diagram as Partial<LineSums> | undefined;
  return figure?.judge === 'equalLineSums' && Array.isArray(figure.lines) ? figure as LineSums : undefined;
}

export function isEqualLineSums({ lines }: LineSums, answer: string): boolean {
  const places = 1 + Math.max(...lines.flat());
  const placed = answer.split(',').map(Number);
  if (placed.length !== places || [...placed].sort((a, b) => a - b).some((n, i) => n !== i + 1)) return false;
  return new Set(lines.map(line => line.reduce((sum, place) => sum + placed[place], 0))).size === 1;
}
