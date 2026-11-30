import {cpSync,mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
export function buildLearnerAccount(target,{enabled=false,production=false,inviteOnly=false,registrationTest=false}={}){
  if(!enabled)return false;
  if(!production&&!inviteOnly&&!registrationTest)throw new Error('Live account pages are forbidden in the recordless prototype.');
  const out=resolve(target,'account');
  if(existsSync(out))throw new Error('Account route already exists.');
  mkdirSync(out,{recursive:true});
  for(const file of ['index.html','account.css','screen.mjs'])cpSync(new URL('../account/'+file,import.meta.url),resolve(out,file));
  if(inviteOnly&&registrationTest)throw new Error('Conflicting registration modes.');
  if(registrationTest){
    const html=readFileSync(resolve(out,'index.html'),'utf8').replace('<p class="eyebrow">アカウント・保護者の方へ</p>','<p class="eyebrow">開発中・無料アカウント登録テスト</p><p>開発中のため、機能や教材は順次更新されます。</p>');
    writeFileSync(resolve(out,'index.html'),html);
  }
  if(inviteOnly){
    const html=readFileSync(resolve(out,'index.html'),'utf8')
      .replace('<p class="eyebrow">アカウント・保護者の方へ</p>','<p class="eyebrow">招待制・開発者限定テスト</p><p>一般登録はまだ開始していません。招待済みのアカウントでお試しください。</p>')
      .replace('<body>','<body data-invite-only="true">')
      .replace('<button class="secondary" data-screen="signup">無料のアカウントを作る</button>','<button class="secondary" data-screen="registration-info">無料ユーザー登録</button>')
      .replace('<button class="text" data-screen="resend">確認メールが届かない方</button>','');
    writeFileSync(resolve(out,'index.html'),html);
  }
  const source=readFileSync(new URL('../src/domain/learnerAccount.web.ts',import.meta.url),'utf8');
  writeFileSync(resolve(out,'client.mjs'),stripTypeScriptTypes(source,{mode:'strip'}));
  return true;
}
if(import.meta.main)buildLearnerAccount(process.argv[2],{enabled:process.env.LEARNER_AUTH_READY==='true',production:process.argv[3]==='--production'});
