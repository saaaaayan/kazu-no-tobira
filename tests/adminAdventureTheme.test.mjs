import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('adventure theme is scoped to administrator shell, preserving actual game preview',()=>{
 const a=src('../src/components/ServerQuestionReview.web.tsx');
 assert.match(a,/kazu-admin-shell kazu-admin-dark-panels/);
 assert.match(a,/return <main style=\{pageStyle\}>\s*<h1>子ども向け画面のプレビュー/);
 assert.match(a,/aria-current=\{section===/);
 assert.match(a,/assets\/euler-math-title\.png/);
 const t=src('../src/components/adminAdventureTheme.ts');
 assert.match(t,/\.kazu-admin-shell nav button\[aria-current="page"\]/);
 assert.match(t,/max-width:640px/);
 assert.match(t,/kazu-admin-review/);
});
