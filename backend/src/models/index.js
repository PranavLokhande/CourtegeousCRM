import mongoose from 'mongoose';
import {modules} from '../config/modules.js';
const {Schema}=mongoose;
const O=Schema.Types.ObjectId;
const opts={timestamps:{createdAt:'created_at',updatedAt:'updated_at'},versionKey:'version',strict:'throw',minimize:false,optimisticConcurrency:true};
const base={org_id:{type:O,required:true,index:true},archived_at:{type:Date,default:null,index:true}};
const id=(required=false)=>({type:O,required,default:required?undefined:null});
const str=(required=false)=>({type:String,required,trim:true,default:required?undefined:'',maxlength:10000});
const money=(positive=false)=>({type:Number,required:true,default:positive?undefined:0,validate:v=>Number.isSafeInteger(v)&&v>=(positive?1:0)&&v<=1e12});
function model(name,fields,indexes=[],options={}){const s=new Schema(fields,{...opts,...options});for(const [keys,config] of indexes)s.index(keys,config);return mongoose.model(name,s,name);}
export const Organization=model('organizations',{name:str(true)});
export const Role=model('roles',{org_id:id(true),name:str(true),scope:{type:String,enum:['all','assigned','client'],required:true},permissions:{type:[String],default:[]},is_founder:{type:Boolean,default:false}},[[{org_id:1,name:1},{unique:true}]]);
export const User=model('users',{org_id:id(true),role_id:id(true),name:str(true),email:{type:String,required:true,lowercase:true,trim:true,unique:true},password_hash:{type:String,required:true,select:false},active:{type:Boolean,default:true},client_id:id(),must_change_password:{type:Boolean,default:false},mfa_secret:{type:String,default:'',select:false},mfa_pending:{type:String,default:'',select:false},mfa_enabled:{type:Boolean,default:false}},[[{org_id:1,role_id:1},{}]]);
export const Session=model('sessions',{user_id:id(true),org_id:id(true),csrf_hash:str(true),expires_at:{type:Date,required:true},revoked_at:{type:Date,default:null},device:str(),last_seen_at:{type:Date,default:Date.now}},[[{expires_at:1},{expireAfterSeconds:0}],[{user_id:1,revoked_at:1},{}]]);
export const Refresh=model('refresh_tokens',{session_id:id(true),token_hash:{type:String,required:true,unique:true},used_at:{type:Date,default:null},expires_at:{type:Date,required:true}},[[{expires_at:1},{expireAfterSeconds:0}]]);
export const Reset=model('password_resets',{user_id:id(true),token_hash:{type:String,unique:true,required:true},expires_at:{type:Date,required:true},used_at:{type:Date,default:null}},[[{expires_at:1},{expireAfterSeconds:0}]]);
const fieldsFor=def=>Object.fromEntries(def.fields.map(f=>{
 if(f.type==='ref')return [f.name,id(!!f.required)];
 if(f.type==='money')return [f.name,money(!!f.required)];
 if(f.type==='select')return [f.name,{type:String,enum:f.options,required:!!f.required,default:f.options[0]}];
 if(f.type==='date')return [f.name,{type:String,required:!!f.required,default:f.required?undefined:null}];
 return [f.name,str(!!f.required)];
}));
export const models={};
for(const [key,def] of Object.entries(modules)){
 const fields={...base,...fieldsFor(def)};
 const indexes=[[{org_id:1,archived_at:1,created_at:-1},{}]];
 for(const k of ['project_id','owner_id','client_id','server_id'])if(fields[k])indexes.push([{org_id:1,[k]:1,archived_at:1},{}]);
 if(key==='leads'){Object.assign(fields,{client_id:id(),name_key:str(true)});indexes.push([{org_id:1,name_key:1},{unique:true,partialFilterExpression:{archived_at:null}}],[{org_id:1,phone:1},{unique:true,partialFilterExpression:{archived_at:null,phone:{$gt:''}}}],[{org_id:1,email:1},{unique:true,partialFilterExpression:{archived_at:null,email:{$gt:''}}}]);}
 if(key==='projects'){fields.quote_id=id();fields.members={type:[O],default:[]};fields.billed_total=money();indexes.push([{org_id:1,quote_id:1},{unique:true,partialFilterExpression:{quote_id:{$type:'objectId'}}}]);}
 if(key==='servers')fields.agent_hash={type:String,select:false,default:''};
 if(key==='domains')indexes.push([{org_id:1,name:1},{unique:true,partialFilterExpression:{archived_at:null}}]);
 models[key]=model(key,fields,indexes);
}
const items=new Schema({name:str(true),qty:{type:Number,required:true,min:1,max:10000},unit:money()}, {_id:false});
export const Quote=model('quotations',{...base,lead_id:id(),client_id:id(),series_id:id(true),version_no:{type:Number,required:true,min:1},title:str(true),items:{type:[items],required:true},subtotal:money(),discount:money(),tax_bps:money(),total:money(true),status:{type:String,enum:['Draft','Sent','Accepted','Superseded','Rejected','Void'],default:'Draft'},valid_until:{type:String,default:null},notes:str(),owner_id:id(true)},[[{org_id:1,series_id:1,version_no:1},{unique:true}],[{org_id:1,series_id:1},{unique:true,partialFilterExpression:{status:'Accepted'}}]]);
export const Invoice=model('invoices',{...base,project_id:id(true),number:{type:String,required:true},name:str(true),subtotal:money(true),tax_bps:money(),total:money(true),paid:money(),due_date:str(true),status:{type:String,enum:['Draft','Issued','Void'],default:'Draft'}},[[{org_id:1,number:1},{unique:true}],[{org_id:1,project_id:1},{}]]);
export const Payment=model('payments',{org_id:id(true),invoice_id:id(true),amount:money(true),method:str(true),reference:str(),received_on:str(true),idempotency_key:str(true),created_by:id(true),reversed_at:{type:Date,default:null},reversed_by:id(),reversal_reason:str()},[[{org_id:1,idempotency_key:1},{unique:true}],[{org_id:1,invoice_id:1},{}]]);
export const Activity=model('lead_activities',{org_id:id(true),lead_id:id(true),author_id:id(true),kind:str(true),body:str(true)},[[{org_id:1,lead_id:1,created_at:-1},{}]]);
export const Comment=model('ticket_comments',{org_id:id(true),ticket_id:id(true),author_id:id(true),body:str(true),internal:{type:Boolean,default:false}},[[{org_id:1,ticket_id:1,created_at:1},{}]]);
export const Approval=model('approvals',{...base,name:str(true),project_id:id(),category:str(true),description:str(true),status:{type:String,enum:['Pending','Approved','Rejected'],default:'Pending'},requested_by:id(true),decided_by:id(),decision_note:str()});
export const Audit=model('audit_logs',{org_id:id(true),user_id:id(),action:str(true),resource:str(true),resource_id:str(),details:{type:Schema.Types.Mixed,default:{}}},[[{org_id:1,created_at:-1},{}]]);
export const Notification=model('notifications',{org_id:id(true),user_id:id(true),kind:str(true),title:str(true),body:str(true),dedupe_key:str(true),read_at:{type:Date,default:null}},[[{user_id:1,dedupe_key:1},{unique:true}],[{user_id:1,created_at:-1},{}]]);
export const EmailLog=model('email_logs',{org_id:id(true),recipient:str(true),subject:str(true),status:{type:String,default:'Queued'},error:str()});
export const AIMessage=model('ai_messages',{org_id:id(true),user_id:id(true),question:str(true),answer:str(true),model:str(),input_tokens:{type:Number,default:0},output_tokens:{type:Number,default:0}},[[{org_id:1,user_id:1,created_at:-1},{}]]);
export const Metric=model('metrics',{org_id:id(true),server_id:id(true),cpu:Number,memory:Number,disk:Number,load:Number,checks:{type:[Schema.Types.Mixed],default:[]},recorded_at:{type:Date,default:Date.now}},[[{server_id:1,recorded_at:-1},{}],[{recorded_at:1},{expireAfterSeconds:30*86400}]]);
export const Document=model('documents',{...base,project_id:id(true),name:str(true),mime:str(true),size:money(true),storage_key:str(true),uploaded_by:id(true)});
export const allModels=[Organization,Role,User,Session,Refresh,Reset,...Object.values(models),Quote,Invoice,Payment,Activity,Comment,Approval,Audit,Notification,EmailLog,AIMessage,Metric,Document];
export function serialize(v){if(v===null||v===undefined)return v;if(v instanceof Date)return v.toISOString();if(v instanceof mongoose.Types.ObjectId)return v.toString();if(Array.isArray(v))return v.map(serialize);if(typeof v==='object'){const x=typeof v.toObject==='function'?v.toObject():v;const out={};for(const [k,value] of Object.entries(x)){if(['password_hash','agent_hash','csrf_hash','token_hash','mfa_secret','mfa_pending','storage_key','__v'].includes(k))continue;out[k==='_id'?'id':k]=serialize(value);}return out;}return v;}
