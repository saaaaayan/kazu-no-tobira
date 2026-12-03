/** Reconstruct only the pixels occupied by baked-in map annotations.
 * Use real neighboring terrain on both axes; shorter spans carry more weight.
 * The original pixels outside the mask are never changed. */
export function restoreMapBackground(data:Uint8ClampedArray,mask:Uint8ClampedArray,width:number,height:number):void{
 if(data.length!==width*height*4||mask.length!==data.length)throw new RangeError('Invalid map dimensions');
 const source=new Uint8ClampedArray(data);
 const horizontalSpan=new Uint16Array(width*height);
 const hidden=(p:number)=>mask[p*4+3]>0;
 const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
 // Interpolate between the nearest intact pixels on each horizontal scan line.
 for(let y=0;y<height;y++){
  for(let x=0;x<width;){
   const p=y*width+x;
   if(!hidden(p)){x++;continue;}
   const first=x;
   while(x<width&&hidden(y*width+x))x++;
   const last=x-1,left=first-1,right=x;
   if(left<0&&right>=width)continue;
   const l=(y*width+(left>=0?left:right))*4,r=(y*width+(right<width?right:left))*4;
   const span=last-first+2;
   for(let k=first;k<=last;k++){
    const i=y*width+k,j=i*4,t=(k-first+1)/span;
    horizontalSpan[i]=span;
    for(let ch=0;ch<3;ch++)data[j+ch]=mix(source[l+ch],source[r+ch],t);
   }
  }
 }
 // Vertical interpolation preserves the nearby sky/cloud/terrain tone instead of
 // imposing a rectangular cloud texture. Prefer the shorter intact-pixel span.
 for(let x=0;x<width;x++){
  for(let y=0;y<height;){
   if(!hidden(y*width+x)){y++;continue;}
   const first=y;
   while(y<height&&hidden(y*width+x))y++;
   const last=y-1,top=first-1,bottom=y;
   if(top<0&&bottom>=height)continue;
   const a=((top>=0?top:bottom)*width+x)*4,b=((bottom<height?bottom:top)*width+x)*4;
   const span=last-first+2;
   for(let k=first;k<=last;k++){
    const i=k*width+x,j=i*4,t=(k-first+1)/span;
    const hs=horizontalSpan[i],weight=hs?hs*hs/(hs*hs+span*span):1;
    for(let ch=0;ch<3;ch++)data[j+ch]=mix(data[j+ch],mix(source[a+ch],source[b+ch],t),weight);
   }
  }
 }
}
