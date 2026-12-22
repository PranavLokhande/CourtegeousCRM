import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
export const STAGES=['New lead','Contacted','Meeting booked','Pitch completed','Quotation sent','Negotiation','Deal won','Deal lost','On hold'];
export const PRIORITIES=['Low','Medium','High','Critical'];
export const hashToken=t=>createHash('sha256').update(t).digest('hex');
export const token=()=>randomBytes(32).toString('hex');
export function hashPassword(password){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex');}
export function verifyPassword(password,stored){try{const [salt,hash]=stored.split(':');return timingSafeEqual(scryptSync(password,salt,64),Buffer.from(hash,'hex'));}catch{return false;}}
export function fail(status,message){throw Object.assign(new Error(message),{status});}
export function money(n){return Number.isSafeInteger(n)&&n>=0&&n<=1e12;}
export function calculateQuote(items,discount=0,tax=0){
 if(!Array.isArray(items)||!items.length||items.length>50||!money(discount)||!Number.isInteger(tax)||tax<0||tax>10000)fail(400,'Invalid quotation amounts');
 let subtotal=0;
 for(const i of items){if(typeof i.name!=='string'||!i.name.trim()||i.name.length>500||!Number.isInteger(i.qty)||i.qty<1||i.qty>10000||!money(i.unit))fail(400,'Invalid line item');subtotal+=i.qty*i.unit;}
 if(!money(subtotal)||discount>subtotal)fail(400,'Discount exceeds subtotal or total too large');
 const taxable=subtotal-discount;
 const total=taxable+Number((BigInt(taxable)*BigInt(tax)+5000n)/10000n);
 if(!money(total)||total===0)fail(400,'Total must be positive and within limits');
 return {subtotal,total};
}
export const rupees=n=>'₹'+(Number(n||0)/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:process.env.DEFAULT_TIMEZONE||'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
