import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const luminance=hex=>{const rgb=hex.match(/.{2}/g).map(s=>parseInt(s,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;};
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
test('nested review panels use dark ink on paper independently of nesting depth',()=>{
 const a=read('../src/components/ServerQuestionReview.web.tsx');
 const t=read('../src/components/adminAdventureTheme.ts');
 for(const label of ['検索結果','審査の保存','教材レビュー','ステージ別の制作状況'])assert.ok(a.includes('className="kazu-admin-paper" style={panel} aria-label="'+label+'"'));
 assert.match(t,/\.kazu-admin-review \.kazu-admin-paper \{/);
 assert.ok(a.includes("className=\"kazu-admin-review-badge\""));
 assert.ok(a.includes("className=\"kazu-admin-question-link\""));
 for(const [fg,bg] of [['172846','f9fbff'],['344862','f9fbff'],['172846','e2e8f0'],['172846','fff0bc'],['172846','dbeafe'],['172846','d1fae5'],['172846','fee2e2'],['172846','edf3fb'],['46566b','e1e6ed'],['bfd0e5','102d4d']])assert.ok(contrast(fg,bg)>=4.5,fg+' on '+bg);
});
