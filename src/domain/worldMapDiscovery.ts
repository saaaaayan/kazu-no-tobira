import {responsiveWorldMaps,responsiveWorldMapGeometry,type ResponsiveMapKey} from './responsiveWorldMap.ts';
// Each reference coordinate is measured on the approved image itself.
export function discoveryLayout(key:ResponsiveMapKey){
 const map=responsiveWorldMaps[key], g=responsiveWorldMapGeometry[key];
 return {...g,width:map.width,height:map.height,sx:map.width/g.referenceWidth,sy:map.height/g.referenceHeight};
}
export const mapArtworkSize={width:responsiveWorldMaps.pc.width,height:responsiveWorldMaps.pc.height} as const;
export const mapPlaques=responsiveWorldMapGeometry.pc.plaques;
export const mapPaths=responsiveWorldMapGeometry.pc.paths;
export const cloudSamples=responsiveWorldMapGeometry.pc.cloudSamples;
export function mapDiscovery(available:readonly boolean[]){
 if(available.length!==16)throw new Error('Unexpected map area count');
 return {plaques:available.map(Boolean),paths:Array.from({length:15},(_,i)=>Boolean(available[i]&&available[i+1]))};
}
