import express from 'express';
import {rateLimit} from 'express-rate-limit';
import * as c from '../controllers/auth.controller.js';
import {authenticate,csrf,requirePassword} from '../middlewares/auth.js';
export function authRoutes(){const r=express.Router();const attempts=rateLimit({windowMs:15*60000,limit:15,standardHeaders:true,legacyHeaders:false});r.post('/login',attempts,c.login);r.post('/refresh',rateLimit({windowMs:60000,limit:30}),c.refresh);
 r.post('/forgot-password',attempts,c.requestReset);r.post('/reset-password',attempts,c.completeReset);
 r.use(authenticate,csrf);r.get('/me',c.me);r.post('/logout',c.logout);r.post('/logout-all',c.logoutAll);r.post('/password',attempts,c.password);r.use(requirePassword);r.get('/sessions',c.sessions);r.delete('/sessions/:id',c.revoke);r.post('/mfa/setup',attempts,c.setupMfa);r.post('/mfa/confirm',attempts,c.confirmMfa);r.post('/mfa/disable',attempts,c.disableMfa);return r;}
