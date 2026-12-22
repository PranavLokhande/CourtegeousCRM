import {models,User,serialize} from '../models/index.js';
import {modules} from '../config/modules.js';
import {need} from '../middlewares/auth.js';
import {fail,money} from '../utils/core.js';
export const oid=v=>{if(typeof v!=='string'||!/^[a-f0-9]{24}$/i.test(v))fail(400,'Invalid record ID');return v;};
export const dateValue=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail(400,'Invalid date');return v;};
export const base=u=>({org_id:u.org_id,archived_at:null});
export async function projectIds(u){if(u.scope==='all')return null;return models.projects.distinct('_id',{...base(u),...(u.scope==='client'?{client_id:u.client_id||null}:{$or:[{owner_id:u._id},{members:u._id}]})});}
export async function scoped(u,key,archived=false){
 const q={org_id:u.org_id,archived_at:archived?{$ne:null}:null};if(u.scope==='all')return q;
 const scope=modules[key]?.scope||'projectChild';const pids=await projectIds(u);
 if(scope==='project')q._id={$in:pids};
 else if(scope==='projectChild')q.project_id={$in:pids};
 else if(scope==='owner')q.owner_id=u.scope==='client'?null:u._id;
 else if(scope==='client')q.$or=u.scope==='client'?[{_id:u.client_id||null}]:[{owner_id:u._id},{_id:{$in:await models.projects.distinct('client_id',{_id:{$in:pids},...base(u)})}}];
 else if(scope==='server'||scope==='serverChild'){const ids=await models.applications.distinct('server_id',{...base(u),project_id:{$in:pids}});q[scope==='server'?'_id':'server_id']={$in:ids};}
 return q;
}
export async function record(u,key,id,{write=false,archived=false,session}={}){
 if(!models[key])fail(404,'Unknown module');need(u,key+(write?':write':':read'));const q=await scoped(u,key,archived);const row=await models[key].findOne({...q,_id:oid(id)}).session(session||null);if(!row)fail(404,'Record not found');return row;
}
export function safe(u,key,row){const r=serialize(row);if(!u.is_founder){if(!u.permissions.includes('invoices:read')&&!u.permissions.includes('quotations:read')&&!u.permissions.includes('expenses:read')&&key!=='leads')for(const k of ['contract_amount','budget_amount','billed_total','amount','monthly_cost','renewal_cost','value','base_amount','initial_amount'])delete r[k];if(key==='servers'&&u.scope!=='all'){delete r.host;delete r.notes;}if(u.scope==='client'){delete r.repository;delete r.owner_id;delete r.members;delete r.budget_amount;delete r.billed_total;delete r.notes;delete r.resolution;}}return r;}
export async function input(u,key,body,old,session){
 if(!body||Array.isArray(body)||typeof body!=='object')fail(400,'Invalid input');
 const def=modules[key],out={};const map=new Map(def.fields.map(f=>[f.name,f]));
 for(const k of Object.keys(body)){if(!map.has(k))fail(400,'Unknown field: '+k);}
 for(const f of def.fields){
 let v=body[f.name];if(v===undefined){if(!old&&f.required)fail(400,f.label+' is required');continue;}
 if(v===''||v===null){if(f.required)fail(400,f.label+' is required');out[f.name]=f.type==='money'?0:['ref','date'].includes(f.type)?null:'';continue;}
 if(f.type==='money'){if(!money(v)||(f.required&&v===0))fail(400,'Invalid '+f.label);}
 else if(f.type==='date')v=dateValue(v);
 else if(f.type==='ref'){oid(v);if(f.target==='users'){if(!await User.exists({_id:v,org_id:u.org_id,active:true,client_id:null}).session(session||null))fail(400,'Invalid assignee');}
 else if(!await models[f.target].exists({...await scoped(u,f.target),_id:v}).session(session||null))fail(400,'Invalid '+f.label);}
 else {if(typeof v!=='string'||v.length>(f.type==='textarea'?10000:500))fail(400,'Invalid '+f.label);v=v.trim();if(f.required&&!v)fail(400,f.label+' is required');if(f.type==='select'&&!f.options.includes(v))fail(400,'Invalid '+f.label);if(f.type==='email'){v=v.toLowerCase();if(!/^\S+@\S+\.\S+$/.test(v))fail(400,'Invalid email');}}
 out[f.name]=v;
 }
 if(u.scope==='client'){if(key!=='tickets'||old)fail(403,'Client action not allowed');for(const k of Object.keys(out))if(!['project_id','name','description','category','priority'].includes(k))fail(403,'Field not allowed');out.status='Open';out.coverage='Review required';}
 if(!old&&['leads','contacts','clients','projects'].includes(key)&&!out.owner_id)out.owner_id=u._id;
 if(u.scope==='assigned'){
  if(!old&&!['leads','contacts','tickets','tasks'].includes(key))fail(403,'Creation not allowed');
  if(out.owner_id&&String(out.owner_id)!==String(u._id)&&String(out.owner_id)!==String(old?.owner_id))fail(403,'Cannot reassign owner');
  if(old&&['tasks','tickets'].includes(key)){for(const k of Object.keys(out))if(!['status','resolution','description','priority'].includes(k)&&String(out[k]??'')!==String(old[k]??''))fail(403,'Field not editable');if(key==='tickets'&&['Closed','Resolved'].includes(out.status))fail(403,'Founder approval required to close or resolve');}
  if(['projects','servers','applications','domains','warranties','commitments','milestones','contracts','expenses'].includes(key))fail(403,'Founder or full-scope role required');
 }
 if(old&&out.project_id!==undefined&&String(out.project_id)!==String(old.project_id))fail(409,'Project association is immutable');
 if(key==='leads'){if(old?.stage==='Deal won')fail(409,'Converted lead is locked');if(out.stage==='Deal won')fail(409,'Accept quotation to win lead');if((out.stage||old?.stage)==='Deal lost'&&!(out.lost_reason||old?.lost_reason))fail(400,'Lost reason required');if(out.name)out.name_key=out.name.toLowerCase().replace(/\s+/g,' ');if(out.phone)out.phone=out.phone.replace(/[^+\d]/g,'');}
 if(key==='projects'&&old){if(old.quote_id&&(out.contract_amount!==undefined&&out.contract_amount!==old.contract_amount||out.client_id&&String(out.client_id)!==String(old.client_id)))fail(409,'Accepted contract is locked');if(out.contract_amount!==undefined&&out.contract_amount<old.billed_total)fail(409,'Contract cannot be below issued invoices');}
 if(key==='domains'&&out.name)out.name=out.name.toLowerCase();
 const start=out.start_date??old?.start_date,end=out.end_date??old?.end_date;if(start&&end&&start>end)fail(400,'Expiry is before start date');
 return out;
}
