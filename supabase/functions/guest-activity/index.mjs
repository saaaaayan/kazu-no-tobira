import { allowedOrigins, assertOwnProject } from '../../../server/environment.mjs';
import pg from 'npm:pg@8.23.1';
import { isStatusRequest, maintenanceGate } from '../../../server/maintenance.mjs';
import { play } from '../../../server/play.mjs';
import { publishedBank, publishedBanks } from '../../../server/published-bank.mjs';
assertOwnProject(Deno.env);
const origins = allowedOrigins(Deno.env.get('KAZU_WEB_ORIGIN'), new Set(['https://saaaaayan.github.io','https://game.kazu-no-tobira.com']));
const backend = Deno.env.get('SUPABASE_URL');
const key = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_ANON_KEY');
const pool = new pg.Pool({ connectionString: Deno.env.get('SUPABASE_DB_URL'), max: 2, connectionTimeoutMillis: 4000, idleTimeoutMillis: 10000 });
pool.on('error', () => console.error('Idle activity database connection closed.'));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const stage = /^[a-z0-9][a-z0-9._-]{0,79}$/;
async function db(work) {
  const c = await pool.connect();
  let broken = false;
  try {
    await c.query('begin');
    await c.query('set local role kazu_guest_activity');
    await c.query("set local statement_timeout = '5s'");
    const result = await work(c);
    await c.query('commit');
    return result;
  } catch (err) {
    try { await c.query('rollback'); } catch { broken = true; }
    throw err;
  } finally { c.release(broken); }
}
async function readBody(req, limit = 1024) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let n=0, s='';
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      n+=value.byteLength;
      if (n>limit) { await reader.cancel(); return null; }
      s+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(s+decoder.decode());
  } catch { return null; }
}
Deno.serve(async req => {
  const headers = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
  const json=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  const origin = req.headers.get('origin');
  if (!origins.has(origin)) return json(403,{error:'Forbidden'});
  headers['Access-Control-Allow-Origin']=origin;
  if (req.method==='OPTIONS') return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'apikey, authorization, content-type'}});
  if (!key || req.headers.get('apikey')!==key) return json(401,{error:'Unauthorized'});
  const gate=await maintenanceGate(req,{env:Deno.env,backend,key});
  if (isStatusRequest(req)) return json(gate.status,gate.body);
  if (gate.stopped) return json(503,gate.stopped);
  const questionAdmin = async token => {
    if (!/^Bearer [\w.-]{1,8192}$/i.test(token)) return false;
    const response=await fetch(backend+'/functions/v1/question-admin/session',{headers:{apikey:key,Authorization:token,Origin:origin},signal:AbortSignal.timeout(5000)});
    return response.ok && (await response.json()).role==='question_admin';
  };
  try {
    const bank = req.method==='GET' ? new URL(req.url).searchParams.get('bank') : null;
    if (bank!==null) {
      // Only the administrator's check screen reads whole stages; players start a round.
      const token=req.headers.get('authorization');
      if (!token || !await questionAdmin(token)) return json(403,{error:'管理者権限が必要です。'});
      const [status,body]=bank.includes(',') ? await publishedBanks(pool,bank.split(',')) : await publishedBank(pool,bank,{whole:true});
      return json(status,body);
    }
    const action = new URL(req.url).searchParams.get('play');
    if (req.method==='POST' && action!==null) {
      // A report may carry a note of 200 characters and up to 4000 of the question shown.
      const [status,body]=await play(pool,action,await readBody(req,action==='report'?24576:action==='departure'?4096:1024),req.headers.get('user-agent'));
      return json(status,body);
    }
    if (req.method==='GET') {
      const token=req.headers.get('authorization');
      if (!token || !/^Bearer [\w.-]{1,8192}$/i.test(token)) return json(401,{error:'管理者ログインが必要です。'});
      if (!await questionAdmin(token)) return json(403,{error:'管理者権限が必要です。'});
      const data=await db(async c=>{
        const summary=(await c.query(`select count(distinct guest_id)::int as guests,
          count(distinct guest_id) filter(where recorded_at >= date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')::int as today_guests,
          count(*) filter(where event_type='access' and recorded_at >= date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')::int as today_accesses,
          count(*) filter(where event_type='stage_start' and recorded_at >= date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')::int as today_starts
          from guest_activity.events where recorded_at >= now()-interval '90 days'`)).rows[0];
        const rows=(await c.query("select event_id,guest_id,session_id,event_type,stage_id,recorded_at from guest_activity.events where recorded_at >= now()-interval '90 days' order by recorded_at desc limit 200")).rows;
        return {summary,rows};
      });
      return json(200,data);
    }
    if (req.method!=='POST') return json(405,{error:'Method not allowed'});
    if (req.headers.get('content-type')!=='application/json') return json(415,{error:'Invalid content type'});
    const b=await readBody(req);
    if (!b || !uuid.test(b.event_id??'') || !uuid.test(b.guest_id??'') || !uuid.test(b.session_id??'') ||
      !['access','stage_start','stage_complete'].includes(b.event_type) ||
      (b.event_type==='access' ? b.stage_id!==null : typeof b.stage_id!=='string'||!stage.test(b.stage_id))) return json(400,{error:'Invalid event'});
    const accepted=await db(async c=>{
      // Bound public ingestion even if clients invent new guest IDs. All values are parameterized.
      await c.query('select pg_advisory_xact_lock(75419822)');
      await c.query("delete from guest_activity.events where recorded_at < now()-interval '90 days'");
      const limits=(await c.query("select count(*)::int as total, count(*) filter(where guest_id=$1)::int as guest from guest_activity.events where recorded_at>=now()-interval '24 hours'",[b.guest_id])).rows[0];
      if (limits.total>=20000 || limits.guest>=500) return false;
      if (b.event_type!=='access') {
        const found=await c.query("select 1 from guest_activity.events where guest_id=$1 and session_id=$2 and event_type='access' limit 1",[b.guest_id,b.session_id]);
        if (!found.rowCount) return false;
      }
      await c.query('insert into guest_activity.events(event_id,guest_id,session_id,event_type,stage_id) values($1,$2,$3,$4,$5) on conflict do nothing',[b.event_id,b.guest_id,b.session_id,b.event_type,b.stage_id]);
      return true;
    });
    return json(accepted?200:429,{accepted});
  } catch (err) { console.error('Guest activity request failed:',err?.code??err?.name); return json(503,{error:'利用状況の処理に失敗しました。'}); }
});
