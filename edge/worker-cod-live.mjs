import conversion from './worker-conversion.mjs';
import { offlineCOD } from './worker-offline-cod.mjs';
export default {async fetch(req,env,ctx){const u=new URL(req.url);if(u.hostname==='gadda.store'&&u.pathname.startsWith('/checkout')){const r=await offlineCOD(req,env,ctx);if(r)return r;return fetch(req);}return conversion.fetch(req,env,ctx);}};
