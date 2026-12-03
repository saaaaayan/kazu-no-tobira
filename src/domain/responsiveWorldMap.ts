// User-approved parchment map source. Desktop shows it intact; mobile uses its scenes in an independent portrait layout.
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
