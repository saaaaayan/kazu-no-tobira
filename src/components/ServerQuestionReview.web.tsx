import { useEffect, useState, type FormEvent } from 'react';
import AdminOverview from './AdminOverview.web';
import QuestionCheck from './QuestionCheck.web';
import LearnerList from './LearnerList.web';
import AdminFold from './AdminFold.web';
import ReportList from './ReportList.web';
import LessonReview from './LessonReview.web';
import { stageLessons } from '../domain/stageLessons';
import AdminMfa from './AdminMfa.web';
import { AdminPlay } from '../FullAdventure';
import { readBanksAs } from '../domain/devDrafts';
import { environmentOf } from '../domain/questionChecks';
import {Image} from 'react-native';
import {adminAdventureTheme} from './adminAdventureTheme';
import { onlineReview, onlineBankFetch, onlineReviewLogin, onlineReviewFetch, acceptMfaTokens, cancelCodeStep, clearOnlineSession, keepsLogin, restoreOnlineSession, onlineGuestActivityFetch } from '../domain/onlineReview.web';
const ADMIN_HERO_ART = require('../../assets/euler-math-title.png');
function AdminBannerArt(){return <div className="kazu-admin-banner-art" aria-hidden="true"><Image source={ADMIN_HERO_ART} resizeMode="cover" style={{width:'100%',height:'100%'}}/></div>;}
function AdminTheme(){
  // The tab carries the decided name of this screen (DECISIONS「2つの管理用の画面の名前」).
  // On test and development the page already carries the environment's name (C70).
  useEffect(()=>{ document.title=document.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.content??'数のトビラ　ゲーム管理画面'; },[]);
  return <style>{adminAdventureTheme}</style>;
}
// Every page has the same two lines: the name of this screen, then the page (owner, 2027-01-02).
const SITE_NAME='数のトビラ　ゲーム管理画面';
function Title({page}:{page:string}){return <h1>{SITE_NAME}<span style={{display:'block',fontSize:'0.82em'}}>{page}</span></h1>;}
const panel = { border:'1px solid #cbd5e1', borderRadius:12, margin:'16px 0', padding:16, background:'#fff', color:'#172846' };
// Explicit scroll container: Expo's root may keep body overflow hidden, and
// a mobile device must still be able to reach the stage list and edit controls.
const pageStyle = { maxWidth:1120, width:'100%', boxSizing:'border-box' as const,
  margin:'0 auto', padding:24, minHeight:0, height:'100dvh',
  overflowY:'auto' as const, overflowX:'hidden' as const, touchAction:'pan-y' as const,
  WebkitOverflowScrolling:'touch' as const,
  color:'#172846', background:'#f2f5fa',
  fontFamily:'system-ui, sans-serif', overflowWrap:'anywhere' as const };
const line = { display:'flex', flexWrap:'wrap' as const, alignItems:'end', gap:12 };
const labelStyle = { display:'grid', gap:4 };
const button = { padding:'8px 14px', minHeight:42, borderRadius:6, border:'1px solid #8495b3', background:'#f4f7fc', color:'#172846' };
async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  if (onlineReview && path === 'login') {
    // /admin/?mfa=try shows the 6-digit step even where this environment does not require it.
    const askCode = new URLSearchParams(window.location.search).get('mfa') === 'try';
    return { needsCode: await onlineReviewLogin(body as { email: string; password: string }, askCode) } as T;
  }
  const response = onlineReview ? await onlineReviewFetch(path, body, signal)
    : await fetch('/review-api/'+path, body === undefined ? { signal, cache:'no-store' } : {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
    });
  if (!response.ok) {
    if ((response.status === 401 || response.status === 403) && path !== 'login') {
      clearOnlineSession();
      window.dispatchEvent(new Event('review-session-expired'));
    }
    const payload: { error?: string } = await response.json().catch(() => ({}));
    throw new Error(payload.error ?? '読み込みに失敗しました。');
  }
  return response.json() as Promise<T>;
}

