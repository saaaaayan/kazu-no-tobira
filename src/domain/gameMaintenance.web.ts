import {announceMaintenance,checkMaintenance,maintenanceAllows,startMaintenanceGate} from './maintenance.web';

// The game page may only reach the guest function, so it asks that one.
const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';

export function startGameMaintenanceGate(){
  if(typeof window==='undefined'||window.location.origin!=='https://game.kazu-no-tobira.com')return;
  // The administrator page offers the owner's check too, at /admin/#owner-check.
  const admin=window.location.pathname.replace(/\/$/,'').endsWith('/admin');
  startMaintenanceGate({statusURL:backend+'/functions/v1/guest-activity?status=maintenance',apikey:publicKey,...(admin?{authURL:backend+'/auth/v1'}:{})});
}
export {announceMaintenance,maintenanceAllows};
export function reportMaintenanceRefusal(status:number){if(status===503)void checkMaintenance(true);}
