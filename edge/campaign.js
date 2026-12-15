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
  function track(type,label,extra={}) {
    if (!consent().analytics) return;
    try {
      const vk='eurofoam-visitor-v1', sk='eurofoam-session-v1';
      let visitorId=localStorage.getItem(vk);
      if (!visitorId) {visitorId=id('visitor');localStorage.setItem(vk,visitorId);}
      let s;try{s=JSON.parse(localStorage.getItem(sk));}catch{}
      if (!s?.id || Date.now()-s.lastActivity>=1800000) s={id:id('session')};
      s.lastActivity=Date.now();localStorage.setItem(sk,JSON.stringify(s));
      const a=acquisition()||{};
      const body=JSON.stringify({type,label,visitorId,sessionId:s.id,path:location.pathname,productSlug:'gadda-pro',device:deviceCategory()+' '+osCategory(),viewportWidth:innerWidth,utmSource:a.source,utmMedium:a.medium,utmCampaign:a.campaign,
        referrer:consent().marketing?referralHost():undefined,
        depth:extra.depth,
        durationSeconds:extra.durationSeconds,
        value:extra.value});
      const blob=new Blob([body],{type:'application/json'});
      if (!navigator.sendBeacon?.('/api/telemetry',blob)) void fetch('/api/telemetry',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
    } catch {}
  }
  function pageView(){if (!viewed && consent().analytics){viewed=true;measurementStart=Date.now();
        engagementSent=false;
        recordedDepth.clear();
        track('page_view',pageLabel());}}

  // GADDA_META_PIXEL_V1
  let metaInitialized = false;

  function syncMetaPixel() {
    if (!consent().marketing) {
      if (metaInitialized && window.fbq) {
        window.fbq('consent', 'revoke');
      }
      return;
    }

    if (metaInitialized) {
      window.fbq('consent', 'grant');
      return;
    }

    !function(f,b,e,v,n,t,s) {
      if(f.fbq)return;
      n=f.fbq=function(){
        n.callMethod?
        n.callMethod.apply(n,arguments):
        n.queue.push(arguments)
      };
      if(!f._fbq)f._fbq=n;
      n.push=n;
      n.loaded=!0;
      n.version='2.0';
      n.queue=[];
      t=b.createElement(e);
      t.async=!0;
      t.src=v;
      s=b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t,s);
    }(window,document,'script',
      'https://connect.facebook.net/en_US/fbevents.js');

    window.fbq('consent','grant');
    window.fbq('init','1792537242876517');
    window.fbq('trackSingle','1792537242876517','PageView');

    metaInitialized = true;
  }

  const initial=consent(); $('analytics').checked=initial.analytics===true; $('marketing').checked=initial.marketing===true;
  if (optOut()) { $('analytics').disabled=true; $('marketing').disabled=true; $('privacy-status').textContent='Your browser privacy signal keeps optional tracking off.'; }
  function saveConsent(allow) {
    const state={v:2,at:new Date().toISOString(),id:id('consent'),analytics:allow&&!optOut()&&$('analytics').checked,marketing:allow&&!optOut()&&$('marketing').checked};
    document.cookie='gd_consent='+encodeURIComponent(JSON.stringify(state))+'; Path=/; Max-Age=15552000; SameSite=Lax; Secure';
    $('analytics').checked=state.analytics;$('marketing').checked=state.marketing;
    if (!state.analytics) {viewed=false;try{localStorage.removeItem('eurofoam-visitor-v1');localStorage.removeItem('eurofoam-session-v1');}catch{}}
    if (!state.marketing) {try{sessionStorage.removeItem('gadda-acquisition-session');}catch{}}
    void fetch('/api/consent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...state,source:optOut()?'gpc':'banner'}),keepalive:true}).catch(()=>{});
    updateLinks();pageView();syncMetaPixel();$('privacy-status').textContent='Choices saved.';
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

  // GADDA_RECOVERY_CONCIERGE_V1
  (() => {
    const invite = document.getElementById('recovery-invite');
    if (!invite) return;

    let dismissed = false;
    let opened = false;
    let checkoutStarted = false;

    const close = () => {
      dismissed = true;
      invite.hidden = true;
    };

    function selection(id) {
      const field = document.getElementById(id);
      return field?.selectedOptions?.[0]?.textContent?.trim() || '';
    }

    function message() {
      const size = selection('buy-size');
      const height = selection('buy-height');
      const core = selection('buy-core');
      return [
        'Hi GADDA! I am interested in GADDA Pro.',
        size ? 'Size: ' + size : '',
        height ? 'Thickness: ' + height : '',
        core ? 'Support: ' + core : '',
        'Please confirm the current price and delivery.'
      ].filter(Boolean).join('\n');
    }

    document.querySelectorAll('[data-recovery-wa]')
      .forEach(link => {
        link.addEventListener('click', () => {
          link.href = 'https://wa.me/919957486346?text='
            + encodeURIComponent(message());

          track('campaign_click',
            'edge_whatsapp_' + link.dataset.recoveryWa);

          close();
        });
      });

    document.querySelectorAll('[data-recovery-dismiss]')
      .forEach(button => button.addEventListener('click', close));

    document.querySelector('[data-recovery-callback]')
      ?.addEventListener('click', () => {
        track('campaign_click', 'edge_recovery_callback');
        close();
      });

    document.getElementById('buy-submit')
      ?.addEventListener('click', () => {
        checkoutStarted = true;
        close();
      });

    document.getElementById('lead-form')
      ?.addEventListener('focusin', close);

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !invite.hidden) close();
    });

    function offer() {
      if (dismissed || opened || checkoutStarted) return;
      if (document.visibilityState !== 'visible') return;
      if (document.activeElement?.matches(
        'input, select, textarea, button'
      )) return;

      opened = true;
      invite.hidden = false;

      track('campaign_click', 'edge_recovery_invite_shown');
    }

    setTimeout(offer, 25000);
  })();


  // GADDA_INTELLIGENCE_V2

  let measurementStart = 0;
  let engagementSent = false;
  const recordedDepth = new Set();

  function deviceCategory() {
    return innerWidth < 640 ? 'mobile'
      : innerWidth < 1024 ? 'tablet' : 'desktop';
  }

  function osCategory() {
    const ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone|iPad|iPod/i.test(ua) ||
        (/Macintosh/i.test(ua) &&
         navigator.maxTouchPoints > 1)) return 'iOS';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Macintosh|Mac OS/i.test(ua)) return 'macOS';
    if (/CrOS/i.test(ua)) return 'ChromeOS';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'Unknown';
  }

  function referralHost() {
    try {
      const host = new URL(document.referrer).hostname;
      return host === location.hostname ? '' : host;
    } catch { return ''; }
  }

  function safeLabel(value) {
    return String(value || '')
      .replace(/×/g,'x')
      .replace(/[^a-zA-Z0-9 ._-]/g,' ')
      .replace(/\d{10,}/g,'')
      .trim().slice(0,80);
  }

  function pageLabel() {
    const creative = consent().marketing
      ? safeLabel(params.get('utm_content')) : '';
    return safeLabel(
      'athlete_recovery_edge' +
      (creative ? ' ad ' + creative : '')
    );
  }

  for (const field of [
    'buy-group','buy-size','buy-height','buy-core'
  ]) {
    document.getElementById(field)
      ?.addEventListener('change', event => {
        if (!consent().analytics) return;
        track('campaign_click',safeLabel(
          'edge_config_' + field + ' ' + event.target.value
        ));
      });
  }

  document.getElementById('buy-submit')
    ?.addEventListener('click', () => {
      const price = Number(
        (document.getElementById('buy-price')
          ?.textContent || '').replace(/[^\d]/g,'')
      );
      track('campaign_click','edge_checkout_requested',
        {value:price || undefined});
    });

  window.addEventListener('scroll', () => {
    if (!consent().analytics) return;

    const maximum = Math.max(
      document.documentElement.scrollHeight-innerHeight,1
    );
    const depth = Math.round(scrollY/maximum*100);

    for (const level of [25,50,75,100]) {
      if (depth>=level && !recordedDepth.has(level)) {
        recordedDepth.add(level);
        track('scroll_depth','edge_scroll',{depth:level});
      }
    }
  },{passive:true});

  function finishEngagement() {
    if (!consent().analytics ||
        !measurementStart || engagementSent) return;

    engagementSent=true;

    track('page_engagement','edge_engagement',{
      durationSeconds:Math.min(
        86400,Math.round((Date.now()-measurementStart)/1000)
      )
    });
  }

  window.addEventListener('pagehide',finishEngagement);

  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='hidden')
      finishEngagement();
  });

  const privacy=document.getElementById('gd-privacy');

  if(privacy && !optOut() && consent().v!==2)
    privacy.hidden=false;

  $('gd-accept')?.addEventListener('click',()=>{
    $('analytics').checked=true;
    $('marketing').checked=true;
    saveConsent(true);
    privacy.hidden=true;
  });

  $('gd-reject')?.addEventListener('click',()=>{
    saveConsent(false);
    privacy.hidden=true;
  });

  $('gd-custom')?.addEventListener('click',()=>{
    const preferences=$('analytics')?.closest('details');
    if(preferences){
      preferences.open=true;
      preferences.scrollIntoView({block:'center'});
    }
  });

  for(const choice of ['save','reject']){
    $(choice)?.addEventListener('click',()=>{
      if(privacy) privacy.hidden=true;
    });
  }

  button.disabled=false;updateLinks();pageView();syncMetaPixel();
})();


