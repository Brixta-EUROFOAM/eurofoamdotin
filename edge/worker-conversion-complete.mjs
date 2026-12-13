import original from './worker-pre-conversion.mjs';
const ROOT='/edge-preview/gadda-pro', API=ROOT+'/__conversion';
const HOME='https://gadda.store';
const HEADERS={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(v,status=200)=>Response.json(v,{status,headers:HEADERS});
const plain=(v,status=200)=>new Response(v,{status,headers:{...HEADERS,'Content-Type':'text/plain; charset=utf-8'}});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const now=()=>Math.floor(Date.now()/1000);
const day=()=>new Date().toISOString().slice(0,10);
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
function source(u){const s=(u.searchParams.get('utm_source')||u.searchParams.get('source')||'').toLowerCase();return ['meta','facebook','instagram'].includes(s)||u.searchParams.has('fbclid')?'meta':['google','bing'].includes(s)?s:'other';}
async function metric(env,event,src='direct'){await env.CONVERSION_DB.prepare('INSERT INTO conversion_metrics(day,event,source,n) VALUES(?,?,?,1) ON CONFLICT(day,event,source) DO UPDATE SET n=n+1').bind(day(),event,src).run();}
function background(ctx,p){ctx.waitUntil(p.catch(()=>console.error('conversion metric unavailable')));}
async function bounded(req,max=8192){const r=req.body?.getReader();if(!r)throw Error('missing');let n=0,s='',d=new TextDecoder();while(true){const v=await r.read();if(v.done)break;n+=v.value.byteLength;if(n>max){await r.cancel();throw Error('large');}s+=d.decode(v.value,{stream:true});}return s+d.decode();}
async function limit(req,env){return !!env.CONVERSION_LIMIT&&(await env.CONVERSION_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'unknown'})).success;}
const goodSite=s=>typeof s==='string'&&/^[\w-]{20,200}$/.test(s)&&!/^(1x|2x|3x)0{8}/.test(s);
async function signup(req,env,ctx){
 if(req.method!=='POST'||req.headers.get('Origin')!==HOME||!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Request rejected'},403);
 if(!goodSite(env.CONVERSION_SITE_KEY)||!env.CONVERSION_TURNSTILE_SECRET||!env.CONVERSION_RESEND_KEY||!env.CONVERSION_FROM||!env.CONVERSION_DB)return json({error:'Signup temporarily unavailable'},503);
 if(!await limit(req,env))return json({error:'Too many requests. Try again later.'},429);
 let b;try{b=JSON.parse(await bounded(req));}catch{return json({error:'Invalid request'},400);}
 const email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
 if(b.consent!==true||email.length>254||!/^([^\s@<>]+)@([^\s@<>]+\.[^\s@<>]+)$/.test(email)||typeof b.token!=='string'||b.token.length>2048||!b.token)return json({error:'Enter your email and complete the security check.'},422);
 const v=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.CONVERSION_TURNSTILE_SECRET,response:b.token}),signal:AbortSignal.timeout(7000)});
 const check=v.ok?await v.json():{};
 if(check.success!==true||check.hostname!=='gadda.store'||check.action!=='newsletter')return json({error:'Security check failed. Please retry.'},422);
 const ts=now(), raw=crypto.randomUUID()+crypto.randomUUID(), tokenHash=await hash(raw);
 // A bounded daily confirmation-email quota. No marketing is sent before confirmation.
 const cap=await env.CONVERSION_DB.prepare('INSERT INTO conversion_mail_budget(day,n) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1 WHERE n<100 RETURNING n').bind(day()).first();
 if(!cap)return json({error:'Signup temporarily unavailable. Please try tomorrow.'},429);
 const row=await env.CONVERSION_DB.prepare(`INSERT INTO conversion_newsletter(email,token_hash,requested_at,expires_at,state,source) VALUES(?,?,?,?, 'pending','homepage') ON CONFLICT(email) DO UPDATE SET token_hash=excluded.token_hash,requested_at=excluded.requested_at,expires_at=excluded.expires_at,state='pending' WHERE conversion_newsletter.state='pending' AND conversion_newsletter.requested_at<? RETURNING email`).bind(email,tokenHash,ts,ts+86400,ts-3600).first();
 if(!row)return json({ok:true,message:'If eligible, check your inbox for the confirmation email.'});
 const confirm=HOME+API+'/confirm?t='+encodeURIComponent(raw);
 let sent;try{sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.CONVERSION_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'gadda-newsletter/'+tokenHash},body:JSON.stringify({from:env.CONVERSION_FROM,to:[email],subject:'Confirm your GADDA newsletter subscription',text:'You requested GADDA updates. Confirm your subscription: '+confirm+'\nIf this was not you, ignore this email. No subscription is activated until you confirm.'}),signal:AbortSignal.timeout(10000)});}catch{}
 if(!sent?.ok){console.error('Resend confirmation unavailable',sent?.status||0);return json({error:'Email delivery unavailable. Please retry later.'},503);}
 background(ctx,metric(env,'newsletter_confirmation_sent'));
 return json({ok:true,message:'Check your inbox to confirm your subscription.'});
}
function confirmPage(body,status=200){return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GADDA newsletter</title><main><h1>GADDA newsletter</h1>'+body+'<p><a href="/">Return to GADDA</a></p></main></html>',{status,headers:{...HEADERS,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",'X-Robots-Tag':'noindex'}});}
async function confirm(req,env,ctx,u){
 if(req.method==='GET'){const t=u.searchParams.get('t')||'';if(!/^[0-9a-f-]{72}$/.test(t))return confirmPage('<p>Invalid confirmation link.</p>',400);return confirmPage('<p>Confirm that you want to receive GADDA news and offers.</p><form method="post" action="'+API+'/confirm"><input type="hidden" name="t" value="'+esc(t)+'"><button type="submit">Confirm subscription</button></form>');}
 if(req.method!=='POST'||req.headers.get('Origin')!==HOME||!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return plain('Request rejected',403);
 if(!await limit(req,env))return plain('Try again later',429);
 const t=new URLSearchParams(await bounded(req)).get('t')||'';if(!/^[0-9a-f-]{72}$/.test(t))return confirmPage('<p>Invalid confirmation link.</p>',400);
 const h=await hash(t), ts=now();const row=await env.CONVERSION_DB.prepare("UPDATE conversion_newsletter SET state='confirmed',confirmed_at=? WHERE token_hash=? AND state='pending' AND expires_at>=? RETURNING email").bind(ts,h,ts).first();
 if(row){background(ctx,metric(env,'newsletter_confirmed'));return confirmPage('<p>Subscription confirmed. Thank you.</p>');}
 const existing=await env.CONVERSION_DB.prepare("SELECT state FROM conversion_newsletter WHERE token_hash=?").bind(h).first();return existing?.state==='confirmed'?confirmPage('<p>Your subscription is already confirmed.</p>'):confirmPage('<p>This link is expired or invalid. Please request a new email on the homepage.</p>',410);
}
const css=`#gadda-signup{width:min(90vw,400px);box-sizing:border-box;border:1px solid #d5d5d5;border-radius:16px;padding:25px;background:#fff;color:#202020;font:16px/1.45 system-ui;box-shadow:0 20px 70px #0004}#gadda-signup::backdrop{background:#10101077}#gadda-signup h2{font-size:24px;line-height:1.2;margin:0 28px 8px 0}#gadda-signup p{margin:0 0 16px}#gadda-signup input[type=email]{box-sizing:border-box;width:100%;border:1px solid #777;border-radius:8px;padding:12px;font:inherit}#gadda-signup label{display:block;font-size:13px;margin:10px 0}#gadda-signup button{cursor:pointer;font:inherit;border:0;border-radius:8px;padding:11px 14px}#gadda-signup .gadda-submit{display:block;background:#191919;color:#fff;width:100%;min-height:44px;margin-top:12px}#gadda-signup [hidden]{display:none!important}#gadda-signup .gadda-submit:disabled{opacity:.65;cursor:wait}#gadda-signup{margin:auto;max-height:calc(100dvh - 32px);overflow:auto}#gadda-signup .gadda-close{position:absolute;right:10px;top:8px;background:transparent;color:#222}#gadda-signup a{color:inherit;text-decoration:underline}#gadda-signup [role=status]{margin-top:10px;font-size:14px}`;
function client(site){return `(()=>{const site=${JSON.stringify(site)},api=${JSON.stringify(API)},nonce=document.currentScript?.nonce||'';function start(){if(document.getElementById('gadda-signup')||!('HTMLDialogElement'in window))return;try{if(sessionStorage.getItem('gaddaSignupSeen'))return;sessionStorage.setItem('gaddaSignupSeen','1')}catch{};const style=document.createElement('link');style.rel='stylesheet';style.href=api+'/popup.css';document.head.append(style);const d=document.createElement('dialog');d.id='gadda-signup';d.setAttribute('aria-labelledby','gadda-signup-title');d.innerHTML='<button type="button" class="gadda-close" aria-label="Close">×</button><h2 id="gadda-signup-title">Sleep better with GADDA.</h2><p>Get mattress tips, new launches and offers in your inbox.</p><form><label for="gadda-signup-email">Email address</label><input id="gadda-signup-email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com"><label><input type="checkbox" required> I agree to receive GADDA newsletters and offers. <a href="/policies/privacy" target="_blank" rel="noopener">Privacy</a></label><div class="gadda-challenge"></div><button class="gadda-submit" type="submit">Sign me up</button><div role="status" aria-live="polite"></div></form>';document.body.append(d);d.querySelector('.gadda-close').onclick=()=>d.close();let token='',widget=null,loading=false,busy=false,complete=false,retry=false;const status=d.querySelector('[role=status]'),form=d.querySelector('form'),button=d.querySelector('.gadda-submit');function load(){if(loading||widget!==null)return;loading=true;const mount=()=>{if(!window.turnstile){status.textContent='Security check unavailable. Please reload.';return}try{widget=window.turnstile.render(d.querySelector('.gadda-challenge'),{sitekey:site,action:'newsletter',callback:t=>{if(complete||busy)return;token=t;if(!retry)status.textContent='Security check complete. Select Sign me up.'},'expired-callback':()=>{if(complete||busy)return;token='';retry=false;status.textContent='Security check expired. Please retry.'},'error-callback':()=>{if(complete||busy)return;token='';retry=false;status.textContent='Security check unavailable.'}})}catch{status.textContent='Security check unavailable.'}};if(window.turnstile){mount();return}const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';if(nonce)s.nonce=nonce;s.onload=mount;s.onerror=()=>{loading=false;status.textContent='Security check unavailable.'};document.head.append(s)};form.addEventListener('focusin',load,{once:true});form.onsubmit=async e=>{e.preventDefault();if(busy||complete)return;if(!token){load();status.textContent='Complete the security check, then submit.';return}busy=true;retry=false;button.disabled=true;button.textContent='Sending…';status.textContent='Submitting your request…';try{const r=await fetch(api+'/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:d.querySelector('input[type=email]').value,consent:d.querySelector('input[type=checkbox]').checked,token}),signal:AbortSignal.timeout(30000)});const b=await r.json();status.textContent=b.message||b.error||'Please try again.';if(r.ok&&b.ok===true){complete=true;token='';button.hidden=true;d.querySelector('.gadda-challenge').hidden=true;d.querySelector('input[type=email]').disabled=true;d.querySelector('input[type=checkbox]').disabled=true;return}}catch{status.textContent='Connection unavailable. Please try again.'}finally{busy=false;if(!complete){retry=true;button.disabled=false;button.textContent='Sign me up';token='';if(widget!==null){try{window.turnstile?.reset(widget)}catch{status.textContent='Security check unavailable. Please reload.'}}}}};d.showModal()};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start()})();`;}
function cspNonce(res){const c=res.headers.get('content-security-policy');if(!c)return '';const dirs=new Map(c.split(';').map(s=>s.trim().split(/\s+/)).filter(x=>x[0]).map(x=>[x[0],x.slice(1)]));const src=dirs.get('script-src-elem')||dirs.get('script-src')||dirs.get('default-src');if(!src)return '';const n=src.find(x=>/^'nonce-[A-Za-z0-9+/_=-]+'$/.test(x));if(n)return n.slice(7,-1);return src.includes("'self'")&&!src.includes("'strict-dynamic'")?'':null;}
export async function home(req,env,ctx,supplied){
 if(!supplied)ctx.passThroughOnException();const r=supplied||await fetch(req);if(req.method!=='GET'||r.status!==200||!r.headers.get('Content-Type')?.includes('text/html')||req.headers.has('RSC')||!goodSite(env.CONVERSION_SITE_KEY)||!env.CONVERSION_RESEND_KEY||!env.CONVERSION_TURNSTILE_SECRET)return r;
 const nonce=cspNonce(r);if(nonce===null)return r;
 const h=new Headers(r.headers);h.delete('Content-Length');h.delete('ETag');h.set('X-Gadda-Newsletter','edge');h.set('Cache-Control','private, no-store');
 const markup='<script defer src="'+API+'/popup.js"'+(nonce?' nonce="'+esc(nonce)+'"':'')+'></script>';
 return new HTMLRewriter().on('head',{element(e){e.append(markup,{html:true})}}).transform(new Response(r.body,{status:r.status,headers:h}));
}
export default {async fetch(req,env,ctx){const u=new URL(req.url);if(u.hostname!=='gadda.store')return original.fetch(req,env,ctx);
 try{
  if(u.pathname===API+'/popup.js'&&req.method==='GET')return new Response(client(env.CONVERSION_SITE_KEY||''),{headers:{...HEADERS,'Content-Type':'application/javascript; charset=utf-8'}});
  if(u.pathname===API+'/popup.css'&&req.method==='GET')return new Response(css,{headers:{...HEADERS,'Content-Type':'text/css; charset=utf-8'}});
  if(u.pathname===API+'/signup')return await signup(req,env,ctx);
  if(u.pathname===API+'/confirm')return await confirm(req,env,ctx,u);
  if(u.pathname==='/'&&['GET','HEAD'].includes(req.method))return await home(req,env,ctx);
  if(u.pathname===ROOT||u.pathname.startsWith(ROOT+'/')){
   if(!['GET','HEAD'].includes(req.method))return plain('Method not allowed',405);
   const r=await env.CONVERSION_ASSETS.fetch(req);
   if(r.status!==404){
     if(req.method==='GET'&&r.status===200&&(u.pathname===ROOT||u.pathname===ROOT+'/')&&req.headers.get('Sec-GPC')!=='1'&&req.headers.get('DNT')!=='1')background(ctx,metric(env,'ad_landing_view',source(u)));
     return r;
   }
  }
  return original.fetch(req,env,ctx);
 }catch(e){console.error('GADDA conversion operation failed');if(u.pathname==='/')throw e;return json({error:'Temporarily unavailable'},503);}
}};
