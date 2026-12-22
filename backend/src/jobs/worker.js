import {Worker} from 'bullmq';
import {connectDb,assertReplica} from '../config/database.js';
import {Role,User,Notification,AIMessage,Metric,models} from '../models/index.js';
import {loadUser} from '../middlewares/auth.js';
import {day} from '../utils/core.js';
import {dashboard} from '../services/dashboard.js';
import {analyzeBusiness} from '../services/ai.js';
import {redisConnection,deliverEmail,queueEmail} from '../services/mail.js';
await connectDb();await assertReplica();
const worker=new Worker('cos-v2-email',deliverEmail,{connection:redisConnection(true),concurrency:2});
worker.on('failed',(_job,e)=>console.error('Email job failed:',e.code||e.name));worker.on('error',e=>console.error('Queue:',e.code||e.name));
let busy=false;
async function tick(){if(busy)return;busy=true;try{const roles=await Role.distinct('_id',{is_founder:true});for(const account of await User.find({role_id:{$in:roles},active:true})){const u=await loadUser(account._id);if(!u)continue;const d=await dashboard(u);const notify=async(kind,title,body,key)=>Notification.updateOne({user_id:u._id,dedupe_key:key},{$setOnInsert:{org_id:u.org_id,user_id:u._id,kind,title,body,dedupe_key:key}},{upsert:true});
 for(const a of d.alerts)await notify('reminder',a.name,a.reason+' · '+a.date,day()+':'+a.module+':'+a.id+':'+a.name);
 for(const s of await models.servers.find({org_id:u.org_id,archived_at:null})){const m=await Metric.findOne({org_id:u.org_id,server_id:s._id}).sort({recorded_at:-1});if(!m||Date.now()-m.recorded_at.getTime()>300000)await notify('monitor',s.name+' · No recent data','Check server agent connectivity',day()+':stale:'+s._id);else if([m.cpu,m.memory,m.disk].some(v=>v>=90)||m.checks.some(c=>!c.up))await notify('monitor',s.name+' · Needs attention','High usage or failed application check',day()+':health:'+s._id);}
 const hour=Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:process.env.DEFAULT_TIMEZONE||'Asia/Kolkata'}).format(new Date()));
 if(process.env.AI_DAILY_BRIEFING==='true'&&hour>=Number(process.env.BRIEFING_HOUR||9)){const key=day()+':ai';const done=await Notification.exists({user_id:u._id,dedupe_key:key});if(!done){const question='Daily founder briefing – '+day();const answer=await analyzeBusiness(u,question);await AIMessage.create({org_id:u.org_id,user_id:u._id,question,answer});await notify('ai','Daily founder briefing',answer,key);if(process.env.AI_BRIEFING_EMAIL==='true')await queueEmail(u.org_id,u.email,question,answer);}}
 }}catch(e){console.error('Reminder cycle failed:',e.name,e.status||'');}finally{busy=false;}}
 await tick();const timer=setInterval(tick,60000);
 for(const sig of ['SIGTERM','SIGINT'])process.on(sig,async()=>{clearInterval(timer);await worker.close();process.exit(0);});
 console.log('Courtegeous CRM worker ready');
