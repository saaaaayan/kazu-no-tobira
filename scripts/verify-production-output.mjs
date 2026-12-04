import {verifyProduction} from './release-environment.mjs';
const target=process.argv[2];
if(!target||process.argv.length!==3)throw Error('Provide the public output directory');
const m=verifyProduction(target);
console.log('Production isolation passed: '+m.releaseVersion+' '+m.version+' '+m.profile);