function ReviewDashboard({ onLogout }: { onLogout: () => Promise<void> }) {
  const [section,setSection]=useState<'overview'|'activity'|'check'|'security'|'play'|'reports'|'lessons'>(
    // ?q=<question ID> is a link to one question.
    () => new URLSearchParams(window.location.search).has('q') ? 'check' : 'overview');
  const [checking,setChecking]=useState(false);
  const [notice, setNotice] = useState('');
  const here=environmentOf(window.location.hostname);
  const logout = <button type="button" style={button} onClick={() => void onLogout().catch(problem => setNotice(problem.message))}>ログアウト</button>;
  const tab = (value: typeof section, label: string) => <button type="button" style={{...button,background:section===value?'#cadbf9':'#f4f7fc'}}
    aria-current={section===value?'page':undefined} onClick={()=>setSection(value)}>{label}</button>;
  const menu=<nav aria-label="管理者メニュー" style={{...line,margin:'12px 0',alignItems:'center'}}>
    <strong style={{background:here.color,color:'#fff',borderRadius:8,padding:'10px 16px',fontSize:18}}>{here.label}</strong>
    {tab('overview','全体概要')}
    {tab('check','問題制作・確認')}
    {onlineReview && stageLessons().length>0 && tab('lessons','学習')}
    {onlineReview && tab('reports','問題の報告')}
    {onlineReview && tab('play','全部開いて遊ぶ')}
    {onlineReview && tab('activity','利用者情報・利用履歴')}
    {onlineReview && tab('security','2段階認証')}
    <span style={{marginLeft:'auto',display:'flex',gap:12}}>
      <a href="/kazu-no-tobira/" style={{...button,boxSizing:'border-box',textDecoration:'none'}}>ゲーム本体</a>
      <a href="https://kazu-no-tobira.pages.dev/" style={{...button,boxSizing:'border-box',textDecoration:'none'}}>公式HP</a>
    </span>
  </nav>;
  // The game itself with every stage open. Nothing is recorded; the questions are read
  // with this sign-in, which the server checks.
  if (section==='play') return <AdminPlayScreen onExit={()=>setSection('overview')}/>;
  // While a question is shown the admin colors are off, so it looks exactly as in the app.
  if (section==='check') return <main className={checking?undefined:'kazu-admin-shell'} style={pageStyle}><AdminTheme/>
    <header style={{...line,justifyContent:'space-between'}}><Title page="問題制作・確認"/>{logout}</header>
    {menu}
    <QuestionCheck api={api} onPlaying={setChecking}/>
    {notice&&<p role="alert">{notice}</p>}
  </main>;
  if (section==='activity') return <main className="kazu-admin-shell kazu-admin-dark-panels" style={pageStyle}><AdminTheme/>
    <header style={{...line,justifyContent:'space-between'}}><AdminBannerArt/><Title page="利用者情報・利用履歴"/>{logout}</header>
    {menu}<GuestActivityPanel/><LearnerList api={api}/>
    {notice&&<p role="alert">{notice}</p>}
  </main>;
  // A study page is looked at in the game's own colors inside its frame.
  if (section==='lessons') return <main className="kazu-admin-shell" style={pageStyle}><AdminTheme/>
    <header style={{...line,justifyContent:'space-between'}}><Title page="学習"/>{logout}</header>
    {menu}<LessonReview api={api}/>
    {notice&&<p role="alert">{notice}</p>}
  </main>;
  if (section==='reports') return <main className="kazu-admin-shell kazu-admin-dark-panels" style={pageStyle}><AdminTheme/>
    <header style={{...line,justifyContent:'space-between'}}><Title page="問題の報告"/>{logout}</header>
    {menu}<ReportList api={api}/>
    {notice&&<p role="alert">{notice}</p>}
  </main>;
  if (section==='security') return <main className="kazu-admin-shell kazu-admin-dark-panels" style={pageStyle}><AdminTheme/>
    <header style={{...line,justifyContent:'space-between'}}><Title page="2段階認証"/>{logout}</header>
    {menu}<section style={panel}><MfaSettings/></section>
    {notice&&<p role="alert">{notice}</p>}
  </main>;
  return <main className="kazu-admin-shell kazu-admin-dark-panels" style={pageStyle}><AdminTheme/>
    <header style={{...line,justifyContent:'space-between'}}><AdminBannerArt/><Title page="全体概要"/>{logout}</header>
    {menu}<AdminOverview api={api} online={onlineReview} onOpen={setSection}/>
    {notice&&<p role="alert">{notice}</p>}
  </main>;
}

