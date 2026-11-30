import {cpSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';

// Keep the verified Expo base path working at both the GitHub project URL
// and the custom-domain root, without changing approved art or questions.
export function addLegacyPathAlias(directory) {
  const alias=resolve(directory,'kazu-no-tobira');
  const entries=readdirSync(directory).filter(name=>name!=='kazu-no-tobira');
  mkdirSync(alias,{recursive:true});
  for(const name of entries)cpSync(resolve(directory,name),resolve(alias,name),{recursive:true,force:true});
}
