import {models,Invoice,Payment,Quote,User,Role,Approval,Metric,serialize} from '../models/index.js';
import {modules} from '../config/modules.js';
import {scoped,projectIds,base} from './access.js';
import {can} from '../middlewares/auth.js';
import {day} from '../utils/core.js';
const sum=(rows,k)=>rows.reduce((s,r)=>s+Number(r[k]||0),0);
export async function dashboard(u){
 const d={finance:null,counts:{},pipeline:[],alerts:[],openPipeline:0,revenue:[],profit:[],recent:[]},rows={};
 const alert=(module,r,date,name=r.name,window=7)=>{if(!date)return;const delta=(Date.parse(date)-Date.parse(day()))/86400000;if(delta<=window)d.alerts.push({module,id:String(r._id),name,date,days:delta,reason:delta<0?'Overdue':delta===0?'Due today':'Due soon'});};
 for(const k of Object.keys(modules)){if(!can(u,k+':read'))continue;rows[k]=await models[k].find(await scoped(u,k)).lean();d.counts[k]=rows[k].length;for(const r of rows[k]){if(!['Completed','Done','Closed','Resolved','Accepted','Deal won','Deal lost','Delivered','Cancelled','Expired'].includes(r.status||r.stage))alert(k,r,r.follow_up||r.due_date||r.expiry_date||r.end_date||r.renewal_date);if(k==='domains')alert(k,r,r.ssl_expiry,r.name+' SSL',15);}}
 if(rows.leads){const open=rows.leads.filter(x=>!['Deal won','Deal lost'].includes(x.stage));d.openPipeline=sum(open,'initial_amount');d.pipeline=Object.entries(rows.leads.reduce((a,x)=>(a[x.stage]=(a[x.stage]||0)+1,a),{})).map(([stage,count])=>({stage,count}));}
 if(can(u,'invoices:read')){const ids=await projectIds(u);const inv=await Invoice.find({...base(u),status:'Issued',...(ids?{project_id:{$in:ids}}:{})}).lean();const due=inv.filter(x=>x.paid<x.total);d.finance={billed:sum(inv,'total'),received:sum(inv,'paid'),outstanding:due.reduce((s,x)=>s+x.total-x.paid,0),overdue:due.filter(x=>x.due_date<day()).reduce((s,x)=>s+x.total-x.paid,0)};for(const i of due)alert('invoices',i,i.due_date,i.number+' payment due');
 if(can(u,'payments:read')){const payments=await Payment.find({org_id:u.org_id,invoice_id:{$in:inv.map(x=>x._id)},reversed_at:null}).lean();const months={};for(const p of payments){const month=p.received_on.slice(0,7);months[month]=(months[month]||0)+p.amount;}d.revenue=Object.entries(months).sort().slice(-12).map(([month_label,received])=>({month_label,received}));}
 if(u.scope==='all'&&can(u,'expenses:read')&&rows.projects)d.profit=rows.projects.map(p=>({name:p.name,contract_amount:p.contract_amount,cost:sum((rows.expenses||[]).filter(x=>String(x.project_id)===String(p._id)),'amount'),received:sum(inv.filter(x=>String(x.project_id)===String(p._id)),'paid'),billed:sum(inv.filter(x=>String(x.project_id)===String(p._id)),'total')}));
 }
 if(u.is_founder){const roles=await Role.distinct('_id',{org_id:u.org_id,is_founder:true}),users=await User.find({org_id:u.org_id,role_id:{$in:roles}}).select('name');const accepted=await Quote.find({...base(u),status:'Accepted'}).lean();d.founderSales=users.map(x=>{const mine=(rows.leads||[]).filter(l=>String(l.owner_id)===String(x._id));return {id:String(x._id),name:x.name,leads:mine.length,won:mine.filter(l=>l.stage==='Deal won').length,pipeline:sum(mine.filter(l=>!['Deal won','Deal lost'].includes(l.stage)),'initial_amount'),contracted:sum(accepted.filter(a=>String(a.owner_id)===String(x._id)),'total')};});for(const a of await Approval.find({...base(u),status:'Pending'}))d.alerts.push({module:'approvals',id:String(a._id),name:a.name,date:day(),days:0,reason:'Pending approval'});}
 d.alerts.sort((a,b)=>a.days-b.days);d.alerts=d.alerts.slice(0,50);return d;
}
