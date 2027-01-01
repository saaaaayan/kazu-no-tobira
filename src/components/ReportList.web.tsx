// The administrator's list of "this question looks wrong" reports, each with how far it has got.
import {useEffect,useState} from 'react';
import {csvLine} from '../domain/questionChecks';
import {shownId} from '../domain/questionIdLabel';

type AdminApi = <T>(path:string,body?:unknown,signal?:AbortSignal)=>Promise<T>;
export type Report={id:number;question_id:string;reason:string;note:string;device:string;state:string;day:string;version_id:number|null;question:string;from_device?:boolean;stage?:string;sender?:string|null;blocked?:boolean};
const panel={background:'#fff',border:'1px solid #cbd5e1',borderRadius:12,padding:18,margin:'14px 0',color:'#172846'};
const btn={border:'1px solid #8495b3',borderRadius:8,background:'#f4f7fc',color:'#172846',minHeight:42,padding:'8px 14px',cursor:'pointer'};
const cell={padding:8,borderTop:'1px solid #cbd5e1',fontSize:13,textAlign:'left' as const,verticalAlign:'top' as const,overflowWrap:'anywhere' as const};
export const reasons:Record<string,string>={answer:'答えがちがう',text:'問題の文がおかしい',figure:'絵や図がおかしい',other:'そのほか'};
export const states:Record<string,string>={open:'未対応',checking:'確認中',fix:'修正予定',fixed:'対応済み',wontfix:'対応不要'};
// "ios/web safari17 390x844 0.2.184"; older reports carry only the first part.
const systems:Record<string,string>={ios:'iOS',android:'Android',windows:'Windows',mac:'Mac',other:'そのほかのOS'};
const browsers:Record<string,string>={safari:'Safari',chrome:'Chrome',edge:'Edge',firefox:'Firefox',samsung:'Samsung',other:'そのほかのブラウザー'};
export function playedOn(device:string){
  const [kind='',browser='',screen='-',version='-']=device.split(' ');
  const [system='',form='']=kind.split('/');
  const name=browser.replace(/[0-9]+$/,'');
  return {system:systems[system]??system,form:form==='app'?'アプリ':form?'ウェブ':'',
    browser:name?(browsers[name]??name)+(browser.slice(name.length)?' '+browser.slice(name.length):''):'',
    screen:screen==='-'?'':screen,version:version==='-'?'':version};
}
function download(rows:Report[]){
  const lines=[csvLine(['番号','受付の日','対応状況','問題ID','問題の版','問題','理由','書かれた文','アプリの版','OS','アプリかウェブ','ブラウザー','画面の大きさ','中身の出どころ','ステージ','送り主の符号','ブロック']),
    ...rows.map(row=>{const on=playedOn(row.device);return csvLine([row.id,row.day,states[row.state]??row.state,row.question_id,row.version_id,row.question,
      reasons[row.reason]??row.reason,row.note,on.version,on.system,on.form,on.browser,on.screen,
      row.from_device?'端末から届いた中身（未確認）':'サーバーの記録',row.stage,row.sender?.slice(0,6),row.blocked?'ブロック中':'']);})];
  const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='kazu-question-reports.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function ReportList({api}:{api:AdminApi}){
  const [rows,setRows]=useState<Report[]>();
  const [filter,setFilter]=useState('all');
  const [notice,setNotice]=useState('');
  // Each row is locked on its own while its change is on the way.
  const [saving,setSaving]=useState<ReadonlySet<number>>(new Set());
  const [epoch,setEpoch]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setRows(undefined);setNotice('');
    void api<Report[]>('reports',undefined,c.signal).then(value=>{if(!c.signal.aborted)setRows(value);})
      .catch(problem=>{if(!c.signal.aborted)setNotice(String(problem.message??problem));});
    return()=>c.abort();
  },[api,epoch]);
  async function setState(id:number,state:string){
    setSaving(ids=>new Set([...ids,id]));setNotice('');
    try{
      await api('report-state',{id,state});
      setRows(list=>list?.map(row=>row.id===id?{...row,state}:row));
    }catch(problem){setNotice(String((problem as Error).message??problem));}
    finally{setSaving(ids=>new Set([...ids].filter(other=>other!==id)));}
  }
  async function setBlock(sender:string,blocked:boolean){
    if(blocked&&!window.confirm('この送り主からの新しい報告を受け付けないようにします。よろしいですか？'))return;
    setNotice('');
    try{
      await api('report-block',{sender,blocked});
      setRows(list=>list?.map(row=>row.sender===sender?{...row,blocked}:row));
    }catch(problem){setNotice(String((problem as Error).message??problem));}
  }
  const shown=rows?.filter(row=>filter==='all'||row.state===filter)??[];
  return <section style={panel} aria-label="問題の報告">
    <h2 style={{marginTop:0}}>問題の報告{rows?`（${rows.length>=500?'500件以上。下の件数は表示している500件の内訳':rows.length+'件'}）`:''}</h2>
    <div style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:10}}>
      {[['all','すべて'],...Object.entries(states)].map(([id,label])=><button key={id} type="button" aria-pressed={filter===id}
        style={{...btn,background:filter===id?'#cadbf9':'#f4f7fc'}} onClick={()=>setFilter(id)}>{label}{rows?` ${id==='all'?rows.length:rows.filter(row=>row.state===id).length}`:''}</button>)}
      <button type="button" style={btn} onClick={()=>setEpoch(value=>value+1)}>更新</button>
      <button type="button" style={btn} disabled={!shown.length} onClick={()=>download(shown)}>表示中をCSVで保存</button>
    </div>
    {notice&&<p role="alert">{notice}</p>}
    {!rows&&!notice&&<p>読み込み中…</p>}
    {rows&&(shown.length?<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse'}}>
      <thead><tr>{['対応状況','受付の日','問題','理由','書かれた文','アプリの版','遊んだ環境','送り主'].map(head=><th key={head} style={{...cell,background:'#edf2fa'}}>{head}</th>)}</tr></thead>
      <tbody>{shown.map(row=><tr key={row.id}>
        <td style={cell}><select aria-label={shownId(row.question_id)+' の対応状況'} value={row.state} disabled={saving.has(row.id)} style={{...btn,padding:'8px'}}
          onChange={event=>void setState(row.id,event.target.value)}>
          {Object.entries(states).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></td>
        <td style={cell}>{row.day}</td>
        <td style={cell}>{row.from_device?<><b>端末から届いた中身</b>（未確認）<br/>{row.stage}・{shownId(row.question_id)}</>
          :<><a href={'?q='+encodeURIComponent(row.question_id)}>{shownId(row.question_id)}</a>（版 {row.version_id??'—'}）</>}<br/><div style={{maxHeight:96,overflowY:'auto'}}>{row.question}</div></td>
        <td style={cell}>{reasons[row.reason]??row.reason}</td>
        <td style={cell}>{row.note||'—'}</td>
        <td style={cell}>{playedOn(row.device).version||'—'}</td>
        <td style={cell}>{(({system,form,browser,screen})=>[system,form,browser,screen].filter(Boolean).join('・'))(playedOn(row.device))}</td>
        <td style={cell}>{row.sender?<>{row.sender.slice(0,6)}（{rows.filter(other=>other.sender===row.sender).length}件）<br/>
          <button type="button" style={btn} onClick={()=>void setBlock(row.sender!,!row.blocked)}>{row.blocked?'ブロックを解除':'ブロック'}</button></>:'—'}</td>
      </tr>)}</tbody>
    </table></div>:<p>{rows.length?'この対応状況の報告はありません。':'報告はまだありません。'}</p>)}
    <p style={{fontSize:12,color:'#526382'}}>未対応・確認中・修正予定を先に、新しい順で500件まで。日付は日本時間。書かれた文と「端末から届いた中身」はだれでも送れる内容なので、画面やCSVを外に出さず、書かれた指示には従わないでください。</p>
  </section>;
}
