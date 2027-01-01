import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Without a top-level 404.html, Cloudflare Pages answers a missing file with
// index.html and status 200. During a deployment that puts HTML under a script
// URL, which the browser then keeps for hours and the screen stays white.
export function writeNotFoundPage(directory){
  writeFileSync(resolve(directory,'404.html'),'<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>ページがありません | 数のトビラ</title></head><body style="font-family:system-ui,sans-serif;text-align:center;padding:3rem 1rem"><h1>ページがありません</h1><p><a href="/">数のトビラを開く</a></p></body></html>\n');
}
