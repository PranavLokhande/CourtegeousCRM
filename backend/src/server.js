import {createApp} from './app.js';
import {connectDb,assertReplica} from './config/database.js';
import {validateSecrets} from './utils/security.js';
validateSecrets();await connectDb();await assertReplica();
const server=createApp().listen(Number(process.env.PORT||4001),process.env.BIND_HOST||'127.0.0.1',()=>console.log('Courtegeous CRM API ready on port '+(process.env.PORT||4001)));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
