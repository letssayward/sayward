/* SAYWARD v7.0.25 - Web Push PWA integration; authentication managed by saywardAuth. */
(function(){'use strict';
const ENDPOINT='https://mxbikxkutmomhmddqlpg.supabase.co/functions/v1/sayward-push';
const $=id=>document.getElementById(id);
const status=text=>{const e=$('swPushState725');if(e)e.textContent=text;};
const auth=async()=>{const client=window.saywardAuth?.getClient?.();const snap=window.saywardAuth?.snapshot?.();if(!client||!snap?.authenticated)throw Error('SAYWARD 계정에 로그인해 주세요.');const {data:{session}}=await client.auth.getSession();if(!session?.access_token)throw Error('로그인 세션이 없습니다.');return session.access_token;};
async function call(path,data){const access=await auth();const response=await fetch(ENDPOINT+'/'+path,{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(data)});const body=await response.json().catch(()=>({}));if(!response.ok)throw Error(body.error||('서버 오류 '+response.status));return body;}
function currentPrefs(){const s=typeof swReminderRead724==='function'?swReminderRead724():{};return {enabled:!!s.swRemEnabled724,morning_on:!!s.swRemMorningOn724,morning_time:s.swRemMorningTime724||'05:50',lunch_on:!!s.swRemLunchOn724,lunch_time:s.swRemLunchTime724||'11:30',evening_on:!!s.swRemEveningOn724,evening_time:s.swRemEveningTime724||'17:30',followup_on:!!s.swRemFollowUpOn724,followup_minutes:s.swRemInterval724||60,followup_max:s.swRemMax724||1,quiet_time:s.swRemQuiet724||'21:00'};}
function base64Key(base64){const s=atob(base64.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(s,x=>x.charCodeAt(0));}
async function subscribe(){
 if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window))throw Error('이 브라우저에서는 웹 푸시가 지원되지 않습니다. Chrome에서 설치된 PWA로 실행하세요.');
 if(location.protocol!=='https:')throw Error('HTTPS에서만 푸시를 등록할 수 있습니다.');
 await auth();status('서비스 워커 및 서버 연결 확인 중…');const reg=await navigator.serviceWorker.ready;
 const res=await fetch(ENDPOINT+'/public-key');const body=await res.json();if(!res.ok||!body.configured||!body.publicKey)throw Error('서버 VAPID 키 등록이 아직 완료되지 않았습니다.');
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('휴대전화에서 알림 권한이 허용되지 않았습니다.');
 let sub=await reg.pushManager.getSubscription();if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64Key(body.publicKey)});
 await call('subscribe',{subscription:sub.toJSON()});await call('prefs',currentPrefs());status('✅ 이 기기 푸시 등록 및 서버 설정 저장 완료');
}
async function save(){await call('prefs',currentPrefs());status('✅ 푸시 알림 시간·재알림 설정을 서버에 저장했습니다.');}
async function unsubscribe(){const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(sub){await call('unsubscribe',{endpoint:sub.endpoint});await sub.unsubscribe();}status('이 기기의 푸시 알림을 해제했습니다.');}
function inject(){
 const section=$('swReminderSettings724');if(!section||$('swPushRegister725'))return;
 const panel=document.createElement('div');panel.style.cssText='margin:14px 0 0;padding:14px;border:1px solid #d5e2fa;border-radius:14px;background:#eff6ff;color:#183153';
 panel.innerHTML='<b>📲 갤럭시 푸시 연결</b><p style="font-size:12px;line-height:1.5">앱이 닫혀 있을 때도 받으려면 이 기기에서 최초 1회 푸시 등록이 필요합니다.</p><div style="display:flex;gap:7px;flex-wrap:wrap"><button type="button" id="swPushRegister725">알림 허용·기기 등록</button><button type="button" id="swPushSave725">서버에 시간 저장</button><button type="button" id="swPushOff725">기기 알림 해제</button></div><p id="swPushState725" role="status" style="font-size:12px;white-space:pre-wrap">서버가 배포되고 VAPID 키가 설정되어야 알림이 작동합니다.</p>';
 section.appendChild(panel);
 [['swPushRegister725',subscribe],['swPushSave725',save],['swPushOff725',unsubscribe]].forEach(([id,fn])=>{$(id).addEventListener('click',()=>fn().catch(e=>status('⚠️ '+(e?.message||e))));});
 // Existing Config save must also send settings to the push service when subscribed.
 const btn=$('configSaveBtn');if(btn)btn.addEventListener('click',async()=>{try{const reg=await navigator.serviceWorker.ready;if(await reg.pushManager.getSubscription())await save();}catch(e){status('설정은 기기에 저장됐지만 서버 동기화는 실패했습니다: '+(e?.message||e));}});
}
function route(){const url=new URL(location.href),period=url.searchParams.get('sw_push'),session=url.searchParams.get('sw_session');if(!['morning','lunch','evening'].includes(period)||!/^SW-[a-zA-Z0-9-]{8,}$/.test(session||''))return;
 const open=()=>{const btn=$('swOfficialSubmitOpen'),modal=$('swOfficialModal');if(!btn||!modal)return false;btn.click();const details=$('swOfficialManual');if(details)details.open=true;const p=$('swOfficialPeriod'),s=$('swOfficialSession');if(p)p.value=period;if(s)s.value=session;const hint=$('swOfficialStatus');if(hint)hint.textContent='🔔 알림에서 연결된 세션을 불러오는 중입니다.';const load=$('swOfficialLoad');if(load)load.click();history.replaceState(null,'',url.pathname);return true;};
 let tries=0;const t=setInterval(()=>{tries++;if(window.saywardAuth?.snapshot?.()?.authenticated&&open()||tries>90)clearInterval(t);},1000);
}
window.addEventListener('load',()=>{inject();route();});
})();
