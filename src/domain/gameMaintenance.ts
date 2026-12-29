// Native builds have no hosted maintenance screen yet.
export function startGameMaintenanceGate(){}
export function announceMaintenance(_text:string){}
export async function maintenanceAllows(_step:'stage'|'question'){return true;}
export function reportMaintenanceRefusal(_status:number){}
