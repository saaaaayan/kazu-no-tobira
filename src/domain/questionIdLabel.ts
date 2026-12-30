/** The short question ID shown on the development site and local previews, for reporting screen problems. */
export function questionIdLabel(id: string | undefined): string | undefined {
  const host = typeof window === 'undefined' ? '' : window.location?.hostname ?? '';
  return /^(dev-game\.|localhost$|127\.0\.0\.1$)/.test(host) && id ? id.replace(/^draft:toc\./, '') : undefined;
}