function AdminPlayScreen({onExit}:{onExit:()=>void}){
  const [ready,setReady]=useState(false);
  useEffect(()=>{readBanksAs(onlineBankFetch);setReady(true);return()=>readBanksAs(undefined);},[]);
  // The web root lays its children in a row, so without a width this shrinks to its content.
  return <div style={{display:'flex',flexDirection:'column',width:'100%',minWidth:0,height:'100dvh'}}>
    <div style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'center',justifyContent:'space-between',padding:'6px 10px',background:'#17354e',color:'#fff'}}>
      <h1 style={{margin:0,fontSize:14,lineHeight:1.5}}>{SITE_NAME}<span style={{display:'block'}}>全部開いて遊ぶ（記録は残りません）</span></h1>
      <button type="button" style={button} onClick={onExit}>管理者の画面へもどる</button>
    </div>
    <div style={{flex:1,minHeight:0,display:'flex',flexDirection:'column'}}>{ready&&<AdminPlay onExit={onExit}/>}</div>
  </div>;
}

function MfaSettings(){
  const [required,setRequired]=useState<boolean>();
  useEffect(()=>{ void api<{mfaRequired?:boolean}>('session').then(result=>setRequired(!!result.mfaRequired)).catch(()=>{}); },[]);
  return <>
    {required!==undefined&&<p>この環境：{required?'ログインに6桁が必要です。':'6桁は必須ではありません。パスワードだけでログインできます。'}</p>}
    <AdminMfa settings removable={required===false} onVerified={acceptMfaTokens}/>
  </>;
}

export default function ServerQuestionReview() {
  const [signedIn, setSignedIn] = useState(false);
  const [codeStep, setCodeStep] = useState(false);
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [mode, setMode] = useState<'local'|'supabase'|undefined>(onlineReview ? 'supabase' : undefined);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const expired = () => setSignedIn(false);
    window.addEventListener('review-session-expired',expired);
    const leave = () => { clearOnlineSession(); expired(); };
    if (onlineReview && keepsLogin()) void restoreOnlineSession().then(kept => { if (kept) setSignedIn(true); });
    else if (onlineReview) window.addEventListener('pagehide', leave);
    else {
      void api<{mode:'local'|'supabase'}>('login-mode',undefined,controller.signal).then(result=>setMode(result.mode)).catch(()=>{});
      void api('session',undefined,controller.signal).then(() => setSignedIn(true)).catch(() => {});
    }
    return () => {
      window.removeEventListener('review-session-expired',expired);
      window.removeEventListener('pagehide', leave);
      controller.abort();
    };
  },[]);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const result = await api<{needsCode?:boolean}>('login',mode==='supabase' ? {email,password:key} : {key});
      if (result.needsCode) setCodeStep(true); else setSignedIn(true);
    }
    catch (problem) { setError(String(problem instanceof Error ? problem.message : problem)); }
    finally { setKey(''); setSubmitting(false); }
  }
  if (signedIn) return <ReviewDashboard onLogout={async () => {
    try { await api('logout',{}); }
    catch { setError('認証サービスでのセッション終了を確認できませんでした。'); }
    finally { clearOnlineSession(); setSignedIn(false); }
  }}/>;
  if (codeStep) return <main className="kazu-admin-shell kazu-admin-login" style={pageStyle}><AdminTheme/>
    <header style={{...line,justifyContent:'space-between'}}><AdminBannerArt/><Title page="ログイン"/></header>
    <section style={{...panel,maxWidth:420}}>
      <h2>2段階認証</h2>
      <AdminMfa onVerified={async tokens => { await acceptMfaTokens(tokens); setCodeStep(false); setSignedIn(true); }}/>
      <button type="button" style={button} onClick={() => { cancelCodeStep(); setCodeStep(false); }}>ログインをやめる</button>
    </section>
  </main>;
  return <main className="kazu-admin-shell kazu-admin-login" style={pageStyle}><AdminTheme/>
    <header style={{...line,justifyContent:'space-between'}}><AdminBannerArt/><Title page="ログイン"/>{onlineReview && <a href="/kazu-no-tobira/">ゲームへ戻る</a>}</header>
    <form style={{...panel,maxWidth:420}} onSubmit={event => void login(event)}>
      <h2>管理者ログイン</h2>
      {mode==='supabase' && <label style={labelStyle}>メールアドレス
        <input type="email" autoComplete="username" value={email} required onChange={event=>setEmail(event.target.value)}/>
      </label>}
      <label style={labelStyle}>{mode==='supabase' ? 'パスワード' : '管理者キー'}
        <input type="password" autoComplete="current-password" maxLength={mode==='supabase' ? 1024 : 128} required value={key}
          onChange={event => setKey(event.target.value)}/>
      </label>
      <button type="submit" disabled={!mode || submitting} style={{...button,marginTop:12}}>{submitting ? 'ログイン中…' : 'ログイン'}</button>
      <p role="status">{error}</p>
    </form>
  </main>;
}

