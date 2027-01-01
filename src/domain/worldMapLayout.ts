import type { WorldStage } from './worldCatalog.ts';

export type MapPoint = { x: number; y: number };

// World route: 01→16 follows a simple, non-crossing serpentine path.
// Four clear rows on desktop; two columns and eight rows on phones.
// Small coordinate offsets prevent labels from stacking on top of one another.
const atlasLandscape = [
  [120,145],[372,148],[624,151],[876,154],
  [868,317],[616,321],[364,325],[112,329],
  [128,479],[380,483],[632,487],[884,491],
  [860,645],[608,649],[356,653],[104,657],
] as const;
const atlasPortrait = [
  [91,112],[329,124],
  [326,317],[94,329],
  [97,522],[323,534],
  [320,727],[100,739],
  [103,932],[317,944],
  [314,1137],[106,1149],
  [109,1342],[311,1354],
  [308,1547],[112,1559],
] as const;

export function worldMapLayout(width: number) {
  const actualWidth = Math.max(244, width || 360);
  const compact = actualWidth < 700;
  const height = compact ? 1730 : Math.round(actualWidth * 0.80);
  const baseWidth = compact ? 420 : 1000;
  const baseHeight = compact ? 1730 : 800;
  const targetWidth = compact ? Math.min(124, Math.floor(actualWidth * 0.43)) : Math.min(156, Math.floor(actualWidth * 0.16));
  return {
    width: actualWidth, height, compact, targetWidth,
    positions: (compact ? atlasPortrait : atlasLandscape).map(([x, y]) => ({
      x: Math.round(x / baseWidth * actualWidth),
      y: Math.round(y / baseHeight * height),
    })),
  };
}

// Reserved space above the preschool stages for a readable in-map island title.
export const PRESCHOOL_MAP_TITLE_INSET = 86;

export function compactIslandStageMap(width:number): boolean {
  return Math.max(244,width||360) < 620;
}

/** Square checkpoint centered on the connecting route, including the
 * edge columns on narrow screens. Preserve the existing inter-row spacing. */
export function islandCheckpointLayout(width:number,point:MapPoint,marker:number,nextPoint?:MapPoint,detailedLabels=false) {
  const compact=compactIslandStageMap(width);
  const x=nextPoint?(point.x+nextPoint.x)/2:point.x;
  // A test is a more prominent landmark than a normal stage pin. Retain
  // the route center, including the edge columns on the narrowest phones.
  const edgeLimit=Math.floor(2*Math.min(x,width-x)-2);
  const size=detailedLabels
    ? Math.min(compact?68:84,Math.max(46,Math.floor(width/5)),edgeLimit)
    : Math.min(compact?56:72,Math.max(42,Math.floor(width/5)-6));
  const y=nextPoint?(point.y+nextPoint.y)/2:point.y+marker/2+size/2+8;
  return {compact,left:Math.round(x-size/2),top:Math.round(y-size/2),width:size,height:size};

}

/** Geometry of the (transparent) tappable stage title target. The visible
 * border belongs to the inner text and shrinks to its content, not a
 * full-width card. The whole target stays below its circular stage pin.
 */
export function preschoolStageLabelLayout(width:number,point:MapPoint,marker:number) {
  const compact=compactIslandStageMap(width);
  const boxWidth=Math.max(42,width/5-(compact?6:14));
  const height=compact?54:44;
  return {
    width:boxWidth,height,
    left:Math.max(1,point.x-boxWidth/2),
    top:point.y+marker/2+8,
  };
}

export type IslandStagePoint = MapPoint & {
  order: number;
  row: number;
  column: number;
};

export function islandStageLayout(width: number, stageCount = 65, topInset = 0, detailedLabels = false, normalCount = 50, extraRowGap = 0, examGap = 0): {
  height: number;
  rowHeight: number;
  positions: readonly IslandStagePoint[];
} {
  if (!Number.isInteger(stageCount) || stageCount < 1) throw new RangeError('Invalid stage count');
  if (!Number.isFinite(topInset) || topInset < 0) throw new RangeError('Invalid top inset');
  const safeWidth = Math.max(244, width || 360);
  // Five stage pins remain across each row, but compact screens need a
  // separate lane for the row title and the checkpoint after stage 05/10/etc.
  const compact = compactIslandStageMap(safeWidth);
  const rowHeight = (compact ? (detailedLabels ? 190 : 166) : (detailedLabels ? 160 : 119)) + extraRowGap;
  // Preschool alone: a wide clearing after each five-stage row accommodates
  // a large checkpoint sign and additional plush toys without overlaps.
  const groupGap = detailedLabels ? (compact ? 102 : 110) : 0;
  const areaGap = compact ? 58 : (detailedLabels ? 50 : 0);
  const positions: IslandStagePoint[] = Array.from({ length: stageCount }, (_, order) => {
    const row = Math.floor(order / 5);
    const column = row % 2 === 0 ? order % 5 : 4 - order % 5;
    return {
      order,
      row,
      column,
      x: Math.round(safeWidth * (column + 0.5) / 5),
      y: 134 + topInset + row * (rowHeight + groupGap)
        // Room for the midterm after the 25th stage and the final after the 50th.
        + (order >= normalCount / 2 ? examGap : 0) + (order >= normalCount ? examGap : 0)
        + (row >= normalCount / 5 ? areaGap : 0) + (row >= Math.max(12, (stageCount - 5) / 5) ? areaGap : 0),
    };
  });
  return {
    rowHeight,
    height: Math.ceil(positions.at(-1)!.y + (compact ? 135 : 90)),
    positions,
  };
}

export function routeThrough(points: readonly MapPoint[], curvature = 0.14): string {
  if (!points.length) return '';
  return points.slice(1).reduce((path, end, index) => {
    const start = points[index];
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;
    const drift = Math.abs(end.x - start.x) > Math.abs(end.y - start.y)
      ? Math.sign(end.x - start.x) * (end.y - start.y) * curvature
      : Math.sign(end.y - start.y) * (end.x - start.x) * curvature;
    const cx = Math.abs(end.x - start.x) > Math.abs(end.y - start.y) ? midX : midX + drift;
    const cy = Math.abs(end.x - start.x) > Math.abs(end.y - start.y) ? midY + drift : midY;
    return path + ` Q${cx} ${cy} ${end.x} ${end.y}`;
  }, `M${points[0].x} ${points[0].y}`);
}

export function islandRouteByKind(stages: readonly WorldStage[], positions: readonly IslandStagePoint[]) {
  const groups: { normal: MapPoint[]; extra: MapPoint[]; secret: MapPoint[] } = {
    normal: [], extra: [], secret: [],
  };
  stages.forEach((stage, index) => groups[stage.kind].push(positions[index]));
  return groups;
}
