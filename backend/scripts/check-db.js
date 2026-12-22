import {connectDb,assertReplica} from '../src/config/database.js';
import mongoose from 'mongoose';
await connectDb();await assertReplica();console.log('MongoDB replica set connected.');await mongoose.disconnect();
