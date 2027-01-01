// Development builds only: the same environment strip as the test site, in the development colour.
// Production builds never call this.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stagingBannerScript } from './staging-banner.mjs';

const css='#kazu-staging-banner,.kazu-staging-dialog-banner{box-sizing:border-box;position:sticky;top:0;z-index:2147483647;flex:0 0 32px;min-height:32px;width:100%;background:#1f7a4d;color:#fff;font:700 14px/32px system-ui,sans-serif;text-align:center;letter-spacing:.06em;border-bottom:1px solid #fbbf24;pointer-events:none}.kazu-staging-dialog-banner{display:block;height:32px}.kazu-staging-dialog-banner[hidden]{display:none!important}dialog[data-kazu-staging-fullscreen]>iframe{height:calc(100% - 32px)!important}body.kazu-staging-game{display:flex!important;flex-direction:column!important}body.kazu-staging-game>#root{flex:1 1 0%!important;min-height:0!important;height:auto!important}';

// Call before hashing the pages.
export function addDevelopmentBanner(target,version,releaseVersion){
  writeFileSync(resolve(target,'development-environment.css'),css);
  writeFileSync(resolve(target,'development-environment.js'),stagingBannerScript);
  const link='<link rel="stylesheet" href="/development-environment.css?build='+version.slice(0,8)+'">';
  const script='<script src="/development-environment.js?build='+version.slice(0,8)+'"></script>';
  const banner='<div id="kazu-staging-banner" data-environment-strip role="note">開発環境 ／ ver. '+releaseVersion+'</div>';
  for(const file of ['index.html','admin/index.html','account/index.html','account/'+version+'/index.html']){
    const path=resolve(target,file),gamePage=file==='index.html';
    let html=readFileSync(path,'utf8');
    if(!/<\/head>/i.test(html)||!/<body(?:\s[^>]*)?>/i.test(html))throw new Error('Missing page shell for the development marker: '+file);
    html=html.replace(/<\/head>/i,link+'</head>').replace(/<body(?:\s[^>]*)?>/i,tag=>{
      if(gamePage)tag=/\bclass\s*=\s*["']/i.test(tag)?tag.replace(/\bclass\s*=\s*(["'])/i,(_match,quote)=>'class='+quote+'kazu-staging-game '):tag.replace(/>$/,' class="kazu-staging-game">');
      return tag+banner+script;
    });
    writeFileSync(path,html);
  }
}
