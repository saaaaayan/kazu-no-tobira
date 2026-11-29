import {useEffect,useMemo,useState} from 'react';
import {worldIslands} from '../domain/worldCatalog';
import {stageProductionLabels,stageProductionOptions} from '../domain/stageProductionStatus';
import type {ProductionStage} from './StageProductionDashboard.web';
import {onlineGuestActivityFetch} from '../domain/onlineReview.web';

type AdminApi = <T>(path:string,body?:unknown,signal?:AbortSignal)=>Promise<T>;
type Props={api:AdminApi;online:boolean;onOpen:(section:'stages'|'questions'|'activity')=>void};
type Activity={summary:{guests:number;today_guests:number;today_accesses:number;today_starts:number}};
const panel={background:'#fff',border:'1px solid #cbd5e1',borderRadius:12,padding:18,margin:'14px 0'};
const grid={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,165px),1fr))',gap:10};
const btn={border:'1px solid #8495b3',borderRadius:8,background:'#f4f7fc',color:'#172846',minHeight:42,padding:'8px 14px',cursor:'pointer'};
const num=(n:number)=>n.toLocaleString('ja-JP');
const pct=(n:number,d:number)=>d>0?100*n/d:0;
const time=(s:string)=>new Date(s).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});
function Metric({label,value,sub}:{label:string;value:string;sub?:string}){
  return <div className="kazu-admin-metric" style={{background:'#f1f5fc',border:'1px solid #dce5f3',borderRadius:10,padding:14}}>
    <div style={{fontSize:13,color:'#465a79'}}>{label}</div>
    <strong style={{display:'block',fontSize:28,lineHeight:1.4,fontVariantNumeric:'tabular-nums'}}>{value}</strong>
    {sub&&<small style={{color:'#526382'}}>{sub}</small>}
  </div>;
}
function Progress({value,label}:{value:number;label:string}){
  return <div style={{display:'flex',alignItems:'center',gap:8}}>
    <progress aria-label={label} value={Math.min(100,Math.max(0,value))} max={100} style={{width:'100%',height:12,accentColor:'#376d9c'}}/>
    <small style={{minWidth:55,textAlign:'right'}}>{value.toFixed(1)}%</small>
  </div>;
}
export default function AdminOverview({api,online,onOpen}:Props){
  const [rows,setRows]=useState<ProductionStage[]>();
  const [activity,setActivity]=useState<Activity>();
  const [productionError,setProductionError]=useState('');
  const [activityError,setActivityError]=useState('');
  const [updated,setUpdated]=useState('');
  const [epoch,setEpoch]=useState(0);
  useEffect(()=>{
    const c=new AbortController();
    setRows(undefined);setActivity(undefined);setProductionError('');setActivityError('');setUpdated('');
    void api<ProductionStage[]>('stage-production',undefined,c.signal).then(data=>{
      if(!c.signal.aborted){setRows(data);setUpdated(new Date().toISOString());}
    }).catch(()=>{if(!c.signal.aborted)setProductionError('制作データを取得できませんでした。');});
    if(online)void onlineGuestActivityFetch(c.signal).then(async r=>{
      if(!r.ok)throw new Error('利用状況を取得できませんでした。');
      const data:Activity=await r.json();
      if(!c.signal.aborted)setActivity(data);
    }).catch(()=>{if(!c.signal.aborted)setActivityError('利用状況を取得できませんでした。');});
    return()=>c.abort();
  },[api,online,epoch]);
  const totals=useMemo(()=>{
    const source=rows??[];
    const sum=(items:ProductionStage[])=>items.reduce((a,r)=>({
      authored:a.authored+r.authored_count,registered:a.registered+r.registered_count,reviewed:a.reviewed+r.reviewed_count,
      target:a.target+(r.is_checkpoint?10:100),started:a.started+Number(r.authored_count>0),
      final:a.final+Number(['final_creator_reviewed','child_tested'].includes(r.status)),
      child:a.child+Number(r.status==='child_tested')
    }),{authored:0,registered:0,reviewed:0,target:0,started:0,final:0,child:0});
    return {all:sum(source),islands:worldIslands.map(i=>{const r=source.filter(x=>x.island_id===i.id);return {id:i.id,title:i.title,island:i.island,count:r.length,...sum(r)};}).filter(i=>i.count>0),
      statuses:stageProductionOptions.map(s=>({status:s,label:stageProductionLabels[s],count:source.filter(r=>r.status===s).length})),
      recent:source.filter(r=>r.authored_count>0&&r.updated_at).sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)).slice(0,6)};
  },[rows]);
  const a=totals.all;
  return <>
    <section style={{...panel,background:'#17354e',color:'#fff'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:12}}>
        <div><small style={{letterSpacing:'.12em',color:'#d1e1f0'}}>ADMIN OVERVIEW</small><h2 style={{margin:'4px 0'}}>開発・運営の全体概要</h2><p style={{margin:0,fontSize:13,color:'#d1e1f0'}}>教材の制作進捗とゲストの利用状況を確認できます。</p></div>
        <button type="button" style={btn} onClick={()=>setEpoch(v=>v+1)}>すべて更新</button>
      </div>{updated&&<p style={{fontSize:12,marginBottom:0}}>制作データ取得：{time(updated)}（日本時間）</p>}
    </section>
    <section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8}}><h2 style={{margin:'0 0 10px'}}>教材制作の進捗</h2><button type="button" style={btn} onClick={()=>onOpen('stages')}>ステージ管理を開く</button></div>
      {productionError?<p role="alert">{productionError}</p>:!rows?<p>読み込み中…</p>:<>
        <div style={grid}>
          <Metric label="制作済み（原稿含む）" value={num(a.authored)+'問'}/>
          <Metric label="DB登録済み" value={num(a.registered)+'問'} sub={'目標 '+num(a.target)+'問'}/>
          <Metric label="制作者確認済み" value={num(a.reviewed)+'問'}/>
          <Metric label="制作着手済み" value={num(a.started)+' / '+num(rows.length)} sub="ステージ・確認テスト"/>
          <Metric label="最終確認済み以上" value={num(a.final)+'件'}/>
          <Metric label="子供によるテスト済み" value={num(a.child)+'件'}/>
        </div>
        <h3>問題登録率（目標問題数に対して）</h3><Progress value={pct(a.registered,a.target)} label="DB登録率"/>
        <p style={{fontSize:12,color:'#526382'}}>目標は通常・EX・隠しステージ100問、確認テスト10問で集計。制作・登録・確認数は公開承認数ではありません。</p>
        <h3>制作段階の内訳</h3>
        {totals.statuses.map(s=><div key={s.status} style={{display:'grid',gridTemplateColumns:'minmax(125px,1fr) minmax(80px,1fr) 55px',alignItems:'center',gap:8,margin:'8px 0',fontSize:13}}><span>{s.label}</span><progress aria-label={s.label} value={s.count} max={Math.max(1,rows.length)} style={{width:'100%',accentColor:'#376d9c'}}/><strong style={{textAlign:'right'}}>{num(s.count)}</strong></div>)}
      </>}
    </section>
    {online&&<section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8}}><h2 style={{margin:'0 0 10px'}}>ゲスト利用状況</h2><button type="button" style={btn} onClick={()=>onOpen('activity')}>アクセス履歴を開く</button></div>
      {activityError?<p role="alert">{activityError}</p>:!activity?<p>読み込み中…</p>:<div style={grid}>
        <Metric label="ゲスト数（90日）" value={num(activity.summary.guests)}/>
        <Metric label="本日のゲスト数" value={num(activity.summary.today_guests)}/>
        <Metric label="本日のアクセス" value={num(activity.summary.today_accesses)}/>
        <Metric label="本日のプレイ開始" value={num(activity.summary.today_starts)}/>
      </div>}
      <p style={{fontSize:12,color:'#526382'}}>ゲスト数はブラウザID単位。記録対象外のアクセスは含まれません。日本時間で集計。</p>
    </section>}
    {rows&&<section style={panel}><h2 style={{marginTop:0}}>島・学年別の制作進捗</h2>
      <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:620,fontSize:13}}><thead><tr>{['学年・島','制作済み','DB登録','確認済み','最終確認','登録率'].map(t=><th key={t} style={{padding:8,textAlign:'left',background:'#edf2fa'}}>{t}</th>)}</tr></thead><tbody>{totals.islands.map(i=><tr key={i.id} style={{borderBottom:'1px solid #e2e8f0'}}><td style={{padding:8}}><strong>{i.title}</strong><div className="kazu-admin-island-name" style={{color:'#bfd0e5'}}>{i.island}</div></td><td>{num(i.authored)}</td><td>{num(i.registered)} / {num(i.target)}</td><td>{num(i.reviewed)}</td><td>{i.final} / {i.count}</td><td style={{minWidth:140}}><Progress value={pct(i.registered,i.target)} label={i.title+'登録率'}/></td></tr>)}</tbody></table></div>
    </section>}
    {rows&&<section style={panel}><h2 style={{marginTop:0}}>最近更新された制作ステージ</h2>
      {totals.recent.length?totals.recent.map(r=><div key={r.id} style={{borderBottom:'1px solid #e2e8f0',padding:'10px 0',display:'flex',justifyContent:'space-between',flexWrap:'wrap',gap:8}}><span><strong>{r.stage_title??r.id}</strong><br/><small>{r.id} ／ {stageProductionLabels[r.status]}</small></span><small>{time(r.updated_at)}</small></div>):<p>更新データがありません。</p>}
      <button type="button" style={{...btn,marginTop:12}} onClick={()=>onOpen('questions')}>全問題の検索・審査へ</button>
    </section>}
  </>;
}
