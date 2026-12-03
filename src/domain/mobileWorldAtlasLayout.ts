// Separate phone composition, using the approved landscape artwork as the source of the scenery.
export const mobileAtlasSize={width:360,height:640} as const;
export const mobileAtlasNodeWidth=154;
export const mobileAtlasNodeHeight=66;
// x,y,width,height: scene-only rectangles on the original 1672x941 art.
export const mobileAtlasScenes=[
 [76,151,315,100],[411,151,291,101],[724,139,298,113],[1055,151,247,101],
 [1314,133,331,120],[1270,342,328,42],[913,338,274,62],[1342,466,280,58],
 [932,489,301,41],[700,473,205,43],[547,343,249,55],[48,342,239,58],
 [325,473,220,53],[519,613,295,80],[879,622,347,80],[1268,606,366,92],
] as const;
const pairs=[[93,267],[264,91],[96,269],[266,93],[91,266],[269,95],[93,265],[268,92]] as const;
export const mobileAtlasPositions=pairs.flatMap(([a,b],row)=>[{x:a,y:63+row*68},{x:b,y:64+row*68}]);
export function mobileAtlasRoute(index:number){
 const a=mobileAtlasPositions[index],b=mobileAtlasPositions[index+1],ay=a.y+45,by=b.y+45;
 if(Math.abs(a.x-b.x)>80){
  const mid=(a.x+b.x)/2;
  return `M ${a.x} ${ay} C ${mid} ${ay+8}, ${mid} ${by+8}, ${b.x} ${by}`;
 }
 const edge=a.x<180?16:344;
 return `M ${a.x} ${ay} C ${edge} ${ay+10}, ${edge} ${by-10}, ${b.x} ${by}`;
}
export function mobileAtlasVisibility(available:readonly boolean[],progressive:boolean){
 if(available.length!==16)throw new Error('Unexpected world island count');
 const labels=available.map(value=>!progressive||value);
 return {labels,paths:labels.slice(0,-1).map((value,index)=>value&&labels[index+1])};
}
