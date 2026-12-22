import mongoose from 'mongoose';
export const connectDb=async()=>{if(!process.env.MONGODB_URI)throw new Error('Configure MONGODB_URI in root .env');mongoose.set('sanitizeFilter',false); // Filters built exclusively by allow-listed server code; no raw client filters.
 await mongoose.connect(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000,maxPoolSize:20,autoIndex:process.env.NODE_ENV!=='production'});return mongoose.connection;};
export const transaction=fn=>mongoose.connection.transaction(fn,{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});
export async function assertReplica(){const hello=await mongoose.connection.db.admin().command({hello:1});if(!hello.setName&&hello.msg!=='isdbgrid')throw new Error('MongoDB replica set required for commercial transactions. Use local Compose or Atlas.');}
