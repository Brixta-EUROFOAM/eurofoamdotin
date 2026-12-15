import original from './worker-pre-conversion.mjs';
import socialJPEG from './gadda-social-image.mjs';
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

// Single opt-in: the explicitly labelled Subscribe button is the consent action.
// Legacy pending requests are NOT bulk activated. Opt-outs stay suppressed.
async function welcome(env,row){
 try {
  const active=await env.CONVERSION_DB.prepare('SELECT email FROM conversion_newsletter_active WHERE email=? AND unsubscribe_token=?').bind(row.email,row.token_hash).first();
  if(!active)return;
  const cap=await env.CONVERSION_DB.prepare('INSERT INTO conversion_mail_budget(day,n) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1 WHERE n<100 RETURNING n').bind(day()).first();
  if(!cap)return;
  const link=HOME+API+'/unsubscribe?t='+encodeURIComponent(row.token_hash);
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.CONVERSION_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'gadda-welcome/'+row.token_hash},body:JSON.stringify({from:env.CONVERSION_FROM,to:[row.email],subject:'Welcome to GADDA',text:'Welcome to GADDA. Good sleep starts here. Explore our mattress range, compare firmness and find the right fit at https://gadda.store/mattresses. We will share mattress tips, new launches and offers.\n\nUnsubscribe anytime: '+link,headers:{'List-Unsubscribe':'<'+link+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}}),signal:AbortSignal.timeout(10000)});
  await metric(env,r.ok?'newsletter_welcome_sent':'newsletter_welcome_failed');
 }catch{console.error('GADDA welcome delivery failed');}
}
async function signup(req,env,ctx){
 if(req.method!=='POST'||req.headers.get('Origin')!==HOME||!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Request rejected'},403);
 if(!goodSite(env.CONVERSION_SITE_KEY)||!env.CONVERSION_TURNSTILE_SECRET||!env.CONVERSION_DB)return json({error:'Signup temporarily unavailable'},503);
 if(!await limit(req,env))return json({error:'Too many requests. Try again later.'},429);
 let b;try{b=JSON.parse(await bounded(req));}catch{return json({error:'Invalid request'},400);}
 const email=typeof b?.email==='string'?b.email.trim().toLowerCase():'';
 if(b?.consent!==true||email.length>254||!/^([^\s@<>]+)@([^\s@<>]+\.[^\s@<>]+)$/.test(email)||typeof b.token!=='string'||b.token.length>2048||!b.token)return json({error:'Enter your email and complete the security check.'},422);
 const v=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.CONVERSION_TURNSTILE_SECRET,response:b.token}),signal:AbortSignal.timeout(7000)});
 const check=v.ok?await v.json():{};
 if(check.success!==true||check.hostname!=='gadda.store'||check.action!=='newsletter')return json({error:'Security check failed. Please retry.'},422);
 const signupSource=b.source==='footer'
   ? 'footer-single-opt-in-v1'
   : 'homepage-single-opt-in-v1';
 const ts=now(), tokenHash=await hash(crypto.randomUUID()+crypto.randomUUID());
 const row=await env.CONVERSION_DB.prepare(`INSERT INTO conversion_newsletter(email,token_hash,requested_at,expires_at,state,source,confirmed_at)
 SELECT ?,?,?,?,'confirmed',?,?
 WHERE NOT EXISTS (SELECT 1 FROM conversion_newsletter_optouts WHERE email=?)
 ON CONFLICT(email) DO UPDATE SET token_hash=excluded.token_hash,requested_at=excluded.requested_at,
 expires_at=excluded.expires_at,state='confirmed',source=excluded.source,confirmed_at=excluded.confirmed_at
 WHERE conversion_newsletter.state='pending' RETURNING email,token_hash`).bind(email,tokenHash,ts,ts+86400,signupSource,ts,email).first();
 if(row){background(ctx,metric(env,'newsletter_single_opt_in'));if(env.CONVERSION_RESEND_KEY&&env.CONVERSION_FROM)background(ctx,welcome(env,row));}
 // Same reply for existing, suppressed and new addresses: no membership oracle.
 return json({ok:true,message:'Thanks! Your newsletter request is saved.'});
}
async function unsubscribe(req,env,ctx,u){
 const t=u.searchParams.get('t')||'';
 if(!/^[a-f0-9]{64}$/.test(t))return confirmPage('<p>Invalid unsubscribe link.</p>',400);
 if(req.method==='GET')return confirmPage('<p>Stop GADDA newsletter emails.</p><form method="post" action="'+API+'/unsubscribe?t='+esc(t)+'"><button type="submit">Unsubscribe</button></form>');
 if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return plain('Request rejected',403);
 const body=new URLSearchParams(await bounded(req));
 if(req.headers.get('Origin')!==HOME&&body.get('List-Unsubscribe')!=='One-Click')return plain('Request rejected',403);
 await env.CONVERSION_DB.prepare(`INSERT INTO conversion_newsletter_optouts(email,unsubscribed_at)
 SELECT email,? FROM conversion_newsletter WHERE token_hash=? AND state='confirmed'
 ON CONFLICT(email) DO UPDATE SET unsubscribed_at=excluded.unsubscribed_at`).bind(now(),t).run();
 return confirmPage('<p>Your unsubscribe request has been processed.</p>');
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
const css=`#gadda-signup{width:min(90vw,400px);box-sizing:border-box;border:1px solid #d5d5d5;border-radius:16px;padding:25px;background:#fff;color:#202020;font:16px/1.45 system-ui;box-shadow:0 20px 70px #0004}#gadda-signup::backdrop{background:#10101077}#gadda-signup h2{font-size:24px;line-height:1.2;margin:0 28px 8px 0}#gadda-signup p{margin:0 0 16px}#gadda-signup input[type=email]{box-sizing:border-box;width:100%;border:1px solid #777;border-radius:8px;padding:12px;font:inherit}#gadda-signup label{display:block;font-size:13px;margin:10px 0}#gadda-signup button{cursor:pointer;font:inherit;border:0;border-radius:8px;padding:11px 14px}#gadda-signup .gadda-submit{display:block;background:#191919;color:#fff;width:100%;min-height:44px;margin-top:12px}#gadda-signup [hidden]{display:none!important}#gadda-signup .gadda-submit:disabled{opacity:.65;cursor:wait}#gadda-signup{margin:auto;max-height:calc(100dvh - 32px);overflow:auto}#gadda-signup .gadda-close{position:absolute;right:10px;top:8px;background:transparent;color:#222}#gadda-signup a{color:inherit;text-decoration:underline}#gadda-signup [role=status]{margin-top:10px;font-size:14px}#gadda-signup .gadda-note{font-size:12px;color:#555;margin:12px 0}#gadda-signup .gadda-guest{display:block;margin:8px auto 0;background:transparent;color:#555;text-decoration:underline}`;
function client(site){return `(()=>{
const site=${JSON.stringify(site)},api=${JSON.stringify(API)},nonce=document.currentScript?.nonce||'';
function start(){
 if(document.getElementById('gadda-signup')||!('HTMLDialogElement'in window))return;
 try{if(localStorage.getItem('gaddaNewsletterDoneV1')||sessionStorage.getItem('gaddaSignupSeen'))return;sessionStorage.setItem('gaddaSignupSeen','1')}catch{}
 const style=document.createElement('link');style.rel='stylesheet';style.href=api+'/popup.css?v=single1';document.head.append(style);
 const d=document.createElement('dialog');d.id='gadda-signup';d.setAttribute('aria-labelledby','gadda-signup-title');
 d.innerHTML='<button type="button" class="gadda-close" aria-label="Close">×</button><h2 id="gadda-signup-title">Sleep better with GADDA.</h2><p>Mattress tips, new launches and offers. Straight to your inbox.</p><form><label for="gadda-signup-email">Email address</label><input id="gadda-signup-email" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com"><button class="gadda-submit" type="submit">Subscribe</button><p class="gadda-note">By subscribing, you agree to receive GADDA emails. Unsubscribe anytime. <a href="/policies/privacy" target="_blank" rel="noopener">Privacy</a></p><div class="gadda-challenge"></div><div role="status" aria-live="polite"></div></form><button class="gadda-guest" type="button">Continue as guest</button>';
 document.body.append(d);
 const form=d.querySelector('form'),email=d.querySelector('input[type=email]'),button=d.querySelector('.gadda-submit'),status=d.querySelector('[role=status]'),challenge=d.querySelector('.gadda-challenge');
 let token='',widget=null,loading=false,pending=false,busy=false,done=false,closed=false,timer=null;
 function close(){d.close()}
 d.querySelector('.gadda-close').onclick=close;d.querySelector('.gadda-guest').onclick=close;
 d.addEventListener('close',()=>{closed=true;clearTimeout(timer);if(widget!==null)try{window.turnstile.remove(widget)}catch{};d.remove()});
 function restore(message){clearTimeout(timer);pending=false;busy=false;email.disabled=false;button.disabled=false;button.textContent='Subscribe';status.textContent=message;}
 function reset(){token='';if(widget!==null)try{window.turnstile.reset(widget)}catch{widget=null;loading=false;}}
 async function send(){if(!pending||!token||busy||done||closed)return;pending=false;busy=true;clearTimeout(timer);const t=token;token='';button.textContent='Subscribing…';status.textContent='';
  try{const r=await fetch(api+'/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.value,consent:true,token:t}),signal:AbortSignal.timeout(30000)});const b=await r.json();
   if(!r.ok||b.ok!==true)throw Error(b.error||'Please try again.');
   done=true;busy=false;try{localStorage.setItem('gaddaNewsletterDoneV1','1')}catch{};
   window.dispatchEvent(new Event('gadda:newsletter-saved'));
   if(closed)return;button.hidden=true;email.disabled=true;challenge.hidden=true;status.textContent='Thanks! Your newsletter request is saved.';d.querySelector('.gadda-guest').textContent='Continue shopping';
  }catch(e){if(closed)return;restore(e?.message||'Connection unavailable. Please try again.');reset()}
 }
 function load(){if(loading||widget!==null||closed||done)return;loading=true;
  const mount=()=>{loading=false;if(closed||done||widget!==null)return;if(!window.turnstile){restore('Security check unavailable. Please try again.');return}try{widget=window.turnstile.render(challenge,{sitekey:site,action:'newsletter',appearance:'interaction-only',callback:t=>{if(done||closed||busy)return;token=t;if(pending)void send()},'expired-callback':()=>{token='';if(pending&&!busy){restore('Security check expired. Please retry.');reset()}},'error-callback':()=>{token='';if(!done&&!busy&&!closed)restore('Security check unavailable. Please try again.')}})}catch{restore('Security check unavailable. Please try again.')}};
  if(window.turnstile?.render){mount();return}const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';if(nonce)s.nonce=nonce;s.onload=mount;s.onerror=()=>{loading=false;s.remove();restore('Security check unavailable. Please retry.')};document.head.append(s);
 }
 form.addEventListener('focusin',load);
 form.onsubmit=e=>{e.preventDefault();if(pending||busy||done||closed||!form.reportValidity())return;pending=true;button.disabled=true;email.disabled=true;button.textContent='Subscribing…';if(token){void send();return}status.textContent='Checking security…';timer=setTimeout(()=>{restore('Security check timed out. Please retry.');reset()},45000);if(widget!==null){try{window.turnstile.reset(widget)}catch{widget=null;loading=false;load()}}else load()};
 d.showModal();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();})();`;}

function cspNonce(res){const c=res.headers.get('content-security-policy');if(!c)return '';const dirs=new Map(c.split(';').map(s=>s.trim().split(/\s+/)).filter(x=>x[0]).map(x=>[x[0],x.slice(1)]));const src=dirs.get('script-src-elem')||dirs.get('script-src')||dirs.get('default-src');if(!src)return '';const n=src.find(x=>/^'nonce-[A-Za-z0-9+/_=-]+'$/.test(x));if(n)return n.slice(7,-1);return src.includes("'self'")&&!src.includes("'strict-dynamic'")?'':null;}

// GADDA_GLOBAL_OG_IMAGE_V1
function ensureHomeSocialImage(req, response) {
  if (
    req.method !== 'GET' ||
    response.status !== 200 ||
    req.headers.has('RSC') ||
    !response.headers.get('Content-Type')?.includes('text/html')
  ) return response;

  let hasImage = false;
  let hasType = false;
  // GADDA_OG_TYPE_V1

  const headers = new Headers(response.headers);
  headers.delete('Content-Length');
  headers.delete('ETag');

  const markup =
    '<meta property="og:image" content="https://gadda.store/edge-preview/gadda-pro/og-gadda-pro.jpg">' +
    '<meta property="og:image:type" content="image/jpeg">' +
    '<meta property="og:image:alt" content="GADDA Pro mattress construction">';

  return new HTMLRewriter()
    .on('head meta[property="og:type"]', {
      element(e) {
        if (e.getAttribute('content')?.trim()) {
          hasType = true;
        }
      }
    })
    .on('head meta[property="og:image"]', {
      element(e) {
        if (e.getAttribute('content')?.trim()) {
          hasImage = true;
        }
      }
    })
    .on('head', {
      element(e) {
        e.onEndTag(end => {
          if (!hasType) {
            end.before(
              '<meta property="og:type" content="website">',
              {html: true}
            );
          }
          if (!hasImage) {
            end.before(markup, {html: true});
          }
        });
      }
    })
    .transform(new Response(response.body, {
      status: response.status,
      headers
    }));
}

export async function home(req,env,ctx,supplied){
 if(!supplied)ctx.passThroughOnException();const r=ensureHomeSocialImage(req,supplied||await fetch(req));if(req.method!=='GET'||r.status!==200||!r.headers.get('Content-Type')?.includes('text/html')||req.headers.has('RSC')||!goodSite(env.CONVERSION_SITE_KEY)||!env.CONVERSION_RESEND_KEY||!env.CONVERSION_TURNSTILE_SECRET)return r;
 const nonce=cspNonce(r);if(nonce===null)return r;
 const h=new Headers(r.headers);h.delete('Content-Length');h.delete('ETag');h.set('X-Gadda-Newsletter','edge');h.set('Cache-Control','private, no-store');
 const markup='<script defer src="'+API+'/popup.js?v=single1"'+(nonce?' nonce="'+esc(nonce)+'"':'')+'></script>';
 return new HTMLRewriter().on('head',{element(e){e.append(markup,{html:true})}}).transform(new Response(r.body,{status:r.status,headers:h}));
}
export default {async fetch(req,env,ctx){const u=new URL(req.url);if(u.hostname!=='gadda.store')return original.fetch(req,env,ctx);
 try{

  // GADDA_DIRECT_SOCIAL_IMAGE_V1
  if(u.pathname===ROOT+'/og-gadda-pro.jpg'){
    if(!['GET','HEAD'].includes(req.method)){
      return new Response('Method not allowed',{status:405});
    }

    const bytes=Uint8Array.from(
      atob(socialJPEG), c=>c.charCodeAt(0)
    );

    return new Response(
      req.method==='HEAD'?null:bytes,
      {
        status:200,
        headers:{
          'Content-Type':'image/jpeg',
          'Content-Length':String(bytes.byteLength),
          'Cache-Control':'public, max-age=300',
          'X-Content-Type-Options':'nosniff',
          'Content-Disposition':'inline'
        }
      }
    );
  }

  if(u.pathname===API+'/popup.js'&&req.method==='GET')return new Response(client(env.CONVERSION_SITE_KEY||''),{headers:{...HEADERS,'Content-Type':'application/javascript; charset=utf-8'}});
  if(u.pathname===API+'/popup.css'&&req.method==='GET')return new Response(css,{headers:{...HEADERS,'Content-Type':'text/css; charset=utf-8'}});
  if(u.pathname===API+'/config'&&req.method==='GET')
    return goodSite(env.CONVERSION_SITE_KEY)
      ? json({siteKey:env.CONVERSION_SITE_KEY,enforced:true})
      : json({error:'Signup unavailable'},503);
  if(u.pathname===API+'/signup')return await signup(req,env,ctx);
  if(u.pathname===API+'/confirm')return await confirm(req,env,ctx,u);
  if(u.pathname===API+'/unsubscribe')return await unsubscribe(req,env,ctx,u);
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
