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

// The owner's exception of 2027-01-02: named questions, by the same marked-row rule.
test('the named exception is limited to those questions in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270102120000_question_owner_claude_pass_tana12.sql', import.meta.url), 'utf8');
  for (const text of [sql, reviewState()]) {
    assert.match(text, /exception = '3-20270102'/);
    assert.ok(text.includes("in ('draft:toc.e1.n20:008', 'draft:toc.e1.t06:001', 'draft:toc.e1.t06:002', 'draft:toc.e1.t06:003', 'draft:toc.e1.t06:004', 'draft:toc.e1.t06:005', 'draft:toc.e1.t06:006', 'draft:toc.e1.t06:007', 'draft:toc.e1.t06:008', 'draft:toc.e1.t06:009', 'draft:toc.e1.t06:010', 'draft:toc.e1.t10:003', 'draft:toc.e1.t10:006', 'draft:toc.e2.n43:014')"));
    assert.match(text, /exception = '892-20270101'/);
  }
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});

// The owner's exception of 2027-01-02 for the 133 rewrites after the screen findings.
test('the 133 rewrites are named the same in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270102310000_question_owner_claude_pass_fix133.sql', import.meta.url), 'utf8');
  const named = text => text.match(/exception = '133-20270102'[^]*?in \(([^)]*)\)/)[1];
  assert.equal(named(sql).split(', ').length, 133);
  assert.equal(named(reviewState()), named(sql));
  for (const text of [sql, reviewState()]) assert.match(text, /exception = '3-20270102'/);
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});

// The owner's exception of 2027-01-02 for the 22 wording fixes.
test('the 22 wording fixes are named the same in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270102700000_question_owner_claude_pass_e22.sql', import.meta.url), 'utf8');
  const named = text => text.match(/exception = '22-20270102'[^]*?in \(([^)]*)\)/)[1];
  assert.equal(named(sql).split(', ').length, 22);
  assert.equal(named(reviewState()), named(sql));
  for (const text of [sql, reviewState()]) assert.match(text, /exception = '133-20270102'/);
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});

// The owner's exception of 2027-01-02 for the 43 fixes.
test('the 43 fixes are named the same in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270103000000_question_owner_claude_pass_43.sql', import.meta.url), 'utf8');
  const named = text => text.match(/exception = '43-20270102'[^]*?in \(([^)]*)\)/)[1];
  assert.equal(named(sql).split(', ').length, 43);
  assert.equal(named(reviewState()), named(sql));
  for (const text of [sql, reviewState()]) assert.match(text, /exception = '133-20270102'/);
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});

// The owner's exception of 2027-01-02 for the 14 text fixes.
test('the 14 text fixes are named the same in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270103400000_question_owner_claude_pass_textfix14.sql', import.meta.url), 'utf8');
  const named = text => text.match(/exception = 'textfix14-20270102'[^]*?in \(([^)]*)\)/)[1];
  assert.equal(named(sql).split(', ').length, 14);
  assert.equal(named(reviewState()), named(sql));
  for (const text of [sql, reviewState()]) assert.match(text, /exception = '133-20270102'/);
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});

// The owner's exception of 2027-01-02 for the 13 text fixes.
test('the 13 text fixes are named the same in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270103500000_question_owner_claude_pass_textfix13.sql', import.meta.url), 'utf8');
  const named = text => text.match(/exception = 'textfix13-20270102'[^]*?in \(([^)]*)\)/)[1];
  assert.equal(named(sql).split(', ').length, 13);
  assert.equal(named(reviewState()), named(sql));
  for (const text of [sql, reviewState()]) assert.match(text, /exception = '133-20270102'/);
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});

// The owner's exception of 2027-01-02 for the e2.n41:020 fix.
test('the e2.n41:020 fix is named the same in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270103900000_question_owner_claude_pass_n41020.sql', import.meta.url), 'utf8');
  const named = text => text.match(/exception = 'n41020-20270102'[^]*?in \(([^)]*)\)/)[1];
  assert.equal(named(sql).split(', ').length, 1);
  assert.equal(named(reviewState()), named(sql));
  for (const text of [sql, reviewState()]) assert.match(text, /exception = '133-20270102'/);
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});

// The owner's exception of 2027-01-02 for the e1.t03:010 fix.
test('the e1.t03:010 fix is named the same in both places', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270104000000_question_owner_claude_pass_t03010.sql', import.meta.url), 'utf8');
  const named = text => text.match(/exception = 't03010-20270102'[^]*?in \(([^)]*)\)/)[1];
  assert.equal(named(sql).split(', ').length, 1);
  assert.equal(named(reviewState()), named(sql));
  for (const text of [sql, reviewState()]) assert.match(text, /exception = '133-20270102'/);
  assert.match(sql, /not exists \(select 1 from current_version where result = 'fail'\) and \(/);
});
