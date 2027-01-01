import {shownId} from '../domain/questionIdLabel';
import {useEffect,useMemo,useState} from 'react';
import {worldIslands} from '../domain/worldCatalog';
import {overviewByGrade,type DeviceStates,type GradeSummary,type Progress} from '../domain/questionChecks';
import {onlineGuestActivityFetch} from '../domain/onlineReview.web';
import {reasons,states as reportStates,type Report} from './ReportList.web';

type AdminApi = <T>(path:string,body?:unknown,signal?:AbortSignal)=>Promise<T>;
type Props={api:AdminApi;online:boolean;onOpen:(section:'check'|'activity'|'reports')=>void};
type Activity={summary:{guests:number;today_guests:number;today_accesses:number;today_starts:number}};
type Stage={id:string;island:string;registered:number};
const panel={background:'#fff',border:'1px solid #cbd5e1',borderRadius:12,padding:18,margin:'14px 0'};
const grid={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,165px),1fr))',gap:10};
const btn={border:'1px solid #8495b3',borderRadius:8,background:'#f4f7fc',color:'#172846',minHeight:42,padding:'8px 14px',cursor:'pointer'};
const num=(n:number)=>n.toLocaleString('ja-JP');
const cell={padding:8,textAlign:'right' as const,fontVariantNumeric:'tabular-nums' as const};
function Metric({label,value,sub}:{label:string;value:string;sub?:string}){
  return <div className="kazu-admin-metric" style={{background:'#f1f5fc',border:'1px solid #dce5f3',borderRadius:10,padding:14}}>
    <div style={{fontSize:13,color:'#465a79'}}>{label}</div>
    <strong style={{display:'block',fontSize:28,lineHeight:1.4,fontVariantNumeric:'tabular-nums'}}>{value}</strong>
    {sub&&<small style={{color:'#526382'}}>{sub}</small>}
  </div>;
}
const head={padding:'6px 8px',whiteSpace:'nowrap' as const,background:'#edf2fa',color:'#172846'};
const columns:[string,(g:GradeSummary)=>number][]=[
  ['問題数',g=>g.questions],['未審査',g=>g.content.none],['審査中',g=>g.content.reviewing],['不合格',g=>g.content.fail],
  ['合格',g=>g.content.pass],['OK',g=>g.aiScreen.ok],['要修正',g=>g.aiScreen.fix],['OK',g=>g.owner.pc.ok],['直し',g=>g.owner.pc.fix],['未確認',g=>g.owner.pc.none],
  ['OK',g=>g.owner.phone.ok],['直し',g=>g.owner.phone.fix],['未確認',g=>g.owner.phone.none],
];
export default function AdminOverview({api,online,onOpen}:Props){
  const [rows,setRows]=useState<Progress[]>();
  const [states,setStates]=useState<Record<string,DeviceStates>>({});
  const [stages,setStages]=useState<Stage[]>([]);
  const [activity,setActivity]=useState<Activity>();
  const [error,setError]=useState('');
  const [activityError,setActivityError]=useState('');
  const [updated,setUpdated]=useState('');
  const [epoch,setEpoch]=useState(0);
  const [reports,setReports]=useState<Report[]>();
  const [reportError,setReportError]=useState('');
  useEffect(()=>{
    const c=new AbortController();
    setRows(undefined);setActivity(undefined);setError('');setActivityError('');setUpdated('');setReports(undefined);setReportError('');
    if(online)void api<Report[]>('reports',undefined,c.signal).then(value=>{if(!c.signal.aborted)setReports(value);})
      .catch(()=>{if(!c.signal.aborted)setReportError('問題の報告を取得できませんでした。');});
    void Promise.all([api<Progress[]>('progress',undefined,c.signal),api<{states:Record<string,DeviceStates>}>('owner-check?all=1',undefined,c.signal),
      api<Stage[]>('stages',undefined,c.signal)]).then(([progress,records,list])=>{
      if(c.signal.aborted)return;
      setRows(progress);setStates(records.states);setStages(list);setUpdated(new Date().toISOString());
    }).catch(()=>{if(!c.signal.aborted)setError('問題の記録を取得できませんでした。');});
    if(online)void onlineGuestActivityFetch(c.signal).then(async r=>{
      if(!r.ok)throw new Error('利用状況を取得できませんでした。');
      const data:Activity=await r.json();
      if(!c.signal.aborted)setActivity(data);
    }).catch(()=>{if(!c.signal.aborted)setActivityError('利用状況を取得できませんでした。');});
    return()=>c.abort();
  },[api,online,epoch]);
  const summary=useMemo(()=>overviewByGrade(rows??[],states,stages),[rows,states,stages]);
  const total=summary.total;
  const islandName=(id:string)=>worldIslands.find(island=>island.id===id)?.title??id;
  return <>
    <section style={{...panel,background:'#17354e',color:'#fff'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:12}}>
        <div><h2 style={{margin:'4px 0'}}>全体概要</h2><p style={{margin:0,fontSize:13,color:'#d1e1f0'}}>数は、この環境のデータベースの記録から計算しています。</p></div>
        <button type="button" style={btn} onClick={()=>setEpoch(v=>v+1)}>すべて更新</button>
      </div>{updated&&<p style={{fontSize:12,marginBottom:0}}>{new Date(updated).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}（日本時間）に取得</p>}
    </section>
    {online&&<section style={panel} aria-label="問題の報告">
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8}}><h2 style={{margin:'0 0 10px'}}>問題の報告{reports?`（${reports.length>=500?'500件以上':num(reports.length)+'件'}）`:''}</h2><button type="button" style={btn} onClick={()=>onOpen('reports')}>すべての報告を開く</button></div>
      {reportError?<p role="alert">{reportError}</p>:!reports?<p>読み込み中…</p>:!reports.length?<p>報告はまだありません。</p>:
        <><p style={{margin:'0 0 8px'}}>{Object.entries(reportStates).map(([id,label])=>label+' '+num(reports.filter(row=>row.state===id).length)+'件').join('、')}</p>
        <ul style={{margin:0,paddingLeft:18,fontSize:13,lineHeight:1.7,overflowWrap:'anywhere'}}>{reports.slice(0,5).map(row=>
          <li key={row.id}>［{reportStates[row.state]??row.state}］{row.day}　{row.from_device?<span>{shownId(row.question_id)}（端末から）</span>:<a href={'?q='+encodeURIComponent(row.question_id)}>{shownId(row.question_id)}</a>}　{reasons[row.reason]??row.reason}{row.note?'：'+row.note:''}</li>)}</ul></>}
      <p style={{fontSize:12,color:'#526382',marginBottom:0}}>遊んでいる人が「もんだいが おかしい？」で送ったもの。対応が終わっていないものから、新しい順に5件まで。</p>
    </section>}
    <section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8}}><h2 style={{margin:'0 0 10px'}}>問題の制作状況</h2><button type="button" style={btn} onClick={()=>onOpen('check')}>問題制作・確認を開く</button></div>
      {error?<p role="alert">{error}</p>:!rows?<p>読み込み中…</p>:<>
        <div style={grid}>
          <Metric label="問題数" value={num(total.questions)+'問'}/>
          <Metric label="問題がある地点" value={num(total.filled)+' / '+num(total.stages)}/>
          <Metric label="AI内容検証 合格" value={num(total.content.pass)+'問'} sub={'不合格 '+num(total.content.fail)+'問、審査中 '+num(total.content.reviewing)+'問'}/>
          <Metric label="AI画面検証 OK" value={num(total.aiScreen.ok)+'問'} sub={'要修正 '+num(total.aiScreen.fix)+'問'}/>
          {(['pc','phone'] as const).map(device=><Metric key={device} label={'本人検証 '+(device==='pc'?'PC':'スマホ')+' OK'} value={num(total.owner[device].ok)+'問'} sub={'直し '+num(total.owner[device].fix)+'問、未確認 '+num(total.owner[device].none)+'問'}/>)}
        </div>
        <h3>段階ごとの問題数</h3>
        <p>{total.stageCounts.map(([label,count])=>label+' '+num(count)+'問').join('、')||'問題はありません。'}</p>
        <h3>学年・島ごと</h3>
        <div className="kazu-sticky-table"><table style={{width:'100%',borderCollapse:'collapse',minWidth:960,fontSize:13}}>
          <thead>
            <tr>{([['学年・島',1,2],['問題がある地点',1,2],['問題数',1,2],['AI内容検証',4,1],['AI画面検証',2,1],['本人検証 PC',3,1],['本人検証 スマホ',3,1]] as const).map(([t,cols,rows],i)=>
              <th key={t} colSpan={cols} rowSpan={rows} style={{...head,textAlign:i===0?'left':cols>1?'center':'right'}}>{t}</th>)}</tr>
            <tr>{columns.slice(1).map(([label],i)=><th key={i} style={{...head,textAlign:'right'}}>{label}</th>)}</tr>
          </thead>
          <tbody>{summary.grades.map(g=><tr key={g.id} style={{borderBottom:'1px solid #e2e8f0'}}>
            <td style={{padding:8}}><strong>{islandName(g.id)}</strong></td><td style={cell}>{num(g.filled)} / {num(g.stages)}</td>
            {columns.map(([,value],i)=><td key={i} style={cell}>{num(value(g))}</td>)}</tr>)}</tbody>
        </table></div>
        <p style={{fontSize:12,color:'#526382'}}>直した問題は、本人検証が未確認に戻ります。本番に公開しているかは、ここでは分かりません。</p>
      </>}
    </section>
    {online&&<section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8}}><h2 style={{margin:'0 0 10px'}}>ゲスト利用状況</h2><button type="button" style={btn} onClick={()=>onOpen('activity')}>利用者情報・利用履歴を開く</button></div>
      {activityError?<p role="alert">{activityError}</p>:!activity?<p>読み込み中…</p>:<div style={grid}>
        <Metric label="ゲスト数（90日）" value={num(activity.summary.guests)}/>
        <Metric label="本日のゲスト数" value={num(activity.summary.today_guests)}/>
        <Metric label="本日のアクセス" value={num(activity.summary.today_accesses)}/>
        <Metric label="本日のプレイ開始" value={num(activity.summary.today_starts)}/>
      </div>}
      <p style={{fontSize:12,color:'#526382'}}>ゲスト数はブラウザID単位。記録対象外のアクセスは含まれません。日本時間で集計。</p>
    </section>}
  </>;
}
