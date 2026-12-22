import {randomBytes,createHash,createCipheriv,createDecipheriv,timingSafeEqual} from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
export const token=()=>randomBytes(32).toString('hex');
export const hash=t=>createHash('sha256').update(String(t)).digest('hex');
export function equal(a,b){try{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}catch{return false;}}
export const hashPassword=p=>argon2.hash(p,{type:argon2.argon2id,memoryCost:19456,timeCost:2,parallelism:1});
export const verifyPassword=(p,h)=>argon2.verify(h,p).catch(()=>false);
function key(){const k=Buffer.from(process.env.DATA_ENCRYPTION_KEY||'','hex');if(k.length!==32)throw new Error('DATA_ENCRYPTION_KEY must be a 64-character random hex key');return k;}
export function encrypt(text){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);const enc=Buffer.concat([cipher.update(text,'utf8'),cipher.final()]);return [iv,cipher.getAuthTag(),enc].map(b=>b.toString('hex')).join('.');}
export function decrypt(text){const [iv,tag,enc]=text.split('.').map(v=>Buffer.from(v,'hex'));const cipher=createDecipheriv('aes-256-gcm',key(),iv);cipher.setAuthTag(tag);return Buffer.concat([cipher.update(enc),cipher.final()]).toString('utf8');}
export function validateSecrets(){if((process.env.JWT_SECRET||'').length<48)throw new Error('Set JWT_SECRET to a cryptographically random value of at least 48 characters');key();if(process.env.NODE_ENV==='production'&&!String(process.env.APP_URL||'').startsWith('https://'))throw new Error('Production APP_URL must use HTTPS');}
const issuer='courtegeous-crm-v2',audience='courtegeous-browser';
export function accessToken(user,session){return jwt.sign({sub:String(user._id),sid:String(session._id)},process.env.JWT_SECRET,{algorithm:'HS256',issuer,audience,expiresIn:'15m'});}
export function verifyAccess(value){return jwt.verify(value,process.env.JWT_SECRET,{algorithms:['HS256'],issuer,audience});}
