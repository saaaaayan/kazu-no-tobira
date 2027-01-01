// The road of each island as the map and the server both number it.
export const learnerGradeOrder=['preschool','e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3'];
// Only these islands have checkpoint tests so far; elsewhere the road cannot wait for one.
export const checkpointGrades=['preschool','e1','e2'];
export function learnerStageIds(grade){
  // Twenty trial doors from preschool to junior high (the same rule as trialCount in serverStages).
  const trials=/^(preschool|e[1-6]|j[1-3])$/.test(grade)?20:10;
  const normals=Array.from({length:50},(_,i)=>grade+'.n'+String(i+1).padStart(2,'0'));
  if(grade==='e1'){
    normals.splice(0,3);
    normals.splice(2,0,'e1.forest');
    normals.splice(13,0,'e1.bridge');
    normals.splice(24,0,'e1.tower');
  }
  return [...normals,...Array.from({length:trials},(_,i)=>grade+'.x'+String(i+1).padStart(2,'0')),...Array.from({length:5},(_,i)=>grade+'.s'+String(i+1).padStart(2,'0'))];
}
