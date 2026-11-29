import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('admin overview preserves deep-link stage preview and existing management sections',()=>{
  const admin=source('../src/components/ServerQuestionReview.web.tsx');
  assert.ok(admin.includes(".has('stage')?'stages':'overview'"));
  assert.ok(admin.includes('<AdminOverview api={api} online={onlineReview}'));
  assert.ok(admin.includes('<StageProductionDashboard api={api}'));
  assert.ok(admin.includes('<GuestActivityPanel/>'));
  const overview=source('../src/components/AdminOverview.web.tsx');
  assert.ok(overview.includes("api<ProductionStage[]>('stage-production'"));
  assert.ok(overview.includes('onlineGuestActivityFetch(c.signal)'));
  assert.ok(overview.includes('r.is_checkpoint?10:100'));
});
