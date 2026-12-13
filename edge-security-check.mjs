const host = "gadda-main-storefront.zahr-abas166.workers.dev";
const path = "/__edge-security-check";
function page(body, status=200) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GADDA security check</title><body style="font:16px system-ui;max-width:600px;margin:60px auto;padding:20px"><h1>GADDA security check</h1>${body}</body></html>`, {status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
export async function securityCheck(request, env) {
  const url = new URL(request.url);
  if (url.hostname !== host || env.GADDA_LIVE_INTAKE !== "disabled") return new Response("Not found",{status:404});
  const site = env.GADDA_LIVE_TURNSTILE_SITE_KEY, secret = env.GADDA_LIVE_TURNSTILE_SECRET;
  if (!site || !secret || !/^[A-Za-z0-9_-]{20,200}$/.test(site) || /^(1x|2x|3x)0{8}/.test(site) || /^(1x|2x|3x)0{8}/.test(secret)) return page("<p>Production credentials missing or invalid.</p>",503);
  if (request.method === "GET") return page(`<p>Complete the real Cloudflare challenge and click Verify. No order will be created.</p><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script><form method="post" action="${path}"><div class="cf-turnstile" data-sitekey="${site}" data-action="order"></div><p><button type="submit">Verify security</button></p></form>`);
  if (request.method !== "POST" || request.headers.get("origin") !== url.origin || !request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return page("<p>Request rejected.</p>",403);
  try {
    if (!env.INTAKE_LIMIT || !(await env.INTAKE_LIMIT.limit({key:"security-test:"+(request.headers.get("cf-connecting-ip")||"unknown")})).success) return page("<p>Rate limited. Retry shortly.</p>",429);
    const reader=request.body?.getReader(); if(!reader)return page("<p>Missing token.</p>",422);
    let size=0;const decoder=new TextDecoder();let raw="";
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return page("<p>Request too large.</p>",413);}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
    const token=new URLSearchParams(raw).get("cf-turnstile-response");
    if(!token||token.length>2048)return page(`<p>Missing or invalid token. <a href="${path}">Retry</a></p>`,422);
    const result=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret,response:token}),signal:AbortSignal.timeout(7000)});
    if(!result.ok)return page("<p>Security service unavailable.</p>",503);
    const v=await result.json();
    if(v.success!==true||v.hostname!==host||v.action!=="order")return page(`<p>VERIFICATION FAILED. Check widget hostname, keys and challenge. <a href="${path}">Retry</a></p>`,422);
    return page("<h2>SECURITY VERIFIED</h2><p>Real Turnstile token, hostname and order action passed server-side validation.</p><p>No orders, payments or database writes were made.</p>");
  } catch {return page("<p>Verification unavailable. Retry shortly.</p>",503);}
}
