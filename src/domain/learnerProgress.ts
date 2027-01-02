import { emptyProgress, type Progress } from './progress.ts';
import { allWorldStagesById, worldIslands } from './worldCatalog.ts';
import { checkpointsFor } from './stageStructure.ts';
import { EXAM_GRADES } from './serverStages.ts';
import type { FullStageProgress } from './worldProgress.ts';

const channel='kazu-learner-progress-v1';
const checkpointIds=new Set([...worldIslands.flatMap(island=>checkpointsFor(island).map(c=>c.id)),
  ...EXAM_GRADES.flatMap(grade=>[grade+'.midterm',grade+'.final'])]);
type Request = {action:'load'}|{action:'save';stageId:string;correct:number;perfect:boolean};

// `allOpen` comes from the server: the administrator lets this player play everything.
export function decodeLearnerProgress(rows:unknown,allOpen:unknown=false):Progress{
  if(!Array.isArray(rows)||rows.length>2000)throw new Error('Invalid player progress');
  const stages:Progress['stages']={};
  const checkpoints:NonNullable<Progress['checkpoints']>={};
  for(const row of rows){
    if(!row||typeof row.stage_id!=='string'||!Number.isInteger(row.best_correct)||row.best_correct<0||row.best_correct>10||
      typeof row.perfect!=='boolean'||(row.perfect&&row.best_correct!==10)||typeof row.updated_at!=='string'||!Number.isFinite(Date.parse(row.updated_at)))throw new Error('Invalid player progress');
    if(checkpointIds.has(row.stage_id)){
      checkpoints[row.stage_id]={correct:row.best_correct,total:10,completedAt:row.updated_at};
      continue;
    }
    const stage=allWorldStagesById.get(row.stage_id);
    if(!stage)continue;
    if(row.best_correct>=8){
      const record:FullStageProgress={clearedAt:row.updated_at,bestCorrect:row.best_correct,bestTotal:10,...(row.perfect?{perfectAt:row.updated_at}:{})};
      stages[stage.id]=record;
    }
  }
  return {...emptyProgress,stages,checkpoints,...(allOpen===true?{allOpen:true}:{})};
}

// The account page sends the record again after it saved results left from a stop.
export function onLearnerProgressRefreshed(listener:(progress:Progress)=>void):()=>void{
  if(typeof window==='undefined'||window.parent===window)return ()=>{};
  const receive=(event:MessageEvent)=>{
    if(event.origin!==window.location.origin||event.source!==window.parent||event.data?.channel!==channel||event.data.refreshed!==true)return;
    try{listener(decodeLearnerProgress(event.data.progress,event.data.all_open));}catch{}
  };
  window.addEventListener('message',receive);
  return ()=>window.removeEventListener('message',receive);
}

export function requestLearnerProgress(request:Request):Promise<Progress>{
  if(typeof window==='undefined'||window.parent===window)return Promise.reject(new Error('No account frame'));
  const origin=window.location.origin;
  const id=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{window.removeEventListener('message',receive);clearTimeout(timeout);};
    const receive=(event:MessageEvent)=>{
      if(event.origin!==origin||event.source!==window.parent||event.data?.channel!==channel||event.data.id!==id)return;
      cleanup();
      try{if(!event.data.ok)throw new Error('Save unavailable');resolve(decodeLearnerProgress(event.data.progress,event.data.all_open));}catch(error){reject(error);}
    };
    const timeout=setTimeout(()=>{cleanup();reject(new Error('Save timeout'));},20000);
    window.addEventListener('message',receive);
    window.parent.postMessage({channel,id,...request},origin);
  });
}

// A round of the signed-in player goes through the account page, which holds the sign-in.
const playChannel='kazu-learner-play-v1';
export function requestLearnerPlay(action:'play-start'|'play-answer'|'play-save'|'play-submit'|'play-report'|'play-departure'|'play-growth',fields:object):Promise<{status?:number;result?:any}>{
  if(typeof window==='undefined'||window.parent===window)return Promise.reject(new Error('No account frame'));
  const origin=window.location.origin;
  const id=crypto.randomUUID();
  return new Promise(resolve=>{
    const done=(reply:{status?:number;result?:any})=>{window.removeEventListener('message',receive);clearTimeout(timeout);resolve(reply);};
    const receive=(event:MessageEvent)=>{
      if(event.origin!==origin||event.source!==window.parent||event.data?.channel!==playChannel||event.data.id!==id)return;
      done({status:event.data.status,result:event.data.result});
    };
    // No answer is the same as no connection: the same tap can be made again.
    const timeout=setTimeout(()=>done({}),35000);
    window.addEventListener('message',receive);
    window.parent.postMessage({channel:playChannel,id,action,fields},origin);
  });
}
