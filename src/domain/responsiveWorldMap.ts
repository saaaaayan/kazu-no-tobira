// Desktop uses the exact approved parchment art; portrait has separate artwork and live plaques.
const artwork = {
  "filename": "world-map-final-20261130.webp",
  "width": 1672,
  "height": 941,
  "bytes": 773662,
  "sha256": "4d7b447c93cac2462307667791dbfd52fc3646b26d63ff8101fb2c1c92390609",
  "hotspots": [
    {
      "x": 0.146541,
      "y": 0.31681,
      "width": 0.154733,
      "height": 0.099138
    },
    {
      "x": 0.334951,
      "y": 0.317349,
      "width": 0.149272,
      "height": 0.09806
    },
    {
      "x": 0.517294,
      "y": 0.317349,
      "width": 0.147451,
      "height": 0.09806
    },
    {
      "x": 0.707221,
      "y": 0.317349,
      "width": 0.138956,
      "height": 0.09806
    },
    {
      "x": 0.885316,
      "y": 0.317349,
      "width": 0.131068,
      "height": 0.09806
    },
    {
      "x": 0.877731,
      "y": 0.449892,
      "width": 0.132888,
      "height": 0.087284
    },
    {
      "x": 0.668689,
      "y": 0.473599,
      "width": 0.131068,
      "height": 0.091595
    },
    {
      "x": 0.87409,
      "y": 0.596983,
      "width": 0.146238,
      "height": 0.090517
    },
    {
      "x": 0.645631,
      "y": 0.610453,
      "width": 0.128641,
      "height": 0.091595
    },
    {
      "x": 0.45267,
      "y": 0.595905,
      "width": 0.145631,
      "height": 0.088362
    },
    {
      "x": 0.372876,
      "y": 0.466595,
      "width": 0.143811,
      "height": 0.094828
    },
    {
      "x": 0.163228,
      "y": 0.469828,
      "width": 0.149272,
      "height": 0.090517
    },
    {
      "x": 0.248483,
      "y": 0.60722,
      "width": 0.160801,
      "height": 0.095905
    },
    {
      "x": 0.37409,
      "y": 0.789871,
      "width": 0.153519,
      "height": 0.101293
    },
    {
      "x": 0.585255,
      "y": 0.796875,
      "width": 0.151092,
      "height": 0.095905
    },
    {
      "x": 0.841019,
      "y": 0.796875,
      "width": 0.156553,
      "height": 0.095905
    }
  ]
} as const;
// Eight rows follow the illustrated islands in serpentine learning order.
// Odd rows: left to right; even rows: right to left.
// Plaques sit along each island's lower coastline, not over its main artwork.
const portraitRows=[.180,.275,.375,.472,.566,.665,.755,.855] as const;
const portraitHotspots=portraitRows.flatMap((y,row)=>
  (row%2===0?[.265,.722]:[.722,.265]).map(x=>({x,y,width:.408,height:.064})));
export const responsiveWorldMaps = {
  pc: {...artwork,key:'pc'},
  mobile: {
    key:'mobile',filename:'world-map-portrait-20261203.webp',
    width:887,height:1774,bytes:565594,
    sha256:'9d8cd3c54a37edfd5d129cf661e29a244213b670399747159601569d6b40611e',
    hotspots:portraitHotspots,
  },
} as const;
export function responsiveWorldMapForWidth(width:number,height?:number) {
  return (height===undefined?width<700:height>width&&width<=1100) ? responsiveWorldMaps.mobile : responsiveWorldMaps.pc;
}
// Paths meet the plaque centers. Vertical connections run round the outside,
// not across the illustrations in the next row.
export function portraitWorldMapPath(index:number,w:number,h:number){
  const a=portraitHotspots[index],b=portraitHotspots[index+1];
  const ax=a.x*w,ay=a.y*h,bx=b.x*w,by=b.y*h;
  if(index%2===0)return `M${ax} ${ay} Q${(ax+bx)/2} ${ay+h*.012} ${bx} ${by}`;
  const edge=(a.x<.5?.055:.945)*w;
  const turn=Math.min(w*.035,(by-ay)/4),direction=a.x<.5?-1:1;
  const near=edge-direction*turn;
  return `M${ax} ${ay} H${near} Q${edge} ${ay} ${edge} ${ay+turn} V${by-turn} Q${edge} ${by} ${near} ${by} H${bx}`;
}
export function responsiveWorldMapImageUrl(map: typeof responsiveWorldMaps.pc | typeof responsiveWorldMaps.mobile) {
  return '/kazu-no-tobira/'+map.filename+'?v='+map.sha256.slice(0,8);
}
export const responsiveWorldMapGradeLabels = ["幼児","小1","小2","小3","小4","小5","小6","中1","中2","中3","高1","高2","高3","応用編","挑戦編","探求編"] as const;
