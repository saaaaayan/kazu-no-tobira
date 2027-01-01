// The administrator's list of "this question looks wrong" reports. Read only.
import {useEffect,useState} from 'react';

type AdminApi = <T>(path:string,body?:unknown,signal?:AbortSignal)=>Promise<T>;
export type Report={id:number;question_id:string;reason:string;note:string;device:string;day:string;version_id:number|null;question:string};
const panel={background:'#fff',border:'1px solid #cbd5e1',borderRadius:12,padding:18,margin:'14px 0',color:'#172846'};
const btn={border:'1px solid #8495b3',borderRadius:8,background:'#f4f7fc',color:'#172846',minHeight:42,padding:'8px 14px',cursor:'pointer'};
const cell={padding:8,borderTop:'1px solid #cbd5e1',fontSize:13,textAlign:'left' as const,verticalAlign:'top' as const,overflowWrap:'anywhere' as const};
export const reasons:Record<string,string>={answer:'答えがちがう',text:'問題の文がおかしい',figure:'絵や図がおかしい',other:'そのほか'};
export default function ReportList({api}:{api:AdminApi}){
  const [rows,setRows]=useState<Report[]>();
  const [notice,setNotice]=useState('');
  const [epoch,setEpoch]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setRows(undefined);setNotice('');
    void api<Report[]>('reports',undefined,c.signal).then(value=>{if(!c.signal.aborted)setRows(value);})
      .catch(problem=>{if(!c.signal.aborted)setNotice(String(problem.message??problem));});
    return()=>c.abort();
  },[api,epoch]);
  return <section style={panel} aria-label="問題の報告">
    <h2 style={{marginTop:0}}>問題の報告{rows?`（${rows.length}件）`:''}</h2>
    <button type="button" style={btn} onClick={()=>setEpoch(value=>value+1)}>更新</button>
    {notice&&<p role="alert">{notice}</p>}
    {!rows&&!notice&&<p>読み込み中…</p>}
    {rows&&(rows.length?<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse'}}>
      <thead><tr>{['受付の日','問題','理由','書かれた文','端末'].map(head=><th key={head} style={{...cell,background:'#edf2fa'}}>{head}</th>)}</tr></thead>
      <tbody>{rows.map(row=><tr key={row.id}>
        <td style={cell}>{row.day}</td>
        <td style={cell}><a href={'?q='+encodeURIComponent(row.question_id)}>{row.question_id}</a>（版 {row.version_id??'—'}）<br/>{row.question}</td>
        <td style={cell}>{reasons[row.reason]??row.reason}</td>
        <td style={cell}>{row.note||'—'}</td>
        <td style={cell}>{row.device}</td>
      </tr>)}</tbody>
    </table></div>:<p>報告はまだありません。</p>)}
    <p style={{fontSize:12,color:'#526382'}}>新しい順に200件まで。日付は日本時間。書かれた文は子どもが入力したものかもしれないので、画面の写しを外に出さないでください。</p>
  </section>;
}
