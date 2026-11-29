import { createHash } from 'node:crypto';
import { existsSync,readFileSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
export const previousResponsiveWorldMapAssets = [
  {
    "key": "pc",
    "filename": "world-map-pc-20261124.png",
    "width": 1672,
    "height": 941,
    "bytes": 3127684,
    "sha256": "ca94289b5fbc0474be31e181c1ecf8daf54e313de8418f0b6c11b6ff1f44fef7",
    "chunks": 7
  },
  {
    "key": "mobile",
    "filename": "world-map-mobile-20261124.png",
    "width": 882,
    "height": 1780,
    "bytes": 2755048,
    "sha256": "f57bb95b02e1931932c0ad9fcca16ec929854c8a326d69385e12b041e277e472",
    "chunks": 6
  }
];
export const previousParchmentWorldMapAssets = [{"filename":"world-map-20261130.webp","width":1672,"height":941,"bytes":621900,"sha256":"ab21fe31b4a688c88cfc491bf9633054e8d665d4071210185eba35cee8717b95"}];
export const responsiveWorldMapAssets = [{"filename":"world-map-title-only-20261130.webp","width":1672,"height":941,"bytes":2512788,"sha256":"9e817006bbc8bdb5bc4832469d25af0efca3f19c4c64381c1fcd61029209d581"}];
export function verifyResponsiveWorldMap(bytes,spec) {
  if(spec.filename.endsWith('.webp')) {
    const chunk=bytes.toString('ascii',12,16);
    const lossless=chunk==='VP8L' && bytes[20]===0x2f;
    const lossy=chunk==='VP8 ' && bytes.subarray(23,26).toString('hex')==='9d012a';
    const bits=lossless?bytes.readUInt32LE(21):0;
    const width=lossless?(bits&0x3fff)+1:lossy?bytes.readUInt16LE(26)&0x3fff:0;
    const height=lossless?((bits>>>14)&0x3fff)+1:lossy?bytes.readUInt16LE(28)&0x3fff:0;
    if(bytes.length!==spec.bytes || bytes.toString('ascii',0,4)!=='RIFF' || bytes.toString('ascii',8,12)!=='WEBP' || bytes.readUInt32LE(4)+8!==bytes.length || width!==spec.width || height!==spec.height || createHash('sha256').update(bytes).digest('hex')!==spec.sha256)
      throw new Error('Approved parchment map differs from source: '+spec.filename);
    return bytes;
  }
  if(bytes.length!==spec.bytes || bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a' || bytes.readUInt32BE(16)!==spec.width || bytes.readUInt32BE(20)!==spec.height || createHash('sha256').update(bytes).digest('hex')!==spec.sha256)
    throw new Error('Approved responsive world map differs from source: '+spec.filename);
  return bytes;
}
export function materializeResponsiveWorldMaps(root) {
  for(const spec of responsiveWorldMapAssets) verifyResponsiveWorldMap(readFileSync(resolve(root,'public',spec.filename)),spec);
  for(const spec of previousResponsiveWorldMapAssets) {
    const target=resolve(root,'public',spec.filename);
    if(existsSync(target)) {try {verifyResponsiveWorldMap(readFileSync(target),spec);continue;} catch {}}
    const parts=Array.from({length:spec.chunks},(_,i)=>readFileSync(resolve(root,'assets/world-map-responsive-20261124',spec.key,'part'+String(i).padStart(2,'0')+'.bin')));
    writeFileSync(target,verifyResponsiveWorldMap(Buffer.concat(parts),spec));
  }
}
