import {useEffect,useState} from 'react';
import {stageDisplayTitle} from '../domain/stageStructure';
import {allWorldStages,gradeDefinitions} from '../domain/worldCatalog';
import AdminFold from './AdminFold.web';
import OwnerDevicePanel,{type CheckPlayer} from './OwnerDevicePanel.web';

type AdminApi = <T>(path:string,body?:unknown,signal?:AbortSignal)=>Promise<T>;
type Learner={player_id:string|null;email:string;nickname:string|null;grade:string|null;
  registered_at:string;last_played_at:string|null;all_open?:boolean;question_check?:boolean;deleted_at?:string|null};
type Detail=Learner&{player_id:string;start_grade:string;slot:number;membership:string;account_registered_at:string;pin_set:boolean;
  progress:{stage_id:string;best_correct:number;perfect:boolean;updated_at:string}[]};
const panel={background:'#fff',border:'1px solid #cbd5e1',borderRadius:12,padding:18,margin:'14px 0',color:'#172846'};
const btn={border:'1px solid #8495b3',borderRadius:8,background:'#f4f7fc',color:'#172846',minHeight:42,padding:'8px 14px',cursor:'pointer'};
const cell={padding:8,borderTop:'1px solid #cbd5e1',fontSize:13,textAlign:'left' as const};
const when=(value:string|null)=>value?new Date(value).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'—';
// Said in words as well as in grey.
const removed=(value:string)=>'削除済み（'+new Date(value).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric'})+'）';
const grey={filter:'grayscale(1)',opacity:0.55};
const otherGrades:Record<string,string>={preschool:'幼児',adult:'大人',other:'その他',graduated:'高校卒業'};
const gradeName=(id:string|null)=>id?gradeDefinitions.find(item=>item.id===id)?.title??otherGrades[id]??id:'—';
const stageName=(id:string)=>{const stage=allWorldStages.find(item=>item.id===id);return stage?stageDisplayTitle(stage):id;};
function Table({head,rows}:{head:string[];rows:{key:string;muted?:boolean;cells:React.ReactNode[]}[]}){
  return <div className="kazu-sticky-table"><table style={{width:'100%',borderCollapse:'collapse'}}>
    <thead><tr>{head.map(label=><th key={label} style={{...cell,background:'#edf2fa',color:'#172846'}}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(row=><tr key={row.key} style={row.muted?grey:undefined}>{row.cells.map((value,i)=><td key={i} style={cell}>{value}</td>)}</tr>)}</tbody>
  </table></div>;
}
export default function LearnerList({api}:{api:AdminApi}){
  const [rows,setRows]=useState<Learner[]>();
  const [selected,setSelected]=useState<string>();
  const [detail,setDetail]=useState<Detail>();
  const [notice,setNotice]=useState('');
  const [epoch,setEpoch]=useState(0);
  const [saving,setSaving]=useState(false);
  // The server checks the administrator again; a player cannot set this for themselves.
  async function setAllOpen(player:Detail,wanted:boolean){
    if(!window.confirm(player.nickname+' さん（'+player.email+'）を、'+(wanted?'全部開いて遊べるようにしますか？':'ふつうの順番どおりに戻しますか？')))return;
    setSaving(true);setNotice('');
    try{await api('learner-all-open',{player_id:player.player_id,all_open:wanted});setEpoch(value=>value+1);}
    catch(problem){setNotice(String((problem as Error).message??problem));}
    finally{setSaving(false);}
  }
  async function setQuestionCheck(player:CheckPlayer,wanted:boolean){
    if(!window.confirm(player.nickname+' さん（'+player.email+'）が遊んで答えた問題を、'+(wanted?'本人の確認OKにしますか？本人が問題の確認に使うプレイヤーだけにしてください。':'本人の確認にしないように戻しますか？')))return;
    const forget=!wanted&&window.confirm('このプレイヤーの遊びで付いた「OK（遊び）」も取り消しますか？\n使うのをやめるだけなら「キャンセル」（残します）。間違えて指定していたなら「OK」（取り消します）。');
    setSaving(true);setNotice('');
    try{await api('learner-question-check',{player_id:player.player_id,question_check:wanted,forget});setEpoch(value=>value+1);}
    catch(problem){setNotice(String((problem as Error).message??problem));}
    finally{setSaving(false);}
  }
  useEffect(()=>{
    const c=new AbortController();setRows(undefined);setNotice('');
    void api<Learner[]>('learners',undefined,c.signal).then(value=>{if(!c.signal.aborted)setRows(value);})
      .catch(problem=>{if(!c.signal.aborted)setNotice(String(problem.message??problem));});
    return()=>c.abort();
  },[api,epoch]);
  useEffect(()=>{
    setDetail(undefined);
    if(!selected)return;
    const c=new AbortController();
    void api<Detail>('learner?id='+encodeURIComponent(selected),undefined,c.signal).then(value=>{if(!c.signal.aborted)setDetail(value);})
      .catch(problem=>{if(!c.signal.aborted)setNotice(String(problem.message??problem));});
    return()=>c.abort();
  },[api,selected,epoch]);
  return <>
    <AdminFold id="learners" title="登録した利用者" label="登録した利用者" style={panel}
      summary={rows?`利用中${rows.filter(row=>!row.deleted_at).length}件・削除済み${rows.filter(row=>row.deleted_at).length}件`:undefined}>
      <button type="button" style={btn} onClick={()=>setEpoch(value=>value+1)}>更新</button>
      {notice&&<p role="alert">{notice}</p>}
      {!rows&&!notice&&<p>読み込み中…</p>}
      {rows&&(rows.length?<Table head={['アカウント','名前','学年','登録日時','最後にプレイした日時']} rows={rows.map(row=>({
        key:row.player_id??row.email,muted:!!row.deleted_at,
        cells:[<>{row.email}{row.deleted_at?<strong style={{display:'block'}}>{removed(row.deleted_at)}</strong>:null}</>,row.player_id?<button type="button" style={btn} aria-pressed={selected===row.player_id}
          onClick={()=>setSelected(row.player_id!)}>{row.nickname}{row.all_open?'（全部開放）':''}</button>:'（プレイヤー未登録）',
          gradeName(row.grade),when(row.registered_at),when(row.last_played_at)],
      }))}/>:<p>登録した利用者はいません。</p>)}
      <p style={{fontSize:12,color:'#526382'}}>名前を押すと詳しい情報が出ます。日時は日本時間。最後にプレイした日時は、記録が保存された最後の時刻です。個人情報なので、画面の写しを外に出さないでください。</p>
    </AdminFold>
    {selected&&<section style={panel} aria-label="利用者の詳しい情報">
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>
        <h2 style={{margin:0}}>{detail?detail.nickname+' さん'+(detail.deleted_at?'　'+removed(detail.deleted_at):''):'読み込み中…'}</h2>
        <button type="button" style={btn} onClick={()=>setSelected(undefined)}>閉じる</button></div>
      {detail&&<div style={detail.deleted_at?grey:undefined}>
        {detail.deleted_at&&<p role="note">削除を受け付けた利用者です。30日後に記録ごと消えます。</p>}
        <Table head={['項目','内容']} rows={([
          ['アカウント',detail.email],['プレイヤー番号',String(detail.slot)],['今の学年',gradeName(detail.grade)],
          ['始めた学年',gradeName(detail.start_grade)],['会員の区分',detail.membership==='free'?'無料登録':'テスト'],
          ['アカウントの登録日時',when(detail.account_registered_at)],['プレイヤーの登録日時',when(detail.registered_at)],
          ['ひみつのパスワード',detail.pin_set?'設定あり':'なし'],
        ] as [string,string][]).map(([label,value])=>({key:label,cells:[label,value]}))}/>
        <h3>全部開いて遊ぶ</h3>
        <p>{detail.all_open?'このプレイヤーは、順番に関係なく全部のステージを遊べます。':'このプレイヤーは、ふつうの順番どおりです。'}記録はどちらでも残ります。</p>
        <button type="button" style={btn} disabled={saving} onClick={()=>void setAllOpen(detail,!detail.all_open)}>{detail.all_open?'順番どおりに戻す':'全部開いて遊べるようにする'}</button>
        <h3>地点ごとの成績（{detail.progress.length}件）</h3>
        {detail.progress.length?<Table head={['地点','いちばん良い正解数','全問正解','最後の記録']} rows={detail.progress.map(row=>({
          key:row.stage_id,cells:[stageName(row.stage_id),row.best_correct+'問',row.perfect?'あり':'—',when(row.updated_at)],
        }))}/>:<p>まだ成績はありません。</p>}
      </div>}
    </section>}
    <OwnerDevicePanel api={api} players={rows} saving={saving} notice={notice} onToggle={(player,wanted)=>void setQuestionCheck(player,wanted)}/>
  </>;
}
