import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const s=readFileSync(new URL('../account/screen.mjs',import.meta.url),'utf8');
const code=s.slice(s.indexOf('async function showAccount('),s.indexOf('async function',s.indexOf('async function showAccount(')+20));
async function offered(players){
  const items=[];
  const node=()=>({children:[],textContent:'',append(child){this.children.push(child);},addEventListener(){}});
  const list={replaceChildren(){items.length=0;},append(li){items.push(li.children[0]?.textContent??li.textContent);}};
  const context={currentAccount:null,byId:()=>list,document:{createElement:node},grades:[['e1','小学1年生']],show(){},renderParent(){},
    playableLearnerPlayer:p=>!p.delete_at,resumeLearnerPlayer:()=>undefined};
  await runInNewContext(code+';showAccount',context)({account:{},players},false);
  return items;
}
const player=(nickname,delete_at=null)=>({nickname,start_grade:'e1',relation:'child',state:'active',delete_at});
test('a player booked for deletion is not offered to play, and comes back when restored',async()=>{
  assert.deepEqual(await offered([player('はな'),player('ふみ','2027-02-01T00:00:00Z')]),['はな（小学1年生から） ▶']);
  assert.deepEqual(await offered([player('はな'),player('ふみ')]),['はな（小学1年生から） ▶','ふみ（小学1年生から） ▶']);
});
test('with only booked players the list says so instead of being empty',async()=>{
  const items=await offered([player('ふみ','2027-02-01T00:00:00Z')]);
  assert.equal(items.length,1);assert.match(items[0],/あそべる プレイヤーは いません/);
});
