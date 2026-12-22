import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import {rateLimit} from 'express-rate-limit';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ZodError} from 'zod';
import {authRoutes} from './routes/auth.routes.js';
import {dataRoutes} from './routes/data.routes.js';
import {financeRoutes} from './routes/finance.routes.js';
import {operationsRoutes,ingest} from './routes/operations.routes.js';
import {documentsRoutes} from './routes/documents.routes.js';
import {authenticate,csrf,requirePassword} from './middlewares/auth.js';
import {fail} from './utils/core.js';
import mongoose from 'mongoose';
export function createApp(){
 const app=express();app.disable('x-powered-by');if(process.env.TRUST_PROXY==='1')app.set('trust proxy',1);
 const dev=process.env.NODE_ENV!=='production';const allowed=new Set([new URL(process.env.APP_URL||'http://localhost:5174').origin,...(dev?['http://localhost:5174','http://127.0.0.1:5174']:[])]);
 app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'",'data:','blob:'],connectSrc:["'self'"],upgradeInsecureRequests:dev?null:[]}},strictTransportSecurity:dev?false:undefined}));
 app.use((req,res,next)=>{res.setHeader('X-Request-ID',randomUUID());next();});
 app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');const origin=req.get('origin');if(origin&&!allowed.has(origin))fail(403,'Origin not allowed');if(req.get('sec-fetch-site')==='cross-site')fail(403,'Cross-site request not allowed');if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.is('application/x-www-form-urlencoded'))fail(415,'JSON required');next();});
 app.use('/api',rateLimit({windowMs:60000,limit:300,standardHeaders:true,legacyHeaders:false}));app.use(express.json({limit:'256kb'}));app.use(cookieParser());
 app.get('/api/health',(_q,s)=>s.status(mongoose.connection.readyState===1?200:503).json({ok:mongoose.connection.readyState===1}));
 app.post('/api/agent/metrics',rateLimit({windowMs:60000,limit:120}),ingest);
 app.use('/api/auth',authRoutes());app.use('/api',authenticate,csrf,requirePassword,dataRoutes(),financeRoutes(),operationsRoutes(),documentsRoutes());
 app.use('/api',(_q,_s)=>fail(404,'Endpoint not found'));
 if(!dev){const dist=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../frontend/dist');app.use(express.static(dist));app.get('/{*path}',(_q,s)=>s.sendFile(path.join(dist,'index.html')));}
 app.use((err,q,s,next)=>{if(s.headersSent)return next(err);let status=err.status||500,message=status<500?err.message:'Internal server error';if(err.code==='LIMIT_FILE_SIZE'){status=413;message='File too large (10 MB limit)';}else if(err instanceof ZodError){status=400;message=err.issues[0]?.path.join('.')+': '+err.issues[0]?.message;}else if(err.code===11000){status=409;message='Duplicate record or concurrent update';}else if(['ValidationError','CastError','StrictModeError'].includes(err.name)){status=400;message='Invalid record data';}else if(err.name==='VersionError'){status=409;message='Record changed. Refresh and retry.';}if(status>=500)console.error('Request failed',s.get('X-Request-ID'),err.name,err.code||'');s.status(status).json({error:message});});
 return app;
}
