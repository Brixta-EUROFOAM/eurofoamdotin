// Read-only Hyperdrive checks. Never expose connection strings or query errors.
export const HEALTH_MAX_AGE=150000;
export async function probe(binding,createClient){
 if(!binding?.connectionString)return {reachable:false};
 let c;
 try{
  c=createClient(binding.connectionString);
  await c.connect();
  // Volatile expression + restricted catalogue access, rather than a cached SELECT 1.
  const r=await c.query('SELECT clock_timestamp() AS checked_at, (SELECT count(*) FROM gadda.store WHERE id=1) AS catalogue_rows');
  return {reachable:r.rows.length===1, catalogueRows:Number(r.rows[0]?.catalogue_rows??0)};
 }catch{return {reachable:false};}
 finally{if(c)await c.end().catch(()=>{});}
}
export function evaluate(row,now=Date.now()){
 const valid=!!row&&Number.isFinite(Number(row.checked_at))&&now-Number(row.checked_at)>=0&&now-Number(row.checked_at)<=HEALTH_MAX_AGE;
 const primary=valid&&Number(row.primary_ok)===1, backup=valid&&Number(row.backup_ok)===1;
 return {fresh:valid,primaryReachable:primary,backupReachable:backup,checkedAt:valid?new Date(Number(row.checked_at)).toISOString():null,
   recommendedPaymentMode:primary||backup?'check_existing_checkout':'cod_only',
   previewOnly:true,liveOrdersEnabled:false};
}
export async function refreshHealth(env,createClient,now=Date.now()){
 const [a,b]=await Promise.all([probe(env.HYPERDRIVE,createClient),probe(env.HYPERDRIVE_BACKUP,createClient)]);
 const db=env.ORDER_INBOX;
 await db.prepare('INSERT INTO continuity_health(id,checked_at,primary_ok,backup_ok,primary_catalogue_rows,backup_catalogue_rows) VALUES(1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET checked_at=excluded.checked_at,primary_ok=excluded.primary_ok,backup_ok=excluded.backup_ok,primary_catalogue_rows=excluded.primary_catalogue_rows,backup_catalogue_rows=excluded.backup_catalogue_rows WHERE excluded.checked_at>=continuity_health.checked_at').bind(now,Number(a.reachable),Number(b.reachable),a.catalogueRows??null,b.catalogueRows??null).run();
 return evaluate({checked_at:now,primary_ok:Number(a.reachable),backup_ok:Number(b.reachable)},Date.now());
}
export async function statusResponse(env){
 let row;try{row=await env.ORDER_INBOX.prepare('SELECT checked_at,primary_ok,backup_ok FROM continuity_health WHERE id=1').first();}catch{}
 return Response.json(evaluate(row),{headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
}
