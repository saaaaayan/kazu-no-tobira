import {useCallback,useEffect,useRef,useState} from 'react';
import type {GuestActivity,GuestConsent} from './guestActivity';
import {reportMaintenanceRefusal} from './gameMaintenance';
const backend = process.env.EXPO_PUBLIC_KAZU_ONLINE_REVIEW === '1' ? 'https://jxitjcfgavemddlbygzx.supabase.co' : '';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';
const consentKey='kazu:guest-activity-consent-v1';
const idKey='kazu:guest-activity-id-v1';
type Session = {guest:string; session:string; access:boolean};
function available() {
  return Boolean(backend && typeof window!=='undefined' && ((window.location.origin==='https://saaaaayan.github.io' && ['/kazu-no-tobira/','/kazu-no-tobira/index.html','/kazu-no-tobira'].includes(window.location.pathname)) ||
    (window.location.origin==='https://game.kazu-no-tobira.com' && ['/','/index.html','/kazu-no-tobira/','/kazu-no-tobira/index.html','/kazu-no-tobira'].includes(window.location.pathname))) &&
    typeof crypto!=='undefined' && typeof crypto.randomUUID==='function');
}
function readConsent():GuestConsent {
  // New visitors are recorded by default; respect an existing opt-out.
  try {return localStorage.getItem(consentKey)==='no'?'no':'yes';}catch{return 'no';}
}
export function useGuestActivity(enabled:boolean):GuestActivity {
  const active=enabled && available();
  const [consent,setConsent]=useState<GuestConsent>(()=>active?readConsent():'no');
  const state=useRef<Session|undefined>(undefined);
  const allowed=useRef(false);
  const queue=useRef<Promise<void>>(Promise.resolve());
  const choose=useCallback((next:'yes'|'no')=>{
    try{localStorage.setItem(consentKey,next);if(next==='no')localStorage.removeItem(idKey);}catch{return;}
    allowed.current=next==='yes';if(next==='no')state.current=undefined;setConsent(next);
  },[]);
  const enqueue=useCallback((event:'access'|'stage_start'|'stage_complete',stage:string|null)=>{
    if(!active||!allowed.current)return;
    try{
      if(!state.current){
        let guest=localStorage.getItem(idKey);
        if(!guest){guest=crypto.randomUUID();localStorage.setItem(idKey,guest);}
        state.current={guest,session:crypto.randomUUID(),access:false};
      }
      const current=state.current;
      const send=async (type:string,stageId:string|null)=>{
        const r=await fetch(backend+'/functions/v1/guest-activity',{method:'POST',headers:{apikey:publicKey,'Content-Type':'application/json'},body:JSON.stringify({event_id:crypto.randomUUID(),guest_id:current.guest,session_id:current.session,event_type:type,stage_id:stageId}),signal:AbortSignal.timeout(8000),credentials:'omit',cache:'no-store'});
        reportMaintenanceRefusal(r.status);
        return r.ok;
      };
      queue.current=queue.current.then(async()=>{
        if(!allowed.current||state.current!==current)return;
        if(!current.access)current.access=await send('access',null);
        if(current.access&&event!=='access'&&allowed.current&&state.current===current)await send(event,stage);
      }).catch(()=>{}); // Analytics must never interrupt gameplay.
    }catch{}
  },[active]);
  useEffect(()=>{allowed.current=active&&consent==='yes';if(allowed.current)enqueue('access',null);return()=>{allowed.current=false;};},[active,consent,enqueue]);
  const record=useCallback((event:'stage_start'|'stage_complete',stage:string)=>enqueue(event,stage),[enqueue]);
  return {available:active,consent,choose,record};
}
