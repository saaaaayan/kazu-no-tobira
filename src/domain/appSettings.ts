// The settings received from the server (server/app-settings.mjs). Everything has a value built into the
// app, so nothing here is needed to play. What arrives is read strictly: an unknown part is ignored.
export type Feature = 'readAloud' | 'report' | 'notices';
export type Notice = { id: string; title: string; body: string; from?: string; until?: string };
export type AppSettings = {
  features: Record<Feature, boolean>;
  notices: Notice[];
  texts: Record<string, string | string[]>;
  readings: [string, string][];
};

export const builtInSettings: AppSettings = { features: { readAloud: true, report: true, notices: true }, notices: [], texts: {}, readings: [] };

const text = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;
const linkless = (value: string) => !/https?:|www\.|mailto:/i.test(value);
const day = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function readSettings(received: unknown): AppSettings {
  const from = object(received);
  const features = { ...builtInSettings.features };
  for (const name of Object.keys(features) as Feature[]) if (object(from.features)[name] === false) features[name] = false;
  const notices = (Array.isArray(from.notices) ? from.notices : []).slice(0, 10).flatMap(value => {
    const { id, title, body, from: start, until } = object(value);
    return text(id, 40) && text(title, 60) && text(body, 600) && linkless(title + body)
      ? [{ id, title, body, from: day(start), until: day(until) }] : [];
  });
  const short = (value: unknown): value is string => text(value, 200) && linkless(value);
  const texts: AppSettings['texts'] = {};
  for (const [key, value] of Object.entries(object(from.texts)).slice(0, 200)) {
    if (short(value)) texts[key] = value;
    else if (Array.isArray(value) && value.length && value.length <= 30 && (value as unknown[]).every(short)) texts[key] = value as string[];
  }
  const readings: [string, string][] = [];
  for (const value of (Array.isArray(from.readings) ? from.readings : []).slice(0, 500)) {
    if (!Array.isArray(value)) continue;
    const [written, read] = value as unknown[];
    if (text(written, 60) && text(read, 60)) readings.push([written, read]);
  }
  return { features, notices, texts, readings };
}

let current = builtInSettings;
const listeners = new Set<() => void>();
export const currentSettings = () => current;
export function applySettings(next: AppSettings) {
  current = next;
  for (const listener of listeners) listener();
}
export function onSettings(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function appText(key: string, builtIn: string): string {
  const replaced = current.texts[key];
  return typeof replaced === 'string' ? replaced : builtIn;
}
export function appLines(key: string, builtIn: readonly string[]): readonly string[] {
  const replaced = current.texts[key];
  return Array.isArray(replaced) ? replaced : builtIn;
}

// The notices to show on a day (Japan time).
export function noticesOn(settings: AppSettings, now = new Date()): Notice[] {
  if (!settings.features.notices) return [];
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  return settings.notices.filter(notice => (!notice.from || notice.from <= today) && (!notice.until || today <= notice.until));
}
