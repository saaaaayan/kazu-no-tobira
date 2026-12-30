import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// The device storage stands in for both the browser and the installed app.
const fake = 'export default { getItem: async k => globalThis.deviceStore.get(k) ?? null,'
  + ' setItem: async (k, v) => { globalThis.deviceStore.set(k, v); } };';
registerHooks({ resolve: (specifier, context, next) => specifier === '@react-native-async-storage/async-storage'
  ? { url: 'data:text/javascript,' + encodeURIComponent(fake), shortCircuit: true }
  : next(specifier, context) });

test('the player key is issued once and used again after a restart', async () => {
  globalThis.deviceStore = new Map();
  let issued = 0;
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (url.endsWith('?play=issue')) return Response.json({ secret: 'key-' + ++issued });
    sent.push(JSON.parse(init.body).secret);
    return Response.json({ attempt: 'a', questions: [], results: [], usedHint: false });
  };
  try {
    const first = await import('../src/domain/playServer.ts?first');
    await Promise.all([first.startOnServer('e1.n01', () => true), first.startOnServer('e1.n01', () => true)]);
    // A new copy of the module has nothing in memory, like the app opened again.
    const again = await import('../src/domain/playServer.ts?again');
    await again.startOnServer('e1.n01', () => true);
  } finally { globalThis.fetch = realFetch; }
  assert.equal(issued, 1);
  assert.deepEqual(sent, ['key-1', 'key-1', 'key-1']);
});
