// Supabase Edge Function: sayward-push, deploy with verify_jwt=false.
// Every user action explicitly verifies the bearer token. /dispatch requires CRON_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';
const URL=Deno.env.get('SUPABASE_URL')!;
const SRK=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON=Deno.env.get('SUPABASE_ANON_KEY')!;
const PUBLIC=Deno.env.get('VAPID_PUBLIC_KEY')||'';
const PRIVATE=Deno.env.get('VAPID_PRIVATE_KEY')||'';
const SUBJECT=Deno.env.get('VAPID_SUBJECT')||'mailto:admin@example.com';
const CRON=Deno.env.get('SAYWARD_PUSH_CRON_SECRET')||'';
const db=createClient(URL,SRK,{auth:{persistSession:false}});
if(PUBLIC&&PRIVATE)webpush.setVapidDetails(SUBJECT,PUBLIC,PRIVATE);
const cors={'Access-Control-Allow-Origin':'https://letssayward.github.io','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-sayward-cron-secret','Content-Type':'application/json'};
const answer=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:cors});
const safeTime=(s:unknown)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(s));
async function authorize(req:Request){const token=/^Bearer (.+)$/i.exec(req.headers.get('authorization')||'')?.[1];if(!token)throw Error('AUTH_REQUIRED');const c=createClient(URL,ANON,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false}});const {data:{user},error}=await c.auth.getUser(token);if(error||!user)throw Error('AUTH_REQUIRED');return user.id;}
const periods=['morning','lunch','evening'] as const;
const minutes=(s:string)=>{const [h,m]=s.split(':').map(Number);return h*60+m;};
async function dispatch(){
 if(!PUBLIC||!PRIVATE)throw Error('VAPID_NOT_CONFIGURED');
 const now=new Date(),parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const kv=Object.fromEntries(parts.map(p=>[p.type,p.value]));const date=`${kv.year}${kv.month}${kv.day}`,dateSQL=`${kv.year}-${kv.month}-${kv.day}`,current=Number(kv.hour)*60+Number(kv.minute);
 const {data:prefs,error:pe}=await db.from('sayward_push_preferences').select('*').eq('enabled',true);if(pe)throw pe;
 let sent=0,failed=0,skipped=0;
 for(const pref of prefs||[]){
  for(const period of periods){
   if(!pref[`${period}_on`])continue;
   const target=minutes(String(pref[`${period}_time`]).slice(0,5));
   let reminder=0;
   if(current!==target){if(!pref.followup_on)continue;const diff=current-target;const step=Number(pref.followup_minutes);if(diff<=0||diff%step||diff/step>Number(pref.followup_max)||current>=minutes(String(pref.quiet_time).slice(0,5)))continue;reminder=diff/step;}
   const key=`SAYWARD-${period.toUpperCase()}-${date}-${period==='evening'?20:15}Q-V1`;
   const {data:sessions}=await db.from('sayward_study_sessions').select('session_id,status,submitted_at').eq('user_id',pref.user_id).eq('issue_request_key',key).limit(1);
   const session=sessions?.[0];if(!session||session.status!=='issued'||session.submitted_at){skipped++;continue;}
   if(reminder){const {data:attempts}=await db.from('sayward_study_attempts').select('attempt_id').eq('user_id',pref.user_id).eq('session_id',session.session_id).not('submitted_at','is',null).limit(1);if(attempts?.length){skipped++;continue;}}
   const {data:existing}=await db.from('sayward_push_deliveries').select('id').eq('user_id',pref.user_id).eq('study_date',dateSQL).eq('period',period).eq('reminder_no',reminder).limit(1);if(existing?.length)continue;
   const {data:subscriptions}=await db.from('sayward_push_subscriptions').select('endpoint,p256dh,auth_key').eq('user_id',pref.user_id);if(!subscriptions?.length){skipped++;continue;}
   const url=`https://letssayward.github.io/sayward/?sw_push=${period}&sw_session=${encodeURIComponent(session.session_id)}`;
   const title=reminder?'SAYWARD · 아직 학습 전이에요':'SAYWARD · 오늘의 영어 학습';
   const body=(period==='morning'?'아침':period==='lunch'?'점심':'저녁')+` 패턴 ${period==='evening'?20:15}문제를 풀어보세요.`;
   let ok=false;
   for(const sub of subscriptions){try{await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth_key}},JSON.stringify({title,body,url,tag:`sw-${date}-${period}-${reminder}`}),{TTL:3600});ok=true;sent++;}catch(e){failed++;const code=(e as {statusCode?:number}).statusCode;if(code===404||code===410)await db.from('sayward_push_subscriptions').delete().eq('user_id',pref.user_id).eq('endpoint',sub.endpoint);}}
   if(ok)await db.from('sayward_push_deliveries').insert({user_id:pref.user_id,study_date:dateSQL,period,reminder_no:reminder,session_id:session.session_id,status:'sent'});
  }
 }
 return {sent,failed,skipped};
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 const path=new URL(req.url).pathname.split('/').at(-1);
 try{
  if(path==='public-key'&&req.method==='GET')return answer({publicKey:PUBLIC,configured:!!PUBLIC&&!!PRIVATE});
  if(path==='dispatch'){
    if(!CRON||req.headers.get('x-sayward-cron-secret')!==CRON)return answer({error:'FORBIDDEN'},403);
    return answer(await dispatch());
  }
  const uid=await authorize(req);
  if(path==='subscribe'&&req.method==='POST'){
   const x=await req.json();const sub=x?.subscription;
   if(!sub?.endpoint?.startsWith('https://')||!sub?.keys?.p256dh||!sub?.keys?.auth)return answer({error:'INVALID_SUBSCRIPTION'},400);
   const {error}=await db.from('sayward_push_subscriptions').upsert({user_id:uid,endpoint:sub.endpoint,p256dh:sub.keys.p256dh,auth_key:sub.keys.auth,updated_at:new Date().toISOString()},{onConflict:'user_id,endpoint'});if(error)throw error;return answer({ok:true});
  }
  if(path==='unsubscribe'&&req.method==='POST'){
   const x=await req.json();await db.from('sayward_push_subscriptions').delete().eq('user_id',uid).eq('endpoint',x?.endpoint||'');return answer({ok:true});
  }
  if(path==='prefs'&&req.method==='POST'){
   const x=await req.json(),times=['morning_time','lunch_time','evening_time','quiet_time'];if(!times.every(k=>safeTime(x[k])))return answer({error:'INVALID_TIME'},400);
   const values={user_id:uid,enabled:!!x.enabled,morning_on:!!x.morning_on,morning_time:x.morning_time,lunch_on:!!x.lunch_on,lunch_time:x.lunch_time,evening_on:!!x.evening_on,evening_time:x.evening_time,followup_on:!!x.followup_on,followup_minutes:Number(x.followup_minutes),followup_max:Number(x.followup_max),quiet_time:x.quiet_time,updated_at:new Date().toISOString()};
   if(![30,60,90,120].includes(values.followup_minutes)||![1,2,3].includes(values.followup_max))return answer({error:'INVALID_REMINDER'},400);
   const {error}=await db.from('sayward_push_preferences').upsert(values,{onConflict:'user_id'});if(error)throw error;return answer({ok:true});
  }
  return answer({error:'NOT_FOUND'},404);
 }catch(e){const msg=String((e as Error)?.message||e);return answer({error:msg},msg==='AUTH_REQUIRED'?401:500);}
});
