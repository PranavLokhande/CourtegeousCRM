import {z} from 'zod';
import {authenticator} from 'otplib';
import QRCode from 'qrcode';
import {User,Session,Refresh,Reset} from '../models/index.js';
import {transaction} from '../config/database.js';
import {accessToken,hash,token,hashPassword,verifyPassword,encrypt,decrypt} from '../utils/security.js';
import {fail} from '../utils/core.js';
import {audit} from '../utils/audit.js';
import {loadUser,publicUser,checkCsrf} from '../middlewares/auth.js';
import {queueEmail} from '../services/mail.js';
const sevenDays=7*86400000;
const cookie={httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/'};
const validPassword=z.string().min(12).max(200);
function setCookies(res,u,s,refresh,csrf){
 res.cookie('cos2_access',accessToken(u,s),{...cookie,maxAge:15*60000});
 res.cookie('cos2_refresh',refresh,{...cookie,path:'/api/auth',maxAge:Math.max(0,s.expires_at.getTime()-Date.now())});
 res.cookie('cos2_csrf',csrf,{...cookie,httpOnly:false,maxAge:Math.max(0,s.expires_at.getTime()-Date.now())});
}
function clearCookies(res){res.clearCookie('cos2_access',cookie);res.clearCookie('cos2_refresh',{...cookie,path:'/api/auth'});res.clearCookie('cos2_csrf',{...cookie,httpOnly:false});}
export async function login(req,res){
 const {email,password,otp}=z.object({email:z.string().email().max(254),password:z.string().min(1).max(200),otp:z.string().regex(/^\d{6}$/).optional().or(z.literal(''))}).parse(req.body);
 const found=await User.findOne({email:email.toLowerCase(),active:true}).select('+password_hash +mfa_secret');
 if(!found||!await verifyPassword(password,found.password_hash))fail(401,'Invalid email or password');
 if(found.mfa_enabled&&(!otp||!authenticator.check(otp,decrypt(found.mfa_secret))))fail(401,'MFA code required or incorrect');
 const u=await loadUser(found._id);if(!u)fail(401,'Invalid account');
 const refresh=token(),csrf=token(),expires=new Date(Date.now()+sevenDays);
 const sess=await transaction(async db=>{const [s]=await Session.create([{user_id:u._id,org_id:u.org_id,csrf_hash:hash(csrf),expires_at:expires,device:String(req.get('user-agent')||'').slice(0,200)}],{session:db});await Refresh.create([{session_id:s._id,token_hash:hash(refresh),expires_at:expires}],{session:db});await audit(u,'login','auth',s._id,{},db);return s;});
 setCookies(res,u,sess,refresh,csrf);res.json(publicUser(u));
}
export async function refresh(req,res){
 const raw=req.cookies.cos2_refresh;if(!raw)fail(401,'Sign in required');
 const r=await Refresh.findOne({token_hash:hash(raw),expires_at:{$gt:new Date()}});
 if(!r)fail(401,'Session expired');
 const sess=await Session.findOne({_id:r.session_id,revoked_at:null,expires_at:{$gt:new Date()}});
 if(!sess)fail(401,'Session expired');
 checkCsrf(req,sess);
 if(r.used_at){await Session.updateOne({_id:sess._id},{revoked_at:new Date()});clearCookies(res);fail(401,'Refresh token reuse detected. Sign in again.');}
 const u=await loadUser(sess.user_id);if(!u)fail(401,'Session expired');
 const next=token(),csrf=token();
 const changed=await transaction(async db=>{const claim=await Refresh.updateOne({_id:r._id,used_at:null},{used_at:new Date()},{session:db});
  if(!claim.modifiedCount)return false;
  const update=await Session.updateOne({_id:sess._id,revoked_at:null,expires_at:{$gt:new Date()}},{csrf_hash:hash(csrf),last_seen_at:new Date()},{session:db});if(!update.modifiedCount)fail(401,'Session expired');
  await Refresh.create([{session_id:sess._id,token_hash:hash(next),expires_at:sess.expires_at}],{session:db});return true;
 });
 if(!changed){await Session.updateOne({_id:sess._id},{revoked_at:new Date()});clearCookies(res);fail(401,'Concurrent token reuse. Sign in again.');}
 setCookies(res,u,sess,next,csrf);res.json(publicUser(u));
}
export const me=(req,res)=>res.json(publicUser(req.user));
export async function logout(req,res){await Session.updateOne({_id:req.session._id},{revoked_at:new Date()});clearCookies(res);res.json({ok:true});}
export async function logoutAll(req,res){await Session.updateMany({user_id:req.user._id,revoked_at:null},{revoked_at:new Date()});clearCookies(res);res.json({ok:true});}
export async function sessions(req,res){const rows=await Session.find({user_id:req.user._id,revoked_at:null,expires_at:{$gt:new Date()}}).select('device created_at last_seen_at expires_at').lean();res.json(rows.map(r=>({id:String(r._id),device:r.device,created_at:r.created_at,last_seen_at:r.last_seen_at,expires_at:r.expires_at,current:String(r._id)===String(req.session._id)})));}
export async function revoke(req,res){if(!/^[a-f\d]{24}$/i.test(req.params.id))fail(400,'Invalid session');await Session.updateOne({_id:req.params.id,user_id:req.user._id},{revoked_at:new Date()});if(req.params.id===String(req.session._id))clearCookies(res);res.json({ok:true});}
export async function password(req,res){
 const {oldPassword,newPassword}=z.object({oldPassword:z.string().max(200),newPassword:validPassword}).parse(req.body);
 const u=await User.findById(req.user._id).select('+password_hash');
 if(!await verifyPassword(oldPassword,u.password_hash))fail(400,'Current password incorrect');
 const next=await hashPassword(newPassword);
 await transaction(async db=>{await User.updateOne({_id:u._id},{password_hash:next,must_change_password:false},{session:db});await Session.updateMany({user_id:u._id,_id:{$ne:req.session._id}},{revoked_at:new Date()},{session:db});await audit(req.user,'password_change','auth',u._id,{},db);});
 res.json({ok:true});
}
export async function requestReset(req,res){
 const {email}=z.object({email:z.string().email().max(254)}).parse(req.body);
 const u=await User.findOne({email:email.toLowerCase(),active:true});
 if(u&&process.env.EMAIL_ENABLED==='true'&&process.env.EMAIL_TEST_MODE!=='true'){
  const raw=token();await Reset.create({user_id:u._id,token_hash:hash(raw),expires_at:new Date(Date.now()+30*60000)});
  const url=(process.env.APP_URL||'http://localhost:5174')+'/#reset='+raw;
  try{await queueEmail(u.org_id,u.email,'Courtegeous CRM password reset','Open this link within 30 minutes: '+url);}catch{ /* response remains generic; inspect email logs */ }
 }
 res.json({ok:true,message:'If your account exists and email is configured, reset instructions will be sent.'});
}
export async function completeReset(req,res){
 const {token:raw,password}=z.object({token:z.string().length(64),password:validPassword}).parse(req.body);
 const pass=await hashPassword(password);
 await transaction(async db=>{const t=await Reset.findOneAndUpdate({token_hash:hash(raw),used_at:null,expires_at:{$gt:new Date()}},{used_at:new Date()},{session:db,new:true});if(!t)fail(400,'Reset link expired or invalid');
 const u=await User.findOneAndUpdate({_id:t.user_id,active:true},{password_hash:pass,must_change_password:false},{session:db,new:true});if(!u)fail(400,'Reset link invalid');
 await Session.updateMany({user_id:u._id},{revoked_at:new Date()},{session:db});await Reset.updateMany({user_id:u._id,used_at:null},{used_at:new Date()},{session:db});await audit(u,'password_reset','auth',u._id,{},db);});
 res.json({ok:true});
}
export async function setupMfa(req,res){
 const u=await User.findById(req.user._id).select('+mfa_pending');
 if(u.mfa_enabled)fail(409,'MFA already enabled');
 const secret=authenticator.generateSecret();
 u.mfa_pending=encrypt(secret);await u.save();
 const uri=authenticator.keyuri(u.email,'Courtegeous CRM',secret);
 res.json({qr:await QRCode.toDataURL(uri),secret});
}
export async function confirmMfa(req,res){
 const {otp}=z.object({otp:z.string().regex(/^\d{6}$/)}).parse(req.body);
 const u=await User.findById(req.user._id).select('+mfa_pending +mfa_secret');
 if(!u.mfa_pending||!authenticator.check(otp,decrypt(u.mfa_pending)))fail(400,'Invalid MFA code');
 u.mfa_secret=u.mfa_pending;u.mfa_pending='';u.mfa_enabled=true;await u.save();await Session.updateMany({user_id:u._id,_id:{$ne:req.session._id}},{revoked_at:new Date()});
 res.json({ok:true});
}
export async function disableMfa(req,res){
 const {otp,password}=z.object({otp:z.string().regex(/^\d{6}$/),password:z.string().max(200)}).parse(req.body);
 const u=await User.findById(req.user._id).select('+password_hash +mfa_secret');
 if(!u.mfa_enabled||!await verifyPassword(password,u.password_hash)||!authenticator.check(otp,decrypt(u.mfa_secret)))fail(403,'Invalid password or MFA code');
 u.mfa_enabled=false;u.mfa_secret='';u.mfa_pending='';await u.save();await Session.updateMany({user_id:u._id,_id:{$ne:req.session._id}},{revoked_at:new Date()});res.json({ok:true});
}
