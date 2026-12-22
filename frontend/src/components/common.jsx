import React,{useEffect,useState,useCallback,useMemo} from 'react';

import {LayoutDashboard,Users,Kanban,BriefcaseBusiness,FileText,Wallet,Receipt,Server,Globe,Headphones,ShieldCheck,Settings,ChevronDown,ChevronRight,Search,Plus,Bell,Menu,LogOut,ArrowUpRight,ArrowRight,Clock,CheckCircle2,AlertCircle,X,BrainCircuit,Building2,Layers,Calendar,ClipboardCheck,CreditCard,Activity,Mail,Database,RefreshCw,Send,Lock,PanelLeft,Command,Target,TrendingUp,Download,MoreHorizontal,UserRound,Check,KeyRound,ExternalLink} from 'lucide-react';
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip,CartesianGrid,LineChart,Line} from 'recharts';

import {api} from '../store/index.js';
const stages=['New lead','Contacted','Meeting booked','Pitch completed','Quotation sent','Negotiation','Deal won','Deal lost','On hold'];
const INR=n=>'₹'+(Number(n||0)/100).toLocaleString('en-IN',{maximumFractionDigits:2});
const iso=n=>n?String(n).slice(0,10):'—';
const today=()=>new Date().toISOString().slice(0,10);
const num=v=>Math.round(Number(v||0)*100);
const GROUPS=[
 ['Workspace',[['dashboard','Overview',LayoutDashboard],['leads','Sales pipeline',Kanban],['clients','Clients',Building2],['contacts','Contacts',UserRound],['services','Service catalogue',Layers]]],
 ['Commercial',[['quotations','Quotations',FileText],['invoices','Invoices',Receipt],['payments','Payments',CreditCard],['expenses','Expenses',Wallet]]],
 ['Delivery',[['projects','Projects',BriefcaseBusiness],['tasks','Tasks',ClipboardCheck],['milestones','Milestones',Target],['commitments','Commitments',CheckCircle2],['contracts','Contracts',FileText],['documents','Documents',FileText],['warranties','Warranty & AMC',ShieldCheck],['tickets','Support tickets',Headphones]]],
 ['Infrastructure',[['servers','Servers',Server],['applications','Deployments',Database],['domains','Domains & SSL',Globe],['backups','Backups',Database],['metrics','Live monitoring',Activity]]],
 ['Administration',[['approvals','Approvals',CheckCircle2],['team','Team & access',Users],['roles','Roles & permissions',Lock],['email','Email delivery',Mail],['audit','Audit logs',FileText]]],
 ['Intelligence',[['ai','AI business copilot',BrainCircuit]]]
];
const can=(u,k)=>u?.permissions?.includes('*')||u?.permissions?.includes(k);
const allowed=(u,k)=>['dashboard','security'].includes(k)||(['team','roles','audit','email','ai'].includes(k)?u.is_founder:can(u,k+':read'));
function useLoad(path,deps=[]){const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);const reload=useCallback(async()=>{setLoading(true);setError('');try{setData(await api(path));}catch(e){setError(e.message);}finally{setLoading(false);}},[path,...deps]);useEffect(()=>{reload();},[reload]);return {data,error,loading,reload,setData};}
function Spinner(){return <div className="empty"><span className="spinner"/>Loading workspace…</div>}
function Empty({children='No records yet.'}){return <div className="empty"><Layers size={24}/>{children}</div>}
function Badge({value}){const color=/won|active|accepted|successful|deployed|completed|done|resolved|closed|approved|issued|smtp accepted|paid/i.test(value)?'green':/lost|failed|critical|void|expired|rejected|overdue|suspended/i.test(value)?'red':/pending|review|negotiation|high|due|sent|progress|meeting|retrying/i.test(value)?'amber':'gray';return <span className={'badge '+color}><i/>{value||'—'}</span>}
const Button=({children,onClick,primary=false,disabled=false,type='button',className=''})=><button type={type} onClick={onClick} disabled={disabled} className={(primary?'btn primary':'btn')+' transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 '+className}>{children}</button>;
function Modal({title,subtitle,onClose,children,wide=false}){useEffect(()=>{const close=e=>{if(e.key==='Escape')onClose();};document.addEventListener('keydown',close);return()=>document.removeEventListener('keydown',close);},[]);return <div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className={'modal '+(wide?'wide':'')} role="dialog" aria-modal="true" aria-label={title}><header><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={21}/></button></header>{children}</section></div>}
function Form({fields,initial={},options={},onSubmit,onClose,submit='Save record'}){const [values,set]=useState(()=>Object.fromEntries(fields.map(f=>[f.name,initial[f.name]!==undefined?(f.type==='money'?Number(initial[f.name])/100:f.type==='date'?iso(initial[f.name])==='—'?'':iso(initial[f.name]):initial[f.name]??''):f.type==='select'?f.options[0]:f.type==='money'?0:''])));const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function save(e){e.preventDefault();setBusy(true);setError('');try{const body={};for(const f of fields){const v=values[f.name];body[f.name]=f.type==='money'?num(v):f.type==='number'?Number(v):['ref','date'].includes(f.type)&&!v?null:v;}await onSubmit(body);onClose?.();}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <form onSubmit={save}><div className="form-grid">{fields.map(f=><label key={f.name} className={f.type==='textarea'?'full':''}>{f.label}{f.required&&<span className="req"> *</span>}{f.type==='select'||f.type==='ref'?<select required={f.required} value={values[f.name]??''} onChange={e=>set({...values,[f.name]:e.target.value})}>{f.type==='ref'&&<option value="">Select…</option>}{(f.type==='ref'?(options[f.target]||[]).map(o=>({value:o.id,label:o.name})):f.options.map(o=>({value:o,label:o}))).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:f.type==='textarea'?<textarea required={f.required} rows={3} value={values[f.name]??''} onChange={e=>set({...values,[f.name]:e.target.value})}/>:<input required={f.required} type={f.type==='money'?'number':f.type||'text'} step={f.type==='money'?'.01':f.type==='number'?'1':undefined} min={f.type==='money'?0:undefined} value={values[f.name]??''} onChange={e=>set({...values,[f.name]:e.target.value})}/>}</label>)}</div>{error&&<div className="error">{error}</div>}<footer className="form-footer"><Button onClick={onClose}>Cancel</Button><Button primary type="submit" disabled={busy}>{busy?'Saving…':submit}</Button></footer></form>}
const F=(name,label,type='text',extra={})=>({name,label,type,...extra});
const ref=(name,label,target,required=true)=>F(name,label,'ref',{target,required});
const sel=(name,label,options)=>F(name,label,'select',{options,required:true});
const money=(name,label,required=true)=>F(name,label,'money',{required});
const date=(name,label,required=true)=>F(name,label,'date',{required});
function PageHead({title,subtitle,action}){return <div className="page-head"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>}
function Table({rows,cols,render,actions}){return rows.length?<div className="table-shell"><table><thead><tr>{cols.map(c=><th key={c.key}>{c.label}</th>)}{actions&&<th>Actions</th>}</tr></thead><tbody>{rows.map(r=><tr key={r.id}>{cols.map(c=><td key={c.key}>{render?render(r,c):c.render?c.render(r):String(r[c.key]??'—')}</td>)}{actions&&<td><div className="actions">{actions(r)}</div></td>}</tr>)}</tbody></table></div>:<Empty/>}

export {stages,INR,iso,today,num,GROUPS,can,allowed,useLoad,Spinner,Empty,Badge,Button,Modal,Form,F,ref,sel,money,date,PageHead,Table,api};
