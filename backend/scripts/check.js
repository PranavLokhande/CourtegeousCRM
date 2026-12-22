import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
async function scan(dir){for(const ent of await readdir(dir,{withFileTypes:true})){const p=dir+'/'+ent.name;if(ent.isDirectory())await scan(p);else if(p.endsWith('.js')){const r=spawnSync(process.execPath,['--check',p],{stdio:'inherit'});if(r.status)process.exit(r.status);}}}
await scan('src');await scan('scripts');console.log('Backend syntax checked.');
