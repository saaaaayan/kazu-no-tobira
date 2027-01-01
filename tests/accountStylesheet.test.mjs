import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const screen=readFileSync('account/screen.mjs','utf8').replaceAll('\r\n','\n');
const source=screen.slice(screen.indexOf('function mendStylesheet'),screen.indexOf('mendStylesheet();\n'));

// `answers` is how many rules each request for the sheet ends up with.
function page(answers){
  const asked=[],waits=[];
  const make=rules=>({sheet:rules?{cssRules:{length:rules}}:null,replaceWith(next){link=next;asked.push(next.href);
    const got=answers.shift()??0;next.sheet=got?{cssRules:{length:got}}:null;(got?next.onload:next.onerror)();}});
  let link=make(answers.shift());
  const document={querySelector:()=>link,createElement:()=>make(0)};
  new Function('document','setTimeout',source+'mendStylesheet();')(document,(run,wait)=>{waits.push(wait);run();});
  return {asked,waits};
}

test('a sheet that arrived is left alone',()=>{
  assert.deepEqual(page([191]).asked,[]);
});
test('a missed sheet is asked for again until it arrives',()=>{
  const {asked,waits}=page([0,0,191]);
  assert.equal(asked.length,2);
  assert.deepEqual(waits,[0,2000]);
  for(const href of asked)assert.match(href,/^\.\/account\.css\?retry=\d+$/);
});
test('it gives up after three more requests',()=>{
  assert.deepEqual(page([0,0,0,0]).waits,[0,2000,8000]);
});
