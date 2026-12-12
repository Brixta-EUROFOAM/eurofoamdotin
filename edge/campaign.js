(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const form = $('lead-form'), button = $('send'), status = $('status');
  const base = '/mattresses/gadda-pro?variant=true';
  const params = new URLSearchParams(location.search);
  const optOut = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  function consent() {
    if (optOut()) return {};
    try {
      const raw = document.cookie.split('; ').find(x => x.startsWith('gd_consent='));
      const c = JSON.parse(decodeURIComponent(raw.slice('gd_consent='.length)));
      return c.v === 2 ? c : {};
    } catch { return {}; }
  }
  const clean = (s, max) => typeof s === 'string' && /^[\w .-]+$/.test(s) && !/\d{10,}/.test(s) ? s.slice(0,max) : '';
  function acquisition() {
    if (!consent().marketing) return undefined;
    return {source:clean(params.get('utm_source'),70) || (params.has('fbclid') ? 'meta' : ''),medium:clean(params.get('utm_medium'),70),campaign:clean(params.get('utm_campaign'),120),content:clean(params.get('utm_content'),120),term:clean(params.get('utm_term'),120),landing:location.pathname};
  }
  function updateLinks() {
    const target = new URL(base, location.origin);
    const a = acquisition();
    if (a) {
      for (const k of ['source','medium','campaign','content','term']) if (a[k]) target.searchParams.set('utm_'+k,a[k]);
      const click = params.get('fbclid');
      if (click && /^[A-Za-z0-9_-]{1,256}$/.test(click)) target.searchParams.set('fbclid',click);
      try { if (!sessionStorage.getItem('gadda-acquisition-session')) sessionStorage.setItem('gadda-acquisition-session',JSON.stringify(a)); } catch {}
    }
    document.querySelectorAll('a.buy').forEach(x => { x.href=target.pathname+target.search; });
  }
  const id = prefix => prefix+'-'+(crypto.randomUUID ? crypto.randomUUID() : Date.now()+'-'+Math.random().toString(36).slice(2));
  let viewed = false;
  function track(type,label) {
    if (!consent().analytics) return;
    try {
      const vk='eurofoam-visitor-v1', sk='eurofoam-session-v1';
      let visitorId=localStorage.getItem(vk);
      if (!visitorId) {visitorId=id('visitor');localStorage.setItem(vk,visitorId);}
      let s;try{s=JSON.parse(localStorage.getItem(sk));}catch{}
      if (!s?.id || Date.now()-s.lastActivity>=1800000) s={id:id('session')};
      s.lastActivity=Date.now();localStorage.setItem(sk,JSON.stringify(s));
      const a=acquisition()||{};
      const body=JSON.stringify({type,label,visitorId,sessionId:s.id,path:location.pathname,productSlug:'gadda-pro',device:innerWidth<640?'mobile':innerWidth<1024?'tablet':'desktop',viewportWidth:innerWidth,utmSource:a.source,utmMedium:a.medium,utmCampaign:a.campaign});
      const blob=new Blob([body],{type:'application/json'});
      if (!navigator.sendBeacon?.('/api/telemetry',blob)) void fetch('/api/telemetry',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
    } catch {}
  }
  function pageView(){if (!viewed && consent().analytics){viewed=true;track('page_view','athlete_recovery_edge');}}
  const initial=consent(); $('analytics').checked=initial.analytics===true; $('marketing').checked=initial.marketing===true;
  if (optOut()) { $('analytics').disabled=true; $('marketing').disabled=true; $('privacy-status').textContent='Your browser privacy signal keeps optional tracking off.'; }
  function saveConsent(allow) {
    const state={v:2,at:new Date().toISOString(),id:id('consent'),analytics:allow&&!optOut()&&$('analytics').checked,marketing:allow&&!optOut()&&$('marketing').checked};
    document.cookie='gd_consent='+encodeURIComponent(JSON.stringify(state))+'; Path=/; Max-Age=15552000; SameSite=Lax; Secure';
    $('analytics').checked=state.analytics;$('marketing').checked=state.marketing;
    if (!state.analytics) {viewed=false;try{localStorage.removeItem('eurofoam-visitor-v1');localStorage.removeItem('eurofoam-session-v1');}catch{}}
    if (!state.marketing) {try{sessionStorage.removeItem('gadda-acquisition-session');}catch{}}
    void fetch('/api/consent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...state,source:optOut()?'gpc':'banner'}),keepalive:true}).catch(()=>{});
    updateLinks();pageView();$('privacy-status').textContent='Choices saved.';
  }
  $('save').addEventListener('click',()=>saveConsent(true));$('reject').addEventListener('click',()=>saveConsent(false));
  document.querySelectorAll('a.buy').forEach(a=>a.addEventListener('click',()=>{updateLinks();track('campaign_click','edge_buy');}));
  let config=null, setup=null, token='', widget=null, busy=false, sent=false;
  function say(text,ok=false){if(sent&&!ok)return;status.textContent=text;status.dataset.ok=String(ok);}
  async function security(){
    if (config && (!config.enforced || widget!==null)) return config;
    if (setup) return setup;
    setup=(async()=>{
      const r=await fetch('/api/turnstile/config',{cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (!r.ok) throw Error('Security configuration unavailable. Please try again or use Contact.');
      const c=await r.json();if(typeof c.enforced!=='boolean')throw Error('Security configuration unavailable.');
      if(c.enforced){
        if(typeof c.siteKey!=='string'||!c.siteKey)throw Error('Security verification unavailable. Please use Contact.');
        if(!window.turnstile)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;const timer=setTimeout(()=>{script.remove();reject(Error('Security check could not load. Try again.'));},12000);script.onload=()=>{clearTimeout(timer);resolve();};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Security check could not load. Try again.'));};document.head.append(script);});
        if(!window.turnstile)throw Error('Security check could not initialize.');
        widget=window.turnstile.render($('challenge'),{sitekey:c.siteKey,action:'lead',theme:'dark',callback:t=>{token=t;say('Security verified. You can submit.');},'expired-callback':()=>{token='';say('Security check expired. Please complete it again.');},'error-callback':()=>{token='';say('Security check failed. Please retry.');}});
      }
      config=c;return c;
    })();
    try{return await setup;}finally{setup=null;}
  }
  form.addEventListener('focusin',()=>{void security().catch(()=>{});});
  document.querySelectorAll('[data-intent=lead]').forEach(a=>a.addEventListener('click',()=>{track('campaign_click','edge_lead');void security().catch(()=>{});}));
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||sent)return;
    const f=new FormData(form);const name=String(f.get('name')||'').trim();const phone=String(f.get('phone')||'').replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');
    if(name.length<2||!(/^[6-9]\d{9}$/).test(phone)){say('Enter your name and a valid 10-digit Indian mobile number.');return;}
    if(!f.get('permission')){say('Please confirm that we may call you about this enquiry.');return;}
    busy=true;button.disabled=true;button.textContent='Sending…';say('');
    try{
      const c=await security();if(c.enforced&&!token){say('Complete the security check, then request your callback.');return;}
      const res=await fetch('/api/callback',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({name,phone,website:String(f.get('website')||''),when:'Any time',message:'GADDA Pro | After the Last Rep edge campaign | Customer requested callback about sizing, price and delivery. Size: '+String(f.get('size')||'Not sure')+' | Permission to call about this enquiry confirmed.',turnstileToken:token,acquisition:acquisition()})});
      const data=await res.json().catch(()=>({}));if(!res.ok||data.ok!==true)throw Error(data.error||'Could not send your request. Please try again.');
      sent=true;track('callback_submit','athlete_recovery_edge');form.reset();form.querySelectorAll('input,select,button').forEach(x=>x.disabled=true);button.textContent='Callback requested';say('Request received. We’ll call you about your enquiry. You can also continue to buy.',true);return;
    }catch(err){say(err.message||'Could not send. Please try again.');token='';if(widget!==null)try{window.turnstile.reset(widget);}catch{}}
    finally{busy=false;if(!sent){button.disabled=false;button.textContent='Request my callback →';}}
  });
  window.addEventListener('gadda-edge-add',()=>track('add_to_cart','edge_purchase'));
  button.disabled=false;updateLinks();pageView();
})();