type ActivityListing={summary:{guests:number;today_guests:number;today_accesses:number;today_starts:number};rows:{event_id:string;guest_id:string;session_id:string;event_type:string;stage_id:string|null;recorded_at:string}[]};
function GuestActivityPanel(){
  const [data,setData]=useState<ActivityListing>();
  const [notice,setNotice]=useState('');
  const [epoch,refresh]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setNotice('');setData(undefined);
    void onlineGuestActivityFetch(c.signal).then(async r=>{
      if(r.status===401||r.status===403){clearOnlineSession();window.dispatchEvent(new Event('review-session-expired'));return;}
      if(!r.ok)throw new Error('利用状況を取得できませんでした。');
      const d:ActivityListing=await r.json();if(!c.signal.aborted)setData(d);
    }).catch(e=>{if(!c.signal.aborted)setNotice(String(e.message??e));});
    return()=>c.abort();
  },[epoch]);
  const labels:Record<string,string>={access:'アクセス',stage_start:'プレイ開始',stage_complete:'プレイ終了'};
  return <AdminFold id="activity" title="ゲストの利用履歴" label="ゲストの利用履歴" style={panel} summary={data?`直近${data.rows.length}件`:undefined}>
    <p>記録を停止していないゲストの利用状況。人数は端末・ブラウザに保存したランダムID単位です（実人数ではありません）。直近90日、時刻は日本時間。プレイ終了はステージを最後まで進めたことを表します。</p>
    <button type="button" style={button} onClick={()=>refresh(v=>v+1)}>更新</button>
    {notice&&<p role="alert">{notice}</p>}
    {!data&&!notice&&<p>読み込み中…</p>}
    {data&&<><div style={{...line,margin:'16px 0'}}>
      {Object.entries({'ゲスト数（90日）':data.summary.guests,'本日のゲスト数':data.summary.today_guests,'本日のアクセス':data.summary.today_accesses,'本日のプレイ開始':data.summary.today_starts}).map(([k,v])=><div key={k} className="kazu-admin-metric" style={{...panel,minWidth:120,margin:0}}><small>{k}</small><strong style={{display:'block'}}>{v.toLocaleString('ja-JP')}</strong></div>)}
    </div><h3>直近200件の履歴</h3>
    <div className="kazu-sticky-table"><table style={{width:'100%',borderCollapse:'collapse'}}><thead><tr>{['日時（日本時間）','ゲストID','セッションID','操作','ステージ'].map(t=><th key={t} style={{textAlign:'left',padding:8}}>{t}</th>)}</tr></thead>
    <tbody>{data.rows.map(row=><tr key={row.event_id}>{[new Date(row.recorded_at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}),row.guest_id,row.session_id,labels[row.event_type]??row.event_type,row.stage_id??'—'].map((v,i)=><td key={i} style={{padding:8,borderTop:'1px solid #cbd5e1',fontSize:13}}>{v}</td>)}</tr>)}</tbody></table></div>
    {!data.rows.length&&<p>まだ記録はありません。</p>}</>}
  </AdminFold>;
}
