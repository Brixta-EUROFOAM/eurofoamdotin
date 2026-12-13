// Real intake is deliberately disabled until the production route, secrets and staff workflow are verified.
import { normalizePreview } from "./edge-order-intake.mjs";
const previewHost = "gadda-main-storefront.zahr-abas166.workers.dev";
const hosts = new Set(["gadda.store", "www.gadda.store"]);
const clip = (x,n) => typeof x === "string" ? x.trim().slice(0,n) : "";
const reply = (body,status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Gadda-Runtime":"cloudflare-edge"}});
async function boundedJSON(request) {
  const reader=request.body?.getReader(); if(!reader)throw Error("empty");
  let size=0;const chunks=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768){await reader.cancel();throw Error("large");}chunks.push(value);}
  const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength;}
  return JSON.parse(new TextDecoder().decode(data));
}
export function normalizeLive(b) {
  if(!b||typeof b!=="object"||Array.isArray(b)||b.website||b.acceptTerms!==true||b.payment!=="pay_on_delivery"||b.newsletterOptIn===true)throw Error("Invalid request");
  if(typeof b.idempotencyKey!=="string"||!/^[A-Za-z0-9-]{24,64}$/.test(b.idempotencyKey))throw Error("Invalid key");
  const name=clip(b.name,80),phone=clip(b.phone,20).replace(/\D/g,"").replace(/^91(?=\d{10}$)/,""),address=clip(b.address,300),city=clip(b.city,80),pincode=clip(b.pincode,6),email=clip(b.email,120),notes=clip(b.notes,500);
  if(name.length<2||address.length<8||city.length<2||!/^[6-9]\d{9}$/.test(phone)||!/^\d{6}$/.test(pincode)||! /^(78|793|794)/.test(pincode)|| (email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw Error("Invalid contact or delivery details");
  if(!Array.isArray(b.items)||b.items.length<1||b.items.length>20)throw Error("Invalid cart");
  const items=b.items.map(i=>{
    if(!i||typeof i!=="object")throw Error("Invalid cart line");
    const slug=clip(i.slug,120),size=clip(i.size,40),height=clip(i.height,40),variant=clip(i.variant,120);
    if(!/^gadda-[a-z0-9-]+$/.test(slug)||!size||!height||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>10)throw Error("Invalid cart line");
    return {slug,size,height,variant,quantity:i.quantity};
  });
  // No client prices, payment credentials, verification tokens, or marketing identifiers are retained.
  return {test:false,customer:{name,phone,address,city,pincode,email},notes,payment:"pay_on_delivery",acceptTerms:true,items,requiresReview:true};
}
export async function realIntake(request,env) {
  const url=new URL(request.url);
  const preview=url.hostname===previewHost && env.GADDA_INTAKE_MODE==="preview" && env.GADDA_PREVIEW_REAL_SECURITY==="true";
  const live=hosts.has(url.hostname) && env.GADDA_LIVE_INTAKE==="enabled";
  if(!preview&&!live)return reply({error:"Live order requests are not enabled."},503);
  const db=preview ? env.ORDER_INBOX : env.LIVE_ORDER_INBOX;
  const siteKey=env.GADDA_LIVE_TURNSTILE_SITE_KEY,secret=env.GADDA_LIVE_TURNSTILE_SECRET;
  if(!siteKey||!secret||/^(1x|2x|3x)0{8}/.test(siteKey)||/^(1x|2x|3x)0{8}/.test(secret))return reply({error:"Security verification unavailable."},503);
  if(request.method==="GET"&&url.pathname==="/api/turnstile/config")return reply({siteKey,enforced:true});
  if(request.method!=="POST"||url.pathname!=="/api/orders")return reply({error:"Not found."},404);
  if(request.headers.get("origin")!==url.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return reply({error:"Request blocked."},403);
  try {
    if(!db||!env.INTAKE_LIMIT)return reply({error:"Storage unavailable."},503);
    const ip=request.headers.get("cf-connecting-ip")||"unknown";
    if(!(await env.INTAKE_LIMIT.limit({key:ip})).success)return reply({error:"Too many requests. Retry shortly."},429);
    let body,payload;try{body=await boundedJSON(request);payload=preview ? normalizePreview(body) : normalizeLive(body);}catch{return reply({error:"Check your contact, delivery and cart details."},422);}
    if(typeof body.turnstileToken!=="string"||!body.turnstileToken||body.turnstileToken.length>2048)return reply({error:"Complete the security check."},422);
    const result=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret,response:body.turnstileToken,remoteip:ip}),signal:AbortSignal.timeout(7000)});
    if(!result.ok)return reply({error:"Security service unavailable."},503);
    const v=await result.json();if(!v.success||v.hostname!==url.hostname||v.action!=="order")return reply({error:"Security check failed. Please retry."},422);
    const serialized=JSON.stringify(payload),key=body.idempotencyKey;
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(serialized))),n=>n.toString(16).padStart(2,"0")).join("");
    const id=(preview ? "GD-TEST-" : "GD-RQ-")+crypto.randomUUID();
    const written=await db.prepare("INSERT INTO order_requests (id,request_key,payload_hash,payload,created_at) VALUES (?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING").bind(id,key,hash,serialized,new Date().toISOString()).run();
    if(written.success!==true)return reply({error:"Unable to confirm storage. Retry with the same details."},503);
    const row=await db.prepare("SELECT id,payload_hash FROM order_requests WHERE request_key=?").bind(key).first();
    if(!row)return reply({error:"Unable to confirm storage. Retry with the same details."},503);
    if(row.payload_hash!==hash)return reply({error:"Request key already used for different details."},409);
    return reply({ok:true,id:row.id,pending:true,test:preview,whatsapp:null},202);
  }catch{console.warn("[GADDA LIVE INBOX] Request not acknowledged");return reply({error:"Request not acknowledged. Please retry."},503);}
}
