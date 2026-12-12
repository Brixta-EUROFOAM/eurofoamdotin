(() => {
  'use strict';
  const snapshot = {{PRICEJSON}};
  const $ = id => document.getElementById(id);
  const group=$('buy-group'), size=$('buy-size'), height=$('buy-height'), core=$('buy-core');
  const price=$('buy-price'), status=$('buy-status'), button=$('buy-submit');
  const money=n=>'₹'+Number(n).toLocaleString('en-IN');
  const common={Single:'72 × 36',Double:'72 × 48',Queen:'75 × 60',King:'78 × 72'};
  let busy=false, leaving=false;
  const key=(s,h,v)=>JSON.stringify([s,h,v]);
  const matrix=new Map(snapshot.lines.map(x=>[key(x.size,x.height,x.variant),x]));
  function current(){return matrix.get(key(size.value,height.value,core.value));}
  function say(t){status.textContent=t;}
  function show(){const x=current();price.textContent=x?money(x.unitPrice):'Unavailable';button.disabled=busy||!x;say('Published price · checked again before checkout.');}
  function dimensions(){const rows=[...new Set(snapshot.lines.filter(x=>x.size.startsWith(group.value+' ')).map(x=>x.size))];size.replaceChildren(...rows.map(s=>new Option(s.slice(group.value.length+1),s)));const d=rows.find(s=>s.includes(common[group.value]));if(d)size.value=d;show();}
  group.addEventListener('change',dimensions);[size,height,core].forEach(el=>el.addEventListener('change',show));
  function setBusy(value){busy=value;[group,size,height,core].forEach(e=>e.disabled=value);button.disabled=value||!current();button.textContent=value?'Checking price…':'Continue to checkout →';}
  function acquisition(){try{if(navigator.globalPrivacyControl||navigator.doNotTrack==='1')return '';const c=JSON.parse(decodeURIComponent(document.cookie.split('; ').find(x=>x.startsWith('gd_consent=')).slice('gd_consent='.length)));if(c.v!==2||!c.marketing)return '';const p=new URLSearchParams(location.search), q=new URLSearchParams();for(const k of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term']){const v=p.get(k);if(v&&/^[\w .-]{1,120}$/.test(v)&&!/\d{10,}/.test(v))q.set(k,v);}const s=q.toString();return s?'?'+s:'';}catch{return '';}}
  async function buy(){if(busy)return;const chosen=current();if(!chosen)return;setBusy(true);say('Checking the current price…');try{
    const request={slug:'gadda-pro',size:chosen.size,height:chosen.height,variant:chosen.variant,quantity:1};
    const r=await fetch('/api/quote',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(12000),body:JSON.stringify({items:[request]})});
    if(!r.ok)throw Error('Live price unavailable. Try again or use the full shop below.');
    const data=await r.json();const x=data.lines?.[0];
    if(data.lines?.length!==1||x.slug!==request.slug||x.size!==request.size||x.height!==request.height||x.variant!==request.variant||x.quantity!==1||!Number.isSafeInteger(x.unitPrice)||x.unitPrice<=0||x.lineTotal!==x.unitPrice||data.total!==x.unitPrice)throw Error('This configuration has changed. Please use the full shop below.');
    if(x.unitPrice!==chosen.unitPrice){matrix.set(key(x.size,x.height,x.variant),x);price.textContent=money(x.unitPrice);say('Price updated to '+money(x.unitPrice)+'. Confirm by pressing checkout again.');return;}
    const id=`${x.slug}-${x.size}-${x.height}-${x.variant}`;
    let cart=[];const saved=localStorage.getItem('nova-cart');if(saved){cart=JSON.parse(saved);if(!Array.isArray(cart)||cart.some(i=>!i||typeof i.id!=='string'||typeof i.slug!=='string'))throw Error('Please open the full shop to review your existing cart.');}
    if(cart.length>20||(!cart.some(i=>i.id===id)&&cart.length>=20))throw Error('Your cart is full. Please review it in the shop.');
    const existing=cart.find(i=>i.id===id);const item={id,slug:x.slug,name:x.name,image:'/products/gadda-pro/v4-layers.webp',size:x.size,height:x.height,variant:x.variant,price:x.unitPrice,quantity:1};
    if(existing){item.quantity=Math.max(1,Math.min(10,Math.floor(Number(existing.quantity)||1)));cart=cart.map(i=>i.id===id?item:i);}else cart.push(item);
    localStorage.setItem('nova-cart',JSON.stringify(cart));
    leaving=true;window.dispatchEvent(new Event('gadda-edge-add'));say('Opening checkout…');location.assign('/checkout'+acquisition());
  }catch(err){say(err?.message||'Unable to open checkout. Please use the full shop below.');}finally{if(!leaving)setBusy(false);}}
  button.addEventListener('click',buy);window.addEventListener('pageshow',()=>{if(leaving){leaving=false;setBusy(false);show();}});
  group.value='Queen';height.value='6 inch';core.value='32D HR foam';dimensions();
})();
