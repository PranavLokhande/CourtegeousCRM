import {readFile,writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
const root=new URL('../../',import.meta.url);
const example=await readFile(new URL('.env.example',root),'utf8');
const env=example.replace(/^JWT_SECRET=.*$/m,'JWT_SECRET='+randomBytes(48).toString('hex')).replace(/^DATA_ENCRYPTION_KEY=.*$/m,'DATA_ENCRYPTION_KEY='+randomBytes(32).toString('hex')).replace(/^FOUNDER_(ONE|TWO)_PASSWORD=.*$/gm,(_,n)=>'FOUNDER_'+n+'_PASSWORD='+randomBytes(18).toString('base64url')+'-Aa9');
try{await writeFile(new URL('.env',root),env,{flag:'wx',mode:0o600});console.log('Created root .env. Edit founder emails/passwords before seed. Keep .env private.');}catch(e){if(e.code==='EEXIST')console.log('Existing .env preserved.');else throw e;}
