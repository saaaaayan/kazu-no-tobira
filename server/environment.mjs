// A configured origin replaces the hosted defaults. Never reflect arbitrary origins.
export function allowedOrigins(value, defaults) {
  if (value === undefined) return defaults;
  const url = new URL(value);
  if (url.origin !== value || !(url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) {
    throw new Error('Expected an exact HTTPS or local development origin.');
  }
  return new Set([value]);
}

export function projectHost(url) {
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)) {
    throw new Error('Expected a hosted Supabase project URL.');
  }
  return new URL(url).hostname;
}
