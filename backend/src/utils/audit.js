import {Audit} from '../models/index.js';
export async function audit(u,action,resource,id='',details={},session){await Audit.create([{org_id:u.org_id,user_id:u._id||u.id,action,resource,resource_id:String(id),details}],session?{session}:{});}
