// Preview only: synthetic order requests, no real customer details or payment.
const host = "gadda-main-storefront.zahr-abas166.workers.dev";
const siteKey = "1x00000000000000000000AA";
const testSecret = "1x0000000000000000000000000000000AA";
function reply(body, status=200) {
  return Response.json(body, {status, headers:{"Cache-Control":"no-store","X-Gadda-Runtime":"cloudflare-edge","X-Robots-Tag":"noindex, nofollow"}});
}
async function boundedJSON(request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error("empty");
  let size=0; const chunks=[];
  while(true) { const {done,value}=await reader.read(); if(done) break;
    size+=value.byteLength; if(size>32768) {await reader.cancel();throw Error("large");} chunks.push(value); }
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
const clip=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
export function normalizePreview(body) {
  if (!body || typeof body!=="object" || body.name!=="GADDA HA TEST" || body.phone!=="9999999999" || body.address!=="TEST ADDRESS ONLY" || body.city!=="Guwahati" || body.pincode!=="781001" || body.email || body.notes || body.newsletterOptIn || body.website || body.payment!=="pay_on_delivery" || body.acceptTerms!==true) throw Error("Use only the synthetic preview details shown on checkout.");
  if (typeof body.idempotencyKey!=="string" || !/^[a-zA-Z0-9-]{24,64}$/.test(body.idempotencyKey)) throw Error("Invalid request key.");
  if(!Array.isArray(body.items)||body.items.length<1||body.items.length>20) throw Error("Invalid cart.");
  const items=body.items.map(i=>{
    if(!i||typeof i!=="object") throw Error("Invalid cart line.");
    const slug=clip(i.slug,120),size=clip(i.size,40),height=clip(i.height,40),variant=clip(i.variant,120);
    // Test preview accepts product configuration strings, not client prices.
    if(!/^gadda-[a-z0-9-]+$/.test(slug)||!size||!height||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>10) throw Error("Invalid cart line.");
    // Do not retain arbitrary text fields in the publicly accessible test environment.
    if(!/^[a-zA-Z0-9 ×x.\-"/()]+$/.test(size)||!/^[a-zA-Z0-9 ×x.\-"/()]+$/.test(height)||!/^[a-zA-Z0-9 ·×x.\-"/()]*$/.test(variant)) throw Error("Invalid configuration.");
    return {slug,size,height,variant,quantity:i.quantity};
  });
  return {test:true,customer:{name:"GADDA HA TEST",phone:"9999999999",address:"TEST ADDRESS ONLY",city:"Guwahati",pincode:"781001"},payment:"pay_on_delivery",acceptTerms:true,items};
}
export async function intake(request,env) {
  const url=new URL(request.url);
  if(url.hostname!==host||env.GADDA_INTAKE_MODE!=="preview")return reply({error:"Preview disabled."},404);
  if(request.method==="GET"&&url.pathname==="/api/turnstile/config")return reply({siteKey,enforced:true});
  if(request.method!=="POST"||url.pathname!=="/api/orders")return reply({error:"Not found."},404);
  if(request.headers.get("origin")!==url.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return reply({error:"Request blocked."},403);
  try {
    if(!env.ORDER_INBOX||!env.INTAKE_LIMIT)return reply({error:"Request storage unavailable."},503);
    const ip=request.headers.get("cf-connecting-ip")||"unknown";
    if(!(await env.INTAKE_LIMIT.limit({key:ip})).success)return reply({error:"Too many requests."},429);
    let body,payload;
    try{body=await boundedJSON(request);payload=normalizePreview(body);}catch(e){return reply({error:e.message==="large"?"Request too large.":"Use the synthetic test details and valid cart."},422);}
    if(body.turnstileToken!=="XXXX.DUMMY.TOKEN.XXXX")return reply({error:"Complete the preview security check."},422);
    const verified=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret:testSecret,response:body.turnstileToken}),signal:AbortSignal.timeout(7000)});
    if(!verified.ok||!(await verified.json()).success)return reply({error:"Security check failed."},422);
    const serialized=JSON.stringify(payload);
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(serialized))),v=>v.toString(16).padStart(2,"0")).join("");
    const key=body.idempotencyKey, id="GD-TEST-"+crypto.randomUUID();
    // Commit to D1 before acknowledging. This code never accesses Hyperdrive.
    await env.ORDER_INBOX.prepare("INSERT INTO order_requests (id,request_key,payload_hash,payload,created_at) VALUES (?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING").bind(id,key,hash,serialized,new Date().toISOString()).run();
    const row=await env.ORDER_INBOX.prepare("SELECT id,payload_hash FROM order_requests WHERE request_key=?").bind(key).first();
    if(!row)return reply({error:"Unable to confirm storage. Retry with the same cart."},503);
    if(row.payload_hash!==hash)return reply({error:"Request key already used for different details."},409);
    return reply({ok:true,id:row.id,pending:true,test:true,whatsapp:null},202);
  }catch{console.warn("[GADDA INBOX] Request storage failed");return reply({error:"Request not acknowledged. Please retry."},503);}
}
