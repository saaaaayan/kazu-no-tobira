// What every app and web screen receives without being rebuilt (C75, DD_APP_UPDATE_REDUCTION_V0_1 2.2-2.4).
// Changing this file and releasing the server is enough. Text only: no links, no HTML (an app for children).
import { createHash } from 'node:crypto';

export const appSettings = {
  // false switches a feature that is already in the app off. Never switch on what a store review has not seen.
  features: { readAloud: true, report: true, notices: true },
  // { id, title, body, from: 'YYYY-MM-DD', until: 'YYYY-MM-DD' } — both days included, Japan time.
  notices: [{ id: 'c75-check', title: 'おしらせの ためし', body: 'これは 開発で ためしている おしらせです。' }],
  // Replaces a sentence the app holds, by its key (see the callers of appText). The app's own is used without one.
  texts: {},
  // [as written, how it is read], applied before the app's own reading rules.
  readings: [],
};

export const settingsRevision = settings => createHash('sha256').update(JSON.stringify(settings)).digest('hex').slice(0, 12);

// The app says which revision it holds; the same one is answered without the contents.
export function settingsAnswer(held, settings = appSettings) {
  const revision = settingsRevision(settings);
  return held === revision ? { revision } : { revision, settings };
}
