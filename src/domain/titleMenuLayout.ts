// One coordinate grid governs artwork and interactive controls.
export const titleMenuLayout = {
  resume:{x:276,y:784,w:896,h:80},
  intro:{x:276,y:878,w:896,h:80},
  players:{x:276,y:972,w:441,h:80},
  titles:{x:731,y:972,w:441,h:80},
} as const;
export const titleMenuArtTop=772;
export const titleMenuArtHeight=294;
export const titleMenuLabel={main:37,secondary:30,caption:20,iconColumn:74,textColumn:222,gap:12} as const;

// Approved mobile artwork contains only the title and scenery; the account UI
// and touch controls are independent. Its full width is always visible.
export const portraitTitleAspectRatio=941/835;
export function isPortraitTitleLayout(width:number,height:number):boolean{
  return height>width&&width<=1100;
}
