/** The short question ID shown on the question screen, for reporting screen problems (owner's request). */
export function questionIdLabel(id: string | undefined): string | undefined {
  return id ? id.replace(/^draft:toc\./, '') : undefined;
}
