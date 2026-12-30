import {formatMathText,type MathPart} from './mathNotation.ts';

/** Presentation-only marker for an actual square hole, never an OS font glyph.
 * Splitting source at every literal □ keeps its original text intact while
 * allowing an evenly sized, vertically centered native square in the UI.
 * The marker does not change answers, question IDs or mathematical notation.
 */
export type DisplayMathPart=MathPart|{kind:'square';text:'□'}|{kind:'shape';text:ShapeGlyph};

/** Shapes used as unknowns (●＋▲＝10). A font draws ● much smaller than ▲, so they are drawn
 * here in one 24×24 box, to the same size as the square hole. */
export type ShapeGlyph='○'|'●'|'△'|'▲'|'■';
const circle='<circle cx="12" cy="12" r="10.5"',triangle='<path d="M12 1.5 L22.8 21 H1.2 Z"';
const solid=' fill="currentColor"/>',hollow=' fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>';
const shapes:Record<ShapeGlyph,string>={'○':circle+hollow,'●':circle+solid,'△':triangle+hollow,'▲':triangle+solid,
  '■':'<rect x="2" y="2" width="20" height="20" rx="1"'+solid};
export const shapeSvg=(glyph:ShapeGlyph)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'+shapes[glyph]+'</svg>';

export function displayMathParts(value:string,format=true):DisplayMathPart[]{
  const plain=(chunk:string):DisplayMathPart[]=>format?formatMathText(chunk):[{kind:'text',text:chunk}];
  if(!/[□○●△▲■]/.test(value))return plain(value);
  const out:DisplayMathPart[]=[];
  // The captured glyphs are the odd pieces.
  value.split(/([□○●△▲■])/).forEach((chunk,i)=>{
    if(i%2)out.push(chunk==='□'?{kind:'square',text:'□'}:{kind:'shape',text:chunk as ShapeGlyph});
    else if(chunk)out.push(...plain(chunk));
  });
  return out;
}
