/** The four map states share one palette, including the legend. */
export type StageMapState='locked'|'current'|'cleared'|'perfect';
export const stageMapPalette={
 locked:{backgroundColor:'#d9dce0',borderColor:'#828b96',numberColor:'#515c69',label:'未出現',easyLabel:'まだ とじている'},
 current:{backgroundColor:'#ffe0ac',borderColor:'#c67524',numberColor:'#87400e',label:'挑戦中',easyLabel:'ちょうせんちゅう'},
 cleared:{backgroundColor:'#cce1f5',borderColor:'#487bb0',numberColor:'#224d83',label:'クリア済み',easyLabel:'クリア'},
 perfect:{backgroundColor:'#ffe381',borderColor:'#9e681c',numberColor:'#624009',label:'パーフェクトクリア済み',easyLabel:'パーフェクト'},
} as const;
export const stageMapStates=['locked','current','cleared','perfect'] as const;
export function stageMapState(unlocked:boolean,record:{clearedAt?:string;perfectAt?:string}|undefined,legacyPerfect=false):StageMapState{
 // A stale or out-of-order record must never override the lock.
 if(!unlocked)return 'locked';
 if(record?.clearedAt&&(record.perfectAt||legacyPerfect))return 'perfect';
 if(record?.clearedAt)return 'cleared';
 return 'current';
}

/** Checkpoints store score and total, not hint/perfect history. A full score is
 * a perfect checkpoint result; 8/10 and 9/10 are cleared, and locked records
 * never override the existing availability rule. */
export function checkpointMapState(unlocked:boolean,record:{correct:number;total:number}|undefined):StageMapState{
 if(!unlocked)return 'locked';
 if(!record||record.total!==10||record.correct<8)return 'current';
 return record.correct===10?'perfect':'cleared';
}
