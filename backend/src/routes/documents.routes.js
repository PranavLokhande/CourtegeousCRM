import express from 'express';
import multer from 'multer';
import {mkdir,writeFile,unlink,stat} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {Document,serialize} from '../models/index.js';
import {record,projectIds,oid} from '../services/access.js';
import {need} from '../middlewares/auth.js';
import {fail} from '../utils/core.js';
import {audit} from '../utils/audit.js';
import {transaction} from '../config/database.js';
const dir=()=>path.resolve(process.env.UPLOAD_DIR||'uploads');
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:10*1024*1024,files:1,fields:2,parts:3,fieldSize:500}});
const mime=b=>b.subarray(0,5).toString()==='%PDF-'?'application/pdf':b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':null;
async function find(u,id,archived=false){const ids=await projectIds(u);const d=await Document.findOne({org_id:u.org_id,_id:oid(id),archived_at:archived?{$ne:null}:null,...(ids?{project_id:{$in:ids}}:{})}).select('+storage_key');if(!d)fail(404,'Document not found');return d;}
export function documentsRoutes(){const r=express.Router();
 r.get('/documents',async(q,s)=>{need(q.user,'documents:read');const ids=await projectIds(q.user),arch=q.query.archived==='true';if(arch)need(q.user,'documents:archive');s.json(serialize(await Document.find({org_id:q.user.org_id,archived_at:arch?{$ne:null}:null,...(ids?{project_id:{$in:ids}}:{})}).sort({created_at:-1}).limit(500)));});
 r.post('/documents',(q,s,n)=>{need(q.user,'documents:write');n();},upload.single('file'),async(q,s)=>{if(!q.file)fail(400,'Select file');const type=mime(q.file.buffer);if(!type)fail(400,'Only PDF, PNG and JPEG allowed');const p=await record(q.user,'projects',q.body.project_id);const key=randomUUID();await mkdir(dir(),{recursive:true,mode:0o700});const file=path.join(dir(),key);await writeFile(file,q.file.buffer,{flag:'wx',mode:0o600});try{const x=await transaction(async session=>{const [x]=await Document.create([{org_id:q.user.org_id,project_id:p._id,name:path.basename(q.file.originalname).replace(/[\u0000-\u001f\u007f]/g,'').slice(0,150)||'Document',mime:type,size:q.file.size,storage_key:key,uploaded_by:q.user._id}],{session});await audit(q.user,'upload','documents',x._id,{},session);return x;});s.status(201).json(serialize(x));}catch(e){await unlink(file).catch(()=>{});throw e;}});
 r.get('/documents/:id/download',async(q,s)=>{need(q.user,'documents:read');const d=await find(q.user,q.params.id);const f=path.join(dir(),d.storage_key);try{await stat(f);}catch{fail(404,'File missing');}s.set('Content-Type','application/octet-stream').download(f,d.name);});
 r.delete('/documents/:id',async(q,s)=>{need(q.user,'documents:archive');const d=await find(q.user,q.params.id);await transaction(async session=>{d.archived_at=new Date();await d.save({session});await audit(q.user,'archive','documents',d._id,{},session);});s.json({ok:true});});
 r.post('/documents/:id/restore',async(q,s)=>{need(q.user,'documents:archive');const d=await find(q.user,q.params.id,true);await record(q.user,'projects',String(d.project_id));await transaction(async session=>{d.archived_at=null;await d.save({session});await audit(q.user,'restore','documents',d._id,{},session);});s.json({ok:true});});
 return r;}
