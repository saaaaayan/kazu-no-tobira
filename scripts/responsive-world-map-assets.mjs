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
export const previousFinalParchmentWorldMapAssets = [{"filename":"world-map-final-20261130.webp","width":1672,"height":941,"bytes":773662,"sha256":"4d7b447c93cac2462307667791dbfd52fc3646b26d63ff8101fb2c1c92390609"}];
export const previousDecember3WorldMapAssets = [...previousFinalParchmentWorldMapAssets,{"filename":"world-map-portrait-20261203.webp","width":887,"height":1774,"bytes":565594,"sha256":"9d8cd3c54a37edfd5d129cf661e29a244213b670399747159601569d6b40611e"}];
export const responsiveWorldMapAssets = [
  {
    "key": "pc",
    "filename": "approved-world-pc-20261204.webp",
    "width": 1881,
    "height": 1330,
    "bytes": 3146712,
    "sha256": "32266ca936a9734176609865f54000cebda490fcb7b8b5119365ddcf7bedd0ac",
    "chunks": 9
  },
  {
    "key": "mobile",
    "filename": "approved-world-mobile-20261204.webp",
    "width": 1169,
    "height": 2618,
    "bytes": 3646058,
    "sha256": "58efa7a7f048321af98066a416d4e35bee970e1816f64cb76a5f3fa84efd9d70",
    "chunks": 10
  }
];
export function verifyResponsiveWorldMap(bytes,spec) {
  if(spec.filename.endsWith('.webp')) {
    if(bytes.toString('ascii',8,16)==='WEBPVP8L') {
      const d=bytes.readUInt32LE(21);
      if(bytes.length!==spec.bytes || bytes.toString('ascii',0,4)!=='RIFF' || bytes.readUInt32LE(4)+8!==bytes.length || bytes[20]!==0x2f || (d&0x3fff)+1!==spec.width || ((d>>>14)&0x3fff)+1!==spec.height || createHash('sha256').update(bytes).digest('hex')!==spec.sha256) throw new Error('Approved lossless map differs from source: '+spec.filename);
      return bytes;
    }
    if(bytes.length!==spec.bytes || bytes.toString('ascii',0,4)!=='RIFF' || bytes.toString('ascii',8,16)!=='WEBPVP8 ' || bytes.readUInt32LE(4)+8!==bytes.length || bytes.subarray(23,26).toString('hex')!=='9d012a' || (bytes.readUInt16LE(26)&0x3fff)!==spec.width || (bytes.readUInt16LE(28)&0x3fff)!==spec.height || createHash('sha256').update(bytes).digest('hex')!==spec.sha256)
      throw new Error('Approved parchment map differs from source: '+spec.filename);
    return bytes;
  }
  if(bytes.length!==spec.bytes || bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a' || bytes.readUInt32BE(16)!==spec.width || bytes.readUInt32BE(20)!==spec.height || createHash('sha256').update(bytes).digest('hex')!==spec.sha256)
    throw new Error('Approved responsive world map differs from source: '+spec.filename);
  return bytes;
}
export function materializeResponsiveWorldMaps(root) {
  materializeLayeredWorldMaps(root);
  for(const spec of responsiveWorldMapAssets) {
    const target=resolve(root,'public',spec.filename);
    if(existsSync(target)){try{verifyResponsiveWorldMap(readFileSync(target),spec);continue;}catch{}}
    const parts=Array.from({length:spec.chunks},(_,i)=>readFileSync(resolve(root,'assets/world-map-approved-20261204',spec.key,'part'+String(i).padStart(2,'0')+'.bin')));
    writeFileSync(target,verifyResponsiveWorldMap(Buffer.concat(parts),spec));
  }
  for(const spec of previousResponsiveWorldMapAssets) {
    const target=resolve(root,'public',spec.filename);
    if(existsSync(target)) {try {verifyResponsiveWorldMap(readFileSync(target),spec);continue;} catch {}}
    const parts=Array.from({length:spec.chunks},(_,i)=>readFileSync(resolve(root,'assets/world-map-responsive-20261124',spec.key,'part'+String(i).padStart(2,'0')+'.bin')));
    writeFileSync(target,verifyResponsiveWorldMap(Buffer.concat(parts),spec));
  }
}

// User-approved additive artwork and indexed annotation layers (2026-12-04).
export const layeredWorldMapAssets=[
  {
    "key": "pc",
    "filename": "world-pc-background-patch-20261204.webp",
    "width": 1881,
    "height": 1330,
    "bytes": 652946,
    "sha256": "b5978cff7f21ab7e13c83003f7f1febdab869f351e5b56306a5104d2bbbbc488",
    "chunks": 4
  },
  {
    "key": "mobile",
    "filename": "world-mobile-background-patch-20261204.webp",
    "width": 1169,
    "height": 2618,
    "bytes": 664254,
    "sha256": "c40349dc8a3e098b0a97407251f4a3106ac1cfed1fbec4a70cfa4f3fb0696102",
    "chunks": 4
  },
  {
    "key": "pc",
    "filename": "world-pc-final-annotations-20261204.webp",
    "width": 1881,
    "height": 1330,
    "bytes": 406240,
    "sha256": "2e4691171687e951a3058b1dad8077eeec7f66b4efbc89a4ef75dce06178ff32",
    "chunks": 3,
    "final": true
  },
  {
    "key": "pc",
    "filename": "world-pc-final-index-20261204.png",
    "width": 1881,
    "height": 1330,
    "bytes": 27362,
    "sha256": "f7a0f0acaf6b68431c539cd18ef4fe2c5d6520f8fea86ad28acdee1d902cc683",
    "final": true
  },
  {
    "key": "mobile",
    "filename": "world-mobile-final-annotations-20261204.webp",
    "width": 1169,
    "height": 2618,
    "bytes": 487894,
    "sha256": "66b2bfb9400a16ef1699d1dbe1183382d21321785b78178b00a68adb13a6ebf6",
    "chunks": 3,
    "final": true
  },
  {
    "key": "mobile",
    "filename": "world-mobile-final-index-20261204.png",
    "width": 1169,
    "height": 2618,
    "bytes": 32157,
    "sha256": "5d2090b74c17e9051b00d7f3968295db2c0266c850390c4bcf746924e5f1314f",
    "final": true
  }
];
export function materializeLayeredWorldMaps(root){
 for(const spec of layeredWorldMapAssets){
  const dir=resolve(root,spec.final?'assets/world-map-final-20261204':'assets/world-map-layered-20261204',spec.key);
  const bytes=spec.chunks?Buffer.concat(Array.from({length:spec.chunks},(_,i)=>readFileSync(resolve(dir,'part'+String(i).padStart(2,'0')+'.bin')))):readFileSync(resolve(dir,'index.png'));
  writeFileSync(resolve(root,'public',spec.filename),verifyResponsiveWorldMap(bytes,spec));
 }
}