// GADDA_DREAMSCAPE_V4
(()=>{
 const stage=document.getElementById('ds-frame'); if(!stage)return;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const fine=matchMedia('(pointer:fine)');
 const caption=document.getElementById('ds-scene-caption');
 const captions={earth:'01 / The Blue Marble · Apollo 17 / NASA',saturn:'02 / Saturn · NASA / Kevin Gill',quiet:'03 / Quiet · An imagined world'};
 stage.querySelectorAll('[data-ds-world]').forEach(button=>button.addEventListener('click',()=>{
  const w=button.dataset.dsWorld;if(!Object.hasOwn(captions,w))return;
  stage.dataset.world=w;caption.textContent=captions[w];
  stage.querySelectorAll('[data-ds-world]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 }));
 let frame=0;stage.addEventListener('pointermove',e=>{
  if(reduce.matches||!fine.matches||e.pointerType==='touch')return;
  const r=stage.getBoundingClientRect();const x=(e.clientX-r.left)/r.width-.5;const y=(e.clientY-r.top)/r.height-.5;
  cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{stage.style.setProperty('--dx',(x*38).toFixed(1)+'px');stage.style.setProperty('--dy',(y*24).toFixed(1)+'px')});
 });stage.addEventListener('pointerleave',()=>{cancelAnimationFrame(frame);stage.style.setProperty('--dx','0px');stage.style.setProperty('--dy','0px')});
 const reasons={old:['Retire it with dignity. Tell us your current mattress size and what you would like to change.','I want to replace my old mattress. Please help me choose GADDA Pro.'],new:['Start with your bed dimensions. We can help you choose thickness, construction and price.','I am setting up a new bedroom. Please help me choose GADDA Pro.'],price:['Fair enough. Send us your bed size, or see the exact price using the configurator below.','Please send me the GADDA Pro price and delivery details.']};
 const answer=document.getElementById('ds-answer');const link=document.getElementById('ds-reason-wa');
 document.querySelectorAll('[data-ds-reason]').forEach(button=>button.addEventListener('click',()=>{
  const val=reasons[button.dataset.dsReason];if(!val)return;answer.textContent=val[0];link.href='https://wa.me/919957486346?text='+encodeURIComponent('Hi GADDA! '+val[1]);document.querySelectorAll('[data-ds-reason]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 }));
})();


// GADDA_CINEMATIC_V1
(() => {
  const $ = id => document.getElementById(id);
  const film = $('gd-film'), gate = $('gdf-gate'), form = $('lead-form');
  if (!film || !gate || !form) return;
  const scenes = [...film.querySelectorAll('[data-gdf-scene]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const chapters = [
    ['01 / 04 — THE CITY','The city<br>clocks out.','One last journey before tomorrow begins.','Take me closer ↓'],
    ['02 / 04 — THE HOUSE','Out of<br>office.','No meetings. No more reps. Just you.','Open the door ↓'],
    ['03 / 04 — THE ROOM','Do not<br>disturb.','Your only assignment tonight: switch off.','Reveal the mattress ↓'],
    ['04 / 04 — THE REVEAL','GADDA<br>PRO.','Choose your size, thickness and support. Make rest part of your routine.','Choose my size →']
  ];
  let active = -1, queued = false;
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  function render(forced) {
    const range = Math.max(1,film.offsetHeight-film.querySelector('.gdf-stage').offsetHeight);
    const p = typeof forced==='number' ? forced : reduced.matches ? Math.max(0,active) : clamp(-film.getBoundingClientRect().top/range,0,1)*3;
    const index = Math.round(p);
    scenes.forEach((scene,i)=>{
      scene.style.opacity=String(reduced.matches ? Number(i===index) : clamp(1-Math.abs(p-i),0,1));
      scene.style.transform=reduced.matches?'none':`scale(${1+clamp(p-i+0.45,0,1)*0.38})`;
    });
    film.style.setProperty('--p',String(p/3));
    if(index!==active){active=index;const c=chapters[index];$('gdf-step').textContent=c[0];$('gdf-title').innerHTML=c[1];$('gdf-text').textContent=c[2];$('gdf-next').textContent=c[3];}
  }
  function queue(){if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;render();});}}
  window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);render(0);
  $('gdf-next').addEventListener('click',()=>{
    if(active===3){$('purchase').scrollIntoView({behavior:reduced.matches?'instant':'smooth'});return;}
    const next=active+1;if(reduced.matches){render(next);return;}
    const range=film.offsetHeight-film.querySelector('.gdf-stage').offsetHeight;
    window.scrollTo({top:window.scrollY+film.getBoundingClientRect().top+range*next/3,behavior:'smooth'});
  });
  // Reuse the existing callback handler, including Turnstile and explicit consent.
  // Store only a session flag, never the customer's phone number in localStorage.
  let seen=false;try{seen=sessionStorage.getItem('gaddaCinematicSeenV1')==='1';}catch{}
  if(seen||!gate.showModal) return;
  const anchor=document.createComment('gdf callback original location');form.before(anchor);
  $('gdf-form-slot').append(form);
  const phone=form.querySelector('[name=phone]');
  const oldPlaceholder=phone?.placeholder;
  if(phone)phone.placeholder='10-digit WhatsApp mobile number';
  const status=$('status');let observer;
  function finish(){
    if(gate.open)gate.close();
    observer?.disconnect();anchor.replaceWith(form);
    if(phone)phone.placeholder=oldPlaceholder;
    try{sessionStorage.setItem('gaddaCinematicSeenV1','1');}catch{}
  }
  $('gdf-skip').addEventListener('click',finish);
  gate.addEventListener('cancel',e=>{e.preventDefault();finish();});
  observer=new MutationObserver(()=>{if(status.dataset.ok==='true')finish();});
  observer.observe(status,{attributes:true,attributeFilter:['data-ok']});
  try{gate.showModal();}catch{finish();}
})();

