// User-approved 2026-11-29 parchment map. One image for all screens; mobile can zoom.
const artwork = {
  "filename": "world-map-title-only-20261130.webp",
  "width": 1672,
  "height": 941,
  "bytes": 2512788,
  "sha256": "9e817006bbc8bdb5bc4832469d25af0efca3f19c4c64381c1fcd61029209d581",
  "hotspots": [
    {
      "x": 0.145024,
      "y": 0.316272,
      "width": 0.152913,
      "height": 0.095905
    },
    {
      "x": 0.334345,
      "y": 0.316272,
      "width": 0.149272,
      "height": 0.09806
    },
    {
      "x": 0.516383,
      "y": 0.316272,
      "width": 0.145631,
      "height": 0.09806
    },
    {
      "x": 0.706614,
      "y": 0.315733,
      "width": 0.138956,
      "height": 0.096983
    },
    {
      "x": 0.884405,
      "y": 0.316272,
      "width": 0.130461,
      "height": 0.09806
    },
    {
      "x": 0.877427,
      "y": 0.449353,
      "width": 0.131068,
      "height": 0.086207
    },
    {
      "x": 0.668689,
      "y": 0.472522,
      "width": 0.129854,
      "height": 0.08944
    },
    {
      "x": 0.87409,
      "y": 0.595366,
      "width": 0.146238,
      "height": 0.08944
    },
    {
      "x": 0.645328,
      "y": 0.610453,
      "width": 0.128034,
      "height": 0.091595
    },
    {
      "x": 0.45267,
      "y": 0.595905,
      "width": 0.144417,
      "height": 0.088362
    },
    {
      "x": 0.372876,
      "y": 0.466056,
      "width": 0.143811,
      "height": 0.09375
    },
    {
      "x": 0.163228,
      "y": 0.469828,
      "width": 0.149272,
      "height": 0.090517
    },
    {
      "x": 0.248483,
      "y": 0.606681,
      "width": 0.160801,
      "height": 0.094828
    },
    {
      "x": 0.373786,
      "y": 0.789332,
      "width": 0.151699,
      "height": 0.100216
    },
    {
      "x": 0.585255,
      "y": 0.796336,
      "width": 0.149879,
      "height": 0.096983
    },
    {
      "x": 0.840716,
      "y": 0.795797,
      "width": 0.15716,
      "height": 0.095905
    }
  ]
} as const;
export const responsiveWorldMaps = {
  pc: {...artwork,key:'pc'},
  mobile: {...artwork,key:'mobile'},
} as const;
export function responsiveWorldMapForWidth(width:number) {
  return width < 700 ? responsiveWorldMaps.mobile : responsiveWorldMaps.pc;
}
export function responsiveWorldMapImageUrl(map: typeof responsiveWorldMaps.pc | typeof responsiveWorldMaps.mobile) {
  return '/kazu-no-tobira/'+map.filename+'?v='+map.sha256.slice(0,8);
}
export const responsiveWorldMapGradeLabels = ["幼児","小1","小2","小3","小4","小5","小6","中1","中2","中3","高1","高2","高3","応用編","挑戦編","探求編"] as const;
