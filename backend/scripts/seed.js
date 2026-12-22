import mongoose from 'mongoose';
import {z} from 'zod';
import {connectDb,assertReplica,transaction} from '../src/config/database.js';
import {Organization,Role,User,allModels} from '../src/models/index.js';
import {rolesPreset} from '../src/config/modules.js';
import {hashPassword,validateSecrets} from '../src/utils/security.js';
validateSecrets();
const founders=['ONE','TWO'].map(x=>({name:process.env['FOUNDER_'+x+'_NAME'],email:process.env['FOUNDER_'+x+'_EMAIL']?.toLowerCase(),password:process.env['FOUNDER_'+x+'_PASSWORD']}));
for(const f of founders)z.object({name:z.string().min(1),email:z.string().email(),password:z.string().min(12).max(200).refine(p=>!p.startsWith('GENERATE_'))}).parse(f);
if(founders[0].email===founders[1].email||founders[0].password===founders[1].password)throw Error('Use different founder emails and passwords.');
try{
 await connectDb();await assertReplica();
 for(const model of allModels)await model.createIndexes();
 const count=await Organization.countDocuments();if(count>1)throw Error('Multiple organizations exist; refusing automatic seed.');
 const existing=await Organization.findOne();if(existing){console.log('Workspace already initialized, founder accounts unchanged.');}
 else{
 const prepared=await Promise.all(founders.map(async f=>({name:f.name,email:f.email,password_hash:await hashPassword(f.password)})));
 await transaction(async session=>{const [org]=await Organization.create([{name:process.env.COMPANY_NAME||'Courtegeous Tech Pvt Ltd'}],{session});let founderRole;for(const [name,preset] of Object.entries(rolesPreset)){const [r]=await Role.create([{...preset,name,org_id:org._id}],{session});if(r.is_founder)founderRole=r._id;}await User.create(prepared.map(f=>({...f,org_id:org._id,role_id:founderRole,active:true})),{session, ordered: true });});
 console.log('Workspace initialized; two founders created. No demo records.');
 }
}finally{await mongoose.disconnect();}
