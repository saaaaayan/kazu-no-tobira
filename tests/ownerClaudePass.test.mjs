import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewState } from '../server/review-state.mjs';

// The owner's exception for one day's rewrites: marked rows only, and never over a fail.
test('the list and the database function judge the marked Claude-only pass alike', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270101400000_question_owner_claude_pass.sql', import.meta.url), 'utf8');
  for (const text of [sql, reviewState()]) {
    assert.match(text, /exception = '892-20270101'/);
    assert.match(text, /'Anthropic'/);
  }
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
  assert.match(reviewState(), /not coalesce\(t\.content_fail, false\)\s+and \(/);
});

// The owner's exception of 2027-01-02: four named questions, by the same marked-row rule.
test('the named exception is limited to those questions in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270102110000_question_owner_claude_pass_t06006.sql', import.meta.url), 'utf8');
  for (const text of [sql, reviewState()]) {
    assert.match(text, /exception = '3-20270102'/);
    assert.match(text, /in \('draft:toc\.e1\.n20:008', 'draft:toc\.e1\.t06:006', 'draft:toc\.e1\.t06:007', 'draft:toc\.e2\.n43:014'\)/);
    assert.match(text, /exception = '892-20270101'/);
  }
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});
