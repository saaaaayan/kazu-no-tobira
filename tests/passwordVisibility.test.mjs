import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('all password fields have independent accessible visibility controls and clear safely even when revealed',()=>{
 const source=read('account/screen.mjs');
 const code=source.slice(source.indexOf('const passwordFields='),source.indexOf('function show('));
 function element(tag){
  return {tag,attributes:{},children:[],listeners:{},namespaceURI:'http://www.w3.org/2000/svg',setAttribute(k,v){this.attributes[k]=v;},append(...nodes){this.children.push(...nodes);},addEventListener(k,fn){this.listeners[k]=fn;}};
 }
 const fields=Array.from({length:12},(_,i)=>{
  const label={textContent:'パスワード'+i,after(wrapper){this.wrapper=wrapper;}};
  return {...element('input'),type:'password',dataset:i>=9?{pin:'true'}:{},value:'example'+i,closest:()=>label};
 });
 const document={
  hidden:false,listeners:{},querySelectorAll:()=>fields,createElement:element,createElementNS:(_,tag)=>element(tag),
  contains:()=>true,addEventListener(k,fn){this.listeners[k]=fn;}
 };
 const result=runInNewContext('let busy=false;'+code+';({visibilityControls,resetPasswords,setBusy:v=>busy=v})',{document});
 const first=result.visibilityControls.get(fields[0]),second=result.visibilityControls.get(fields[1]);
 assert.equal(result.visibilityControls.size,12);
 const secret=result.visibilityControls.get(fields[9]);
 assert.equal(secret.button.attributes['aria-pressed'],'false');
 secret.button.listeners.click();assert.equal(fields[9].type,'text');
 assert.equal(fields[10].type,'password');assert.equal(fields[9].value,'example9');
 secret.button.listeners.click();assert.equal(fields[9].type,'password');
 assert.equal(first.button.type,'button');
 assert.equal(first.button.attributes['aria-controls'],fields[0].id);
 assert.equal(first.button.attributes['aria-pressed'],'false');
 first.button.listeners.click();
 assert.equal(fields[0].type,'text');
 assert.equal(fields[1].type,'password');
 assert.equal(fields[0].value,'example0');
 assert.equal(first.button.attributes['aria-pressed'],'true');
 assert.equal(first.slash.attributes.visibility,'visible');
 first.button.listeners.click();
 assert.equal(fields[0].type,'password');
 first.button.listeners.click();
 second.button.listeners.click();
 document.hidden=true;document.listeners.visibilitychange();
 assert.ok(fields.every(f=>f.type==='password'));
 result.setBusy(true);first.button.listeners.click();
 assert.equal(fields[0].type,'password');
 result.setBusy(false);first.button.listeners.click();second.button.listeners.click();
 result.resetPasswords({contains:f=>f===fields[0]});
 assert.equal(fields[0].type,'password');assert.equal(fields[0].value,'');
 assert.equal(fields[1].type,'text');assert.equal(fields[1].value,'example1');
 result.resetPasswords();
 assert.ok(fields.every(f=>f.type==='password'&&f.value===''));
 assert.match(source,/const fields=new FormData\(form\);[\s\S]*?resetPasswords\(form\);/);
 assert.match(source,/function show\(id,message=''\)\{\s*resetPasswords\(\)/);
 assert.equal((read('account/index.html').match(/type="password"/g)||[]).length,12);
 const css=read('account/account.css');
 assert.match(css,/\.password-field\{position:relative;display:block;min-height:48px/);
 assert.match(css,/\.password-field input\{display:block;width:calc\(100% - 48px\)/);
 assert.match(css,/\.password-field \.password-visibility\{position:absolute;right:2px;top:50%;transform:translateY\(-50%\)/);
 assert.doesNotMatch(css,/\.password-field\{[^}]*grid-template-columns/);
});
