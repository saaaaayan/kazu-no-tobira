// The four islands with long names are shown with a short one (owner, 2027-01-02). Only what is shown:
// the question IDs in the data stay as they are.
const SHORT: Record<string, string> = { preschool: 'p', sage: 'x1', champion: 'x2', cosmos: 'x3' };
const LONG = Object.fromEntries(Object.entries(SHORT).map(([long, short]) => [short, long]));
const shorten = (id: string) => id.replace(/^(preschool|sage|champion|cosmos)\./, (_, grade: string) => SHORT[grade] + '.');

/** The short question ID shown on the question screen, for reporting screen problems (owner's request). */
export function questionIdLabel(id: string | undefined): string | undefined {
  return id ? shorten(id.replace(/^draft:toc\./, '')) : undefined;
}

/** For the places that show the whole ID: it stays whole, except on the four islands. */
export function shownId(id: string): string {
  const label = questionIdLabel(id)!;
  return label === id.replace(/^draft:toc\./, '') ? id : label;
}

/** A number typed or linked in either the short or the long form, as the whole ID of a draft question. */
export function fullQuestionId(typed: string): string {
  const bare = typed.replace(/^draft:toc\./, '').replace(/^(p|x1|x2|x3)\./, (_, short: string) => LONG[short] + '.');
  return /^\w+\.[nts]\d\d:\d+$/.test(bare) ? 'draft:toc.' + bare : typed;
}
