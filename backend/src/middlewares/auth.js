import {Session,User,Role,serialize} from '../models/index.js';
import {verifyAccess,hash,equal} from '../utils/security.js';
import {fail} from '../utils/core.js';
export const can=(u,p)=>u.permissions.includes('*')||u.permissions.includes(p);
export const need=(u,p)=>{if(!can(u,p))fail(403,'Permission denied');};
export const founder=u=>{if(!u.is_founder)fail(403,'Founder access required');};
export async function loadUser(id){const u=await User.findOne({_id:id,active:true}).lean();if(!u)return null;const r=await Role.findOne({_id:u.role_id,org_id:u.org_id}).lean();if(!r)return null;return {...u,id:u._id,role_name:r.name,scope:r.scope,permissions:r.permissions,is_founder:r.is_founder};}
export const publicUser=u=>({id:String(u._id),org_id:String(u.org_id),name:u.name,email:u.email,role:u.role_name,permissions:u.permissions,scope:u.scope,is_founder:u.is_founder,client_id:u.client_id?String(u.client_id):null,must_change_password:u.must_change_password,mfa_enabled:u.mfa_enabled});
export async function authenticate(req,res,next){let payload;try{payload=verifyAccess(req.cookies.cos2_access||'');}catch{fail(401,'Sign in required');}
 const s=await Session.findOne({_id:payload.sid,user_id:payload.sub,revoked_at:null,expires_at:{$gt:new Date()}}).lean();
 if(!s)fail(401,'Session expired');
 const u=await loadUser(payload.sub);if(!u||String(u.org_id)!==String(s.org_id))fail(401,'Session expired');
 req.user=u;req.session=s;next();
}
export function csrf(req,res,next){if(!['GET','HEAD','OPTIONS'].includes(req.method))checkCsrf(req,req.session);next();}
export function checkCsrf(req,s){const t=req.get('x-csrf-token');if(!t||!equal(hash(t),s.csrf_hash))fail(403,'Invalid CSRF token');}
export function requirePassword(req,res,next){if(req.user.must_change_password)fail(403,'Change temporary password first');next();}
