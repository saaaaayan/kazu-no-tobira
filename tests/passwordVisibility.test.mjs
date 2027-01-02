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
 const fields=Array.from({length:14},(_,i)=>{
  const label={textContent:'パスワード'+i,after(wrapper){this.wrapper=wrapper;}};
  return {...element('input'),type:i>=9?'text':'password',dataset:i>=9?{pin:'true'}:{},value:'example'+i,closest:()=>label};
 });
 const document={
  hidden:false,listeners:{},querySelectorAll:()=>fields,createElement:element,createElementNS:(_,tag)=>element(tag),
  contains:()=>true,addEventListener(k,fn){this.listeners[k]=fn;}
 };
 const result=runInNewContext('let busy=false;'+code+';({visibilityControls,pinDisplays,pinDigits,resetPasswords,setBusy:v=>busy=v})',{document});
 const first=result.visibilityControls.get(fields[0]),second=result.visibilityControls.get(fields[1]);
 assert.equal(result.visibilityControls.size,14);
 const secret=result.visibilityControls.get(fields[9]);
 assert.equal(result.pinDisplays.get(fields[9]).length,4);
 fields[9].value='０123';fields[9].listeners.input();
 assert.equal(fields[9].value,'0123');
 assert.equal(result.pinDisplays.get(fields[9]).map(c=>c.textContent).join(''),'●●●●');
 assert.equal(secret.button.attributes['aria-pressed'],'false');
 secret.button.listeners.click();assert.equal(fields[9].type,'text');
 assert.equal(fields[10].type,'text');assert.equal(fields[10].dataset.pinVisible,'false');assert.equal(fields[9].value,'0123');
 assert.equal(result.pinDisplays.get(fields[9]).map(c=>c.textContent).join(''),'0123');
 secret.button.listeners.click();assert.equal(fields[9].type,'text');assert.equal(fields[9].dataset.pinVisible,'false');assert.equal(result.pinDisplays.get(fields[9]).map(c=>c.textContent).join(''),'●●●●');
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
 assert.ok(fields.slice(0,9).every(f=>f.type==='password'));
 assert.ok(fields.slice(9).every(f=>f.type==='text'&&f.dataset.pinVisible==='false'));
 result.setBusy(true);first.button.listeners.click();
 assert.equal(fields[0].type,'password');
 result.setBusy(false);first.button.listeners.click();second.button.listeners.click();
 result.resetPasswords({contains:f=>f===fields[0]});
 assert.equal(fields[0].type,'password');assert.equal(fields[0].value,'');
 assert.equal(fields[1].type,'text');assert.equal(fields[1].value,'example1');
 result.resetPasswords();
 assert.ok(fields.slice(0,9).every(f=>f.type==='password'&&f.value===''));
 assert.ok(fields.slice(9).every(f=>f.type==='text'&&f.dataset.pinVisible==='false'&&f.value===''));
 assert.ok(result.pinDisplays.get(fields[9]).every(c=>c.textContent===''));
 assert.equal(result.pinDigits('１２-３４５'),'1234');
 assert.match(source,/const fields=new FormData\(form\);[\s\S]*?resetPasswords\(form\);/);
 assert.match(source,/function show\(id,message=''\)\{\s*resetPasswords\(\)/);
 const html=read('account/index.html');
 assert.equal((html.match(/type="password"/g)||[]).length,15);
 const pins=html.match(/<input[^>]+data-pin="true"[^>]*>/g);
 assert.equal(pins.length,3);
 for(const field of pins){
   assert.match(field,/type="text"/);
   assert.match(field,/autocomplete="off"/);
   assert.match(field,/inputmode="numeric" pattern="\[0-9\]\{4\}" minlength="4" maxlength="4" required/);
   assert.doesNotMatch(field,/type="password"|autocomplete="(?:new-password|current-password)"/);
 }
 assert.match(html,/<form id="pin-entry-form" autocomplete="off">/);
 assert.match(html,/<form id="player-pin-form" autocomplete="off">/);
 assert.match(html,/name="password" type="password" required autocomplete="current-password"/);
 const css=read('account/account.css');
 assert.match(css,/\.password-field\{position:relative;display:block;min-height:48px/);
 assert.match(css,/\.password-field input\{display:block;width:calc\(100% - 48px\)/);
 assert.match(css,/\.password-field \.password-visibility\{position:absolute;right:2px;top:50%;transform:translateY\(-50%\)/);
 assert.doesNotMatch(css,/\.password-field\{[^}]*grid-template-columns/);
});

test('four completed digits submit once through the existing validation flow, never while busy or hidden',()=>{
 const source=read('account/screen.mjs'),html=read('account/index.html'),css=read('account/account.css');
 const input={value:''};let count=0;const panel={hidden:false};const form={querySelector:()=>input,requestSubmit:()=>{count++;}};
 const code=source.slice(source.indexOf('function submitCompletedPin('),source.indexOf("byId('pin-entry-form').querySelector('input').addEventListener('input',()=>{\n  byId('pin-entry-error')"));
 const f=runInNewContext('let busy=false;'+code+';({submitCompletedPin,setBusy:v=>busy=v})',{byId:()=>panel});
 for(const value of ['','0','01','012','abcd','01234']){input.value=value;f.submitCompletedPin(form);}
 assert.equal(count,0);
 input.value='0123';f.submitCompletedPin(form);assert.equal(count,1);
 f.setBusy(true);f.submitCompletedPin(form);assert.equal(count,1);
 f.setBusy(false);panel.hidden=true;f.submitCompletedPin(form);assert.equal(count,1);
 assert.match(source,/submitCompletedPin\(byId\('pin-entry-form'\)\)/);
 const prompt=html.slice(html.indexOf('<section id="pin-entry"'),html.indexOf('<section id="parent-auth"'));
 assert.doesNotMatch(prompt,/type="submit"/);
 assert.match(css,/\.pin-cells\{[^}]*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});
