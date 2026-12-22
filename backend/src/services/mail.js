import {Queue} from 'bullmq';
import IORedis from 'ioredis';
import nodemailer from 'nodemailer';
import {EmailLog} from '../models/index.js';
import {fail} from '../utils/core.js';
let queue;
export const redisConnection=(worker=false)=>new IORedis(process.env.REDIS_URL||'redis://127.0.0.1:6382',{maxRetriesPerRequest:worker?null:1,connectTimeout:5000});
export const getEmailQueue=()=>queue??=new Queue('cos-v2-email',{connection:redisConnection()});
export async function queueEmail(org,recipient,subject,body){
 if(process.env.EMAIL_ENABLED!=='true')fail(409,'Email disabled. Configure Gmail SMTP first.');
 const to=process.env.EMAIL_TEST_MODE==='true'?process.env.EMAIL_TEST_RECIPIENT:recipient;
 if(!to||!/^\S+@\S+\.\S+$/.test(to))fail(400,'Invalid recipient');
 const row=await EmailLog.create({org_id:org,recipient:to,subject});
 try{const q=getEmailQueue();await q.waitUntilReady();await q.add('send',{id:String(row._id),to,subject,body},{jobId:String(row._id),attempts:3,backoff:{type:'exponential',delay:2000},removeOnComplete:200,removeOnFail:200});}
 catch{await EmailLog.updateOne({_id:row._id},{status:'Failed',error:'Queue unavailable'});fail(503,'Email queue unavailable');}
 return {status:'Queued',id:String(row._id)};
}
export async function deliverEmail(job){
 const {id,to,subject,body}=job.data;
 try{
  if(process.env.EMAIL_ENABLED!=='true'||!process.env.SMTP_USER||!process.env.SMTP_PASS)throw new Error('SMTP disabled or unconfigured');
  const port=Number(process.env.SMTP_PORT||465);
  const t=nodemailer.createTransport({host:'smtp.gmail.com',port,secure:port===465,requireTLS:port!==465,disableFileAccess:true,disableUrlAccess:true,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS.replace(/\s/g,'')},connectionTimeout:15000,socketTimeout:30000});
  await t.sendMail({from:{name:'Courtegeous Tech',address:process.env.SMTP_USER},to,subject:String(subject).replace(/[\r\n]/g,' '),text:body});
  await EmailLog.updateOne({_id:id},{status:'SMTP accepted',error:''});
 }catch(e){await EmailLog.updateOne({_id:id},{status:job.attemptsMade+1>=job.opts.attempts?'Failed':'Retrying',error:String(e.code||'SMTP failed').slice(0,100)});throw e;}
}
