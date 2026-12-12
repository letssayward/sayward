/* SAYWARD Chunk Fluency Lab v7.0.28 - selectable speed speaking
 * DB source: sayward_fluency_catalog (26 curated SAYWARD Sori-English chunks)
 * User history: sayward_fluency_attempts (RLS); no automatic STT grading claims.
 * Designed for Android Chrome PWA. Speech recognition is optional and may be unavailable.
 */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const modal=$('sw726Modal'); if(!modal)return;
const lesson=$('sw726Lesson'),status=$('sw726Status'),stats=$('sw726Stats');
let catalog=[], attempts=[], selection=[],current=null,step=0,shown=false,spoken='',recognition=null,
    currentUser='',opened=false,busy=false,latestSpeechStart=null,promptShownAt=0,recognizedText='';
const stepNames=['01 듣고 따라 말하기','02 한국어 → 즉시 회상','03 문장 변형하기'];
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const auth=()=>{
 const s=window.saywardAuth?.snapshot?.();const client=window.saywardAuth?.getClient?.();
 return s?.authenticated&&s?.uid&&client?{client,uid:s.uid}:null;
};
const localDate=(input=new Date())=>{
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(input);
 const m=Object.fromEntries(parts.map(p=>[p.type,p.value]));return `${m.year}-${m.month}-${m.day}`;
};
const addDays=(day,amount)=>{const d=new Date(`${day}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+amount);return d.toISOString().slice(0,10);};
const logFor=key=>attempts.filter(a=>a.chunk_key===key).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
const summary=key=>{
 const rows=logFor(key),completed=rows.filter(a=>a.stage==='transfer');
 if(!completed.length)return {kind:'new',next:localDate(),passes:0};
 const last=completed[0],date=localDate(new Date(last.created_at)),passes=completed.filter(a=>a.rating==='pass').length;
 if(last.rating==='retry')return {kind:'retry',next:date,passes};
 const interval=[0,1,3,7,14,14][Math.min(passes,5)];
 const next=addDays(date,interval);return {kind:next<=localDate()?'due':'waiting',next,passes};
};
const tagKind=(r)=>r.kind==='new'?'새 Chunk':r.kind==='retry'?'재연습':r.kind==='due'?'복습일 도착':`다음 복습 ${r.next}`;
function makeSelection(){
 const today=localDate();const due=catalog.filter(x=>['due','retry'].includes(summary(x.chunk_key).kind));
 const news=catalog.filter(x=>summary(x.chunk_key).kind==='new').slice(0,3);
 selection=[...due.slice(0,6),...news].filter((x,i,a)=>a.findIndex(y=>y.chunk_key===x.chunk_key)===i);
 if(!selection.length){const soon=catalog.slice().sort((a,b)=>summary(a.chunk_key).next.localeCompare(summary(b.chunk_key).next));selection=soon.slice(0,3);}
}
function renderStats(){
 const active=catalog.filter(x=>logFor(x.chunk_key).length>0).length;
 const done=catalog.filter(x=>summary(x.chunk_key).passes>=3).length;
 const due=catalog.filter(x=>['due','retry'].includes(summary(x.chunk_key).kind)).length;
 stats.innerHTML=`<div><small>파일럿 Chunk</small><b>${catalog.length}</b></div><div><small>학습 경험</small><b>${active}</b></div><div><small>복습 대상</small><b>${due}</b></div>`;
 status.textContent=`오늘 ${selection.length}개 연습 · 장기 기억 체크 ${done}개 · 신규 3개/일 권장 · DB 이력 저장`;
}
function setCurrent(item){if(!item)return;try{recognition?.abort?.()}catch(_){ }recognition=null;current=item;step=0;shown=false;spoken='';recognizedText='';latestSpeechStart=null;render();}
function buttons(...arr){return `<div class="sw726Actions">${arr.join('')}</div>`;}
function btn(id,text,cls=''){return `<button id="${id}" type="button" class="${cls}">${text}</button>`;}
function render(){
 if(!catalog.length){lesson.innerHTML='<div class="sw726Card">학습 Chunk가 등록되어 있지 않습니다.</div>';return;}
 if(!current){current=selection[0]||catalog[0];step=0;}
 const c=current,final=step===2,isRecall=step>0;
 const answer=final?c.transfer_en:c.example_en;
 const prompt=final?c.transfer_ko:c.example_ko;
 const rt=summary(c.chunk_key);
 const list=selection.map((x,i)=>`<button type="button" data-chunk="${escapeHTML(x.chunk_key)}"><span>${escapeHTML(x.pattern)}</span><small>${escapeHTML(tagKind(summary(x.chunk_key)))}</small></button>`).join('');
 lesson.innerHTML=`<section class="sw726Card">
 <div class="sw726StepRow"><span>${stepNames[step]}</span><small>${escapeHTML(tagKind(rt))} · ${Math.max(1,selection.findIndex(x=>x.chunk_key===c.chunk_key)+1)} / ${selection.length}</small></div>
 <div class="sw726ProgressTrack"><div style="width:${Math.round((step+1)*100/3)}%"></div></div>
 <h3 class="sw726Pattern">${escapeHTML(c.pattern)} <small style="font-size:14px;color:#62758b;font-weight:650">${escapeHTML(c.meaning_ko||'')}</small></h3>
 <span class="sw726Tag">소리영어 · 원문 DB + 새 상황 응용</span>
 ${isRecall?`<p class="sw726Ko">${escapeHTML(prompt)}</p>`:`<div class="sw726English">${escapeHTML(c.example_en)}</div><p class="sw726Ko">${escapeHTML(c.example_ko)}</p>`}
 ${!isRecall||shown?`<div class="sw726English" aria-label="정답 예문">${escapeHTML(answer)}</div>`:'<div class="sw726Hidden">영어 정답은 숨겨져 있습니다. 먼저 입으로 말해 보세요.</div>'}
 <div class="sw726Actions">${btn('sw726Audio','🔊 원어민 발음 듣기')}
 ${isRecall?btn('sw726Show',shown?'정답 다시 숨기기':'정답 확인'):''}
 ${isRecall?btn('sw726Mic','🎙️ 음성 인식 (선택)','sw726Microphone'):''}</div>
 ${isRecall?`<div id="sw726Speech" class="sw726SpeechBox">${escapeHTML(recognizedText||'음성 인식을 사용할 경우 발화 텍스트가 여기에 표시됩니다. 인식 결과는 직접 확인해 주세요.')}</div>`:''}
 <p class="sw726Note">${step===0?'원래 문장을 듣고 자연스러운 강세와 리듬으로 따라 말하세요.':step===1?'영어를 보지 않고 즉시 회상합니다. 말한 뒤 정확했는지 스스로 평가하세요.':'같은 패턴을 새로운 상황에 적용해 보세요. 원문을 그대로 반복하는 것과 다릅니다.'}</p>
 ${step===0?buttons(btn('sw726Pass','따라 말했어요 → 회상 연습','sw726Primary')):buttons(btn('sw726Pass','✓ 막힘없이 말했어요','sw726Success'),btn('sw726Retry','↺ 막혔어요 · 복습 등록','sw726Retry'))}
 <div class="sw726Foot">${step>0? '반응 시간은 음성 인식이 실제로 발화를 감지한 경우에만 저장합니다.':''} 자동 발음 점수가 아니라 사용자 자기평가를 기록합니다.</div>
 </section><section class="sw726Card" style="margin-top:11px"><div class="sw726StepRow"><b>오늘의 학습 목록</b><small>누르면 해당 Chunk로 이동</small></div><div class="sw726List">${list}</div></section>`;
 $('sw726Audio')?.addEventListener('click',async()=>{
   try {const text=answer;if(typeof window.speakOne==='function')await window.speakOne(text,.93,'en-US');
     else if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.93;speechSynthesis.cancel();speechSynthesis.speak(u);}
     else status.textContent='이 기기는 음성 재생을 지원하지 않습니다.';
   }catch(e){status.textContent='음성 재생 오류: '+String(e?.message||e)}
 });
 $('sw726Show')?.addEventListener('click',()=>{shown=!shown;render()});
 $('sw726Mic')?.addEventListener('click',listenMic);
 $('sw726Pass')?.addEventListener('click',()=>record('pass'));
 $('sw726Retry')?.addEventListener('click',()=>record('retry'));
 lesson.querySelectorAll('[data-chunk]').forEach(b=>b.addEventListener('click',()=>setCurrent(catalog.find(x=>x.chunk_key===b.dataset.chunk))));
 promptShownAt=performance.now();
}
async function listenMic(){
 const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SpeechRecognition){status.textContent='현재 브라우저에서 음성 인식을 지원하지 않습니다. 직접 말한 뒤 자기평가를 선택해 주세요.';return;}
 try{recognition?.abort?.();const rec=new SpeechRecognition();recognition=rec;rec.lang='en-US';rec.interimResults=false;rec.maxAlternatives=1;
   rec.onspeechstart=()=>{if(latestSpeechStart==null)latestSpeechStart=Math.round(performance.now()-promptShownAt)};
   rec.onresult=e=>{recognizedText=e.results?.[0]?.[0]?.transcript||'';const box=$('sw726Speech');if(box)box.textContent='인식 결과: '+recognizedText+' (STT는 오인식될 수 있습니다)'};
   rec.onerror=e=>{status.textContent='음성 인식: '+e.error+' · 직접 자기평가로 계속할 수 있습니다.'};
   rec.onend=()=>{$('sw726Mic')&&($('sw726Mic').textContent='🎙️ 다시 말하기')};
   rec.start();$('sw726Mic').textContent='🎙️ 듣는 중…';
 }catch(e){status.textContent='마이크 사용 오류: '+String(e?.message||e)}
}
async function record(rating){
 if(busy||!current)return;const a=auth();if(!a){status.textContent='학습 이력 저장을 위해 SAYWARD 로그인 후 다시 시도해 주세요.';return;}
 busy=true;let stage=['listen','recall','transfer'][step];const duration=step>0&&latestSpeechStart!=null?latestSpeechStart:null;
 const input={user_id:a.uid,chunk_key:current.chunk_key,source_item_id:current.source_item_id,stage,rating,response_ms:duration,spoken_text:recognizedText||null};
 const {data,error}=await a.client.from('sayward_fluency_attempts').insert(input).select('attempt_id,created_at').single();
 busy=false;
 if(error){status.textContent='이력 저장 실패: '+error.message+' · 저장되지 않아 다음 단계로 이동하지 않았습니다.';return;}
 attempts.unshift({...input,attempt_id:data.attempt_id,created_at:data.created_at});
 if(rating==='retry'){step=1;shown=false;recognizedText='';latestSpeechStart=null;render();status.textContent='막힌 Chunk를 복습 대상으로 기록했습니다. 정답을 듣고 다시 연습하세요.';return;}
 if(step<2){step++;shown=false;recognizedText='';latestSpeechStart=null;render();status.textContent='성공 기록을 저장했습니다. 다음 단계로 진행하세요.';return;}
 makeSelection();renderStats();
 const ix=selection.findIndex(x=>x.chunk_key===current.chunk_key);
 const next=selection[ix+1]||selection[0]||catalog.find(x=>x.chunk_key!==current.chunk_key);
 if(next&&next.chunk_key!==current.chunk_key)setCurrent(next);else{step=0;shown=false;render()}
 status.textContent='Chunk 3단계 완료 · DB 기록 저장 · 다음 복습일 '+summary(input.chunk_key).next;
}
async function load(){
 const a=auth();if(!a){status.textContent='먼저 SAYWARD에 로그인해 주세요. 이 학습은 로그인한 계정의 공식 DB 자료만 사용합니다.';lesson.innerHTML='<div class="sw726Card">메뉴에서 로그인 후 다시 열면 자동으로 학습을 시작합니다.</div>';return;}
 if(currentUser&&currentUser!==a.uid){catalog=[];attempts=[];current=null;}currentUser=a.uid;
 status.textContent='공식 DB에서 Chunk와 학습 기록을 불러오는 중입니다…';
 const [c,h]=await Promise.all([
 a.client.from('sayward_fluency_catalog').select('chunk_key,source_item_id,source_pattern_id,pattern,meaning_ko,example_en,example_ko,transfer_en,transfer_ko,priority').eq('owner_user_id',a.uid).eq('enabled',true).order('priority',{ascending:true}).order('chunk_key',{ascending:true}),
 a.client.from('sayward_fluency_attempts').select('attempt_id,chunk_key,stage,rating,response_ms,created_at').eq('user_id',a.uid).order('created_at',{ascending:false}).limit(1200)
 ]);
 if(c.error||h.error){status.textContent='학습 DB 연결 실패: '+(c.error||h.error).message;lesson.innerHTML='<div class="sw726Card">네트워크 또는 DB 권한을 확인해 주세요.</div>';return;}
 catalog=c.data||[];attempts=h.data||[];makeSelection();renderStats();setCurrent(selection[0]||catalog[0]);
}

/* Speed speaking is a separate exercise mode. It never writes guessed scores. */
const speedUI={overlay:$('sw727Overlay'),pos:$('sw727Position'),phase:$('sw727Phase'),bar:$('sw727BarFill'),ko:$('sw727Korean'),count:$('sw727Count'),answer:$('sw727English'),chunk:$('sw727Chunk'),notice:$('sw727Notice')};
const speed={active:false,paused:false,phase:'idle',items:[],index:0,time:4,remaining:4,deadline:0,remainingMs:0,interval:null,timeout:null,token:0,voiceTimer:null,mode:'today',picked:new Set(),round:1,repeatTotal:3,nextDayHandler:null,nextDayBusy:false,dayKey:'',sourceType:'mixed',sourceLabel:'',sessionId:null,roundWrites:new Set()};
// Shared Speed completion log and focused sentence bridge (v7.0.35).
const speedFocus={sentences:new Map(),patterns:new Set(),loaded:false,request:0};
const speedIdentity=()=>{const a=auth();return a?{client:a.client,uid:a.uid}:null};
const focusKey=it=>{
 const normalized=(String(it?.en||'').trim().toLowerCase().replace(/\s+/g,' ')+'\u241f'+String(it?.ko||'').trim().replace(/\s+/g,' '));
 let h=2166136261;for(let i=0;i<normalized.length;i++){h^=normalized.charCodeAt(i);h=Math.imul(h,16777619)}
 return 'v1:'+((h>>>0).toString(16).padStart(8,'0'))+':'+normalized.length;
};
const speedNewSession=()=>{
 try{return crypto.randomUUID()}catch(_){return '00000000-0000-4000-8000-'+Array.from({length:12},()=>Math.floor(Math.random()*16).toString(16)).join('')}
};
const speedStatus=t=>{const x=$('sw735SaveStatus');if(x)x.textContent=t};
async function speedRoundStats(dayKey){
 const a=speedIdentity();if(!a||!dayKey)return null;
 const {count,error}=await a.client.from('sayward_speed_day_rounds').select('session_id',{count:'exact',head:true}).eq('user_id',a.uid).eq('day_key',dayKey);
 if(error)throw error;return count||0;
}
async function speedRoundSummary(dayKey){
 const a=speedIdentity();if(!a||!dayKey)return {total:0,today:0};
 const date=localDate();const since=new Date(`${date}T00:00:00+09:00`).toISOString();
 const [all,today]=await Promise.all([
  a.client.from('sayward_speed_day_rounds').select('session_id',{count:'exact',head:true}).eq('user_id',a.uid).eq('day_key',dayKey),
  a.client.from('sayward_speed_day_rounds').select('session_id',{count:'exact',head:true}).eq('user_id',a.uid).eq('day_key',dayKey).gte('completed_at',since)
 ]);
 if(all.error||today.error)throw all.error||today.error;
 return {total:all.count||0,today:today.count||0};
}
async function speedStatsRefresh(dayKey){
 const anchor=$('sw735RoundStats');if(!anchor||!dayKey)return;
 anchor.textContent='반복 기록 확인 중…';
 try{const n=await speedRoundSummary(dayKey);if(speed.dayKey===dayKey)anchor.textContent=`오늘 ${n.today}회 · 누적 완주 ${n.total}회 · 이번 세션 목표 ${speed.repeatTotal}회`}
 catch(e){if(speed.dayKey===dayKey)anchor.textContent='반복 기록 조회 오류 · '+String(e.message||e).slice(0,90)}
}
async function speedLogRound(roundNo){
 const a=speedIdentity(),dayKey=speed.dayKey,sessionId=speed.sessionId;
 if(!a||!sessionId||!dayKey){speedStatus('로그인이 필요하여 반복 횟수를 저장하지 못했습니다.');return}
 const itemKey=`${sessionId}:${roundNo}`;
 if(speed.roundWrites.has(itemKey))return;
 speed.roundWrites.add(itemKey);
 const payload={user_id:a.uid,session_id:sessionId,round_no:roundNo,day_key:dayKey,source_label:speed.sourceLabel||'Speed 발화',source_type:speed.sourceType,question_count:speed.items.length,planned_rounds:speed.repeatTotal};
 try{
  const {error}=await a.client.from('sayward_speed_day_rounds').upsert(payload,{onConflict:'user_id,session_id,round_no'});
  if(error)throw error;
  speedStatus(`반복 ${roundNo}회차 DB 저장 완료 · 시간 경과에 따른 완주 기록(실제 발화 채점 아님)`);
  window.dispatchEvent(new CustomEvent('sayward-speed-round-saved',{detail:{dayKey}}));
  if(speed.dayKey===dayKey)void speedStatsRefresh(dayKey);
 }catch(e){speed.roundWrites.delete(itemKey);speedStatus(`반복 ${roundNo}회 기록 실패: ${String(e.message||e).slice(0,90)} · 다시 실행해 재시도할 수 있습니다.`)}
}
async function speedLoadFocus(){
 const a=speedIdentity();if(!a)return;
 const serial=++speedFocus.request;
 const [rows,patterns]=await Promise.all([
  a.client.from('sayward_speed_focus_sentences').select('sentence_key,source_type,day_key,chunk_key,pattern_id,pattern_text,prompt_ko,reference_en,active').eq('user_id',a.uid).eq('active',true).limit(1500),
  a.client.from('sayward_focus_patterns').select('pattern_id,active').eq('user_id',a.uid).eq('active',true).limit(1500)
 ]);
 if(serial!==speedFocus.request)return;
 if(rows.error||patterns.error){speedStatus('기존 집중학습 조회 실패: '+(rows.error||patterns.error).message);return}
 speedFocus.sentences=new Map((rows.data||[]).map(x=>[x.sentence_key,x]));
 speedFocus.patterns=new Set((patterns.data||[]).map(x=>x.pattern_id));speedFocus.loaded=true;
 speedFocusButtonsRefresh();
 const count=$('sw735FocusHubStatus');if(count)count.textContent=`기존 집중 패턴 ${speedFocus.patterns.size}개 · 문장 집중 ${speedFocus.sentences.size}개 · 선택하여 Speed 연습`;
}
function speedFocusButtonsRefresh(){
 const it=speed.items[speed.index],b=$('sw735FocusSentence'),p=$('sw735FocusPattern'),note=$('sw735FocusStatus');
 if(!it||!b||!p)return;
 const focused=speedFocus.sentences.has(focusKey(it));
 const patternFocused=!!it.pattern_id&&speedFocus.patterns.has(it.pattern_id);
 b.textContent=focused?'🎯 이 문장 집중 해제':'🎯 이 문장 집중 등록';b.setAttribute('aria-pressed',String(focused));
 p.hidden=!it.pattern_id;p.disabled=!it.pattern_id;p.textContent=patternFocused?'🎯 패턴 집중 해제':'🎯 이 패턴 집중 등록';p.setAttribute('aria-pressed',String(patternFocused));
 if(note)note.textContent=patternFocused?'기존 집중학습 패턴입니다.':'';
}
async function speedToggleSentence(){
 const a=speedIdentity(),it=speed.items[speed.index],b=$('sw735FocusSentence');if(!a||!it||!b){speedStatus('먼저 로그인해 주세요.');return}
 const key=focusKey(it),exists=speedFocus.sentences.has(key);b.disabled=true;
 try{
  const data={user_id:a.uid,sentence_key:key,source_type:speed.sourceType||'speed',day_key:speed.dayKey||null,chunk_key:it.chunk_key||null,pattern_id:it.pattern_id||null,pattern_text:it.pattern||null,prompt_ko:it.ko,reference_en:it.en,active:!exists,updated_at:new Date().toISOString()};
  const {error}=await a.client.from('sayward_speed_focus_sentences').upsert(data,{onConflict:'user_id,sentence_key'});
  if(error)throw error;
  if(exists)speedFocus.sentences.delete(key);else speedFocus.sentences.set(key,data);
  speedStatus(exists?'집중 문장 등록을 해제했습니다.':'이 문장을 집중학습에 등록했습니다.');speedFocusButtonsRefresh();void speedLoadFocus();
 }catch(e){speedStatus('집중 문장 저장 실패: '+String(e.message||e).slice(0,110))}
 finally{b.disabled=false}
}
async function speedTogglePattern(){
 const it=speed.items[speed.index],pid=it?.pattern_id,b=$('sw735FocusPattern');if(!pid||!b)return;
 const focused=speedFocus.patterns.has(pid);b.disabled=true;
 try{
  await window.saywardAuth.setFocusPattern(pid,!focused);
  if(focused)speedFocus.patterns.delete(pid);else speedFocus.patterns.add(pid);
  speedStatus(focused?'기존 집중학습 패턴을 해제했습니다.':'기존 SAYWARD 집중학습 패턴으로 등록했습니다.');speedFocusButtonsRefresh();void speedLoadFocus();
 }catch(e){speedStatus('패턴 집중 등록 실패: '+String(e.message||e).slice(0,110))}
 finally{b.disabled=false}
}
async function speedStartFocusQueue(){
 const a=speedIdentity();if(!a){speedStatus('로그인해 주세요.');return false}
 await speedLoadFocus();
 const pids=[...speedFocus.patterns];const tasks=[];
 if(pids.length){
  for(let i=0;i<pids.length;i+=100){
   const {data,error}=await a.client.from('sayward_patterns').select('pattern_id,canonical_pattern,pattern_ko,example_en,example_ko').in('pattern_id',pids.slice(i,i+100)).limit(120);
   if(error){speedStatus('집중 패턴 문장 조회 실패: '+error.message);return false}
   for(const row of data||[])if(row.example_en&&row.example_ko)tasks.push({ko:row.example_ko,en:row.example_en,pattern:row.canonical_pattern,meaning:row.pattern_ko,pattern_id:row.pattern_id});
  }
 }
 for(const s of speedFocus.sentences.values())tasks.push({ko:s.prompt_ko,en:s.reference_en,pattern:s.pattern_text||'',pattern_id:s.pattern_id||'',chunk_key:s.chunk_key||''});
 const seen=new Set(),distinct=tasks.filter(it=>{const k=focusKey(it);if(seen.has(k))return false;seen.add(k);return true});
 if(!distinct.length){speedStatus('집중학습에 등록된 발화 문장이 없습니다.');return false}
 const ok=window.saywardSpeedEngine?.startQueue(distinct,'집중학습 문장',{dayKey:'focus:all',sourceType:'focus'});
 if(ok)speedStatus(`집중학습 ${distinct.length}문장 준비 · 기존 패턴과 Speed에서 등록한 문장을 함께 불러왔습니다.`);
 return !!ok;
}
$('sw735FocusSentence')?.addEventListener('click',()=>{void speedToggleSentence()});
$('sw735FocusPattern')?.addEventListener('click',()=>{void speedTogglePattern()});
window.saywardSpeedProgress={loadFocus:speedLoadFocus,startFocusQueue:speedStartFocusQueue,roundStats:speedRoundStats,roundSummary:speedRoundSummary};
// v7.0.34: Keep the display awake during actual Speed Speaking playback.
// The Screen Wake Lock API requires HTTPS and browser/OS support. If unavailable,
// don't imply success: the user will get a visible fallback notice.
let speedWakeSentinel=null;
let speedWakePending=false;
let speedWakeEpoch=0;
function speedWakeNotice(message){
 const n=$('sw734WakeStatus');
 if(n){n.textContent=message;n.hidden=false;}
}
function speedWakeRelease(){
 ++speedWakeEpoch;
 const lock=speedWakeSentinel;
 speedWakeSentinel=null;
 if(lock){try{lock.release().catch(()=>{})}catch(_){}}
 const n=$('sw734WakeStatus');
 if(n)n.hidden=true;
}
async function speedWakeAcquire(){
 if(!speed.active||speed.paused||document.hidden||speed.phase==='finished')return;
 if(speedWakeSentinel||speedWakePending)return;
 if(!window.isSecureContext||!('wakeLock' in navigator)||!navigator.wakeLock?.request){
  speedWakeNotice('화면 켜짐 유지 미지원 · 휴대전화 화면 꺼짐 시간을 늘려주세요.');
  return;
 }
 const epoch=speedWakeEpoch;
 speedWakePending=true;
 try{
  const lock=await navigator.wakeLock.request('screen');
  if(epoch!==speedWakeEpoch||!speed.active||speed.paused||document.hidden||speed.phase==='finished'){
   try{await lock.release()}catch(_){}
   return;
  }
  speedWakeSentinel=lock;
  speedWakeNotice('화면 켜짐 유지 중');
  lock.addEventListener('release',()=>{
   if(speedWakeSentinel!==lock)return;
   speedWakeSentinel=null;
   if(speed.active&&!speed.paused&&!document.hidden){
    speedWakeNotice('화면 켜짐 유지 해제됨 · 화면을 터치해 다시 시도하세요.');
   }
  });
 }catch(e){
  if(epoch===speedWakeEpoch)speedWakeNotice('화면 켜짐 유지 불가 · 기기 절전 설정을 확인하세요.');
 }finally{speedWakePending=false}
}
const speedClear=()=>{if(speed.interval!==null)clearInterval(speed.interval);if(speed.timeout!==null)clearTimeout(speed.timeout);if(speed.voiceTimer!==null)clearTimeout(speed.voiceTimer);speed.interval=null;speed.timeout=null;speed.voiceTimer=null;};
function speedStopVoice(){try{window.speechSynthesis?.cancel()}catch(_){} }
const speedStore=()=>{try{localStorage.setItem('sw727-duration',$('sw727Duration').value);localStorage.setItem('sw727-reveal',$('sw727RevealDuration').value);localStorage.setItem('sw727-voice',$('sw727Voice').checked?'1':'0');localStorage.setItem('sw730-repeat',$('sw730Repeat').value)}catch(_){}};
function speedRefreshUI(){
 const it=speed.items[speed.index];if(!it)return;
 speedUI.pos.textContent=`반복 ${speed.round} / ${speed.repeatTotal} · 문제 ${speed.index+1} / ${speed.items.length}`;
 speedUI.bar.style.width=`${((speed.round-1)*speed.items.length+speed.index)/(speed.items.length*speed.repeatTotal)*100}%`;
 speedUI.ko.textContent=it.ko;
 speedUI.chunk.innerHTML=`<strong>${escapeHTML(it.pattern)}</strong>${it.meaning?`<span>·</span><em>${escapeHTML(it.meaning)}</em>`:''}`;
 speedUI.answer.textContent=it.en;
 speedFocusButtonsRefresh();
 speedUI.answer.hidden=speed.phase!=='answer';
 speedUI.count.hidden=speed.phase==='answer';
 const state={idle:'시작 준비',prompt:'지금 말하세요',answer:'정답 확인',paused:'일시정지',finished:'훈련 완료'};
 speedUI.phase.textContent=state[speed.phase]||'준비';
 $('sw727Start').textContent=speed.phase==='finished'?'↻ 처음부터':'▶ 처음부터';
 $('sw727Pause').disabled=!(speed.phase==='prompt'||speed.phase==='answer'||speed.paused);
 $('sw727Pause').textContent=speed.paused?'▶ 계속':'⏸ 일시정지';
 const n=$('sw730NextDay');
 if(n){
   // The standalone Speed entry has no DAY callback. Never hide navigation on completion.
   n.hidden=speed.phase!=='finished';
   n.textContent='다음 DAY →';
   n.disabled=!!speed.nextDayBusy;
 }
 const skip=$('sw727Skip');if(skip)skip.hidden=speed.phase==='finished';
}
const speedPool=()=>{
 if(speed.mode==='all')return catalog;
 if(speed.mode==='custom')return catalog.filter(c=>speed.picked.has(c.chunk_key));
 return selection.length?selection:catalog.slice(0,3);
};
function speedBuild(){
 // Original and a different situation for every chosen pattern.
 const tasks=[];
 speedPool().forEach(c=>{
   if(c.example_ko&&c.example_en)tasks.push({ko:c.example_ko,en:c.example_en,pattern:c.pattern,meaning:c.meaning_ko||'',chunk_key:c.chunk_key,pattern_id:c.source_pattern_id||''});
   if(c.transfer_ko&&c.transfer_en&&c.transfer_en.trim()!==c.example_en.trim())tasks.push({ko:c.transfer_ko,en:c.transfer_en,pattern:c.pattern,meaning:c.meaning_ko||'',chunk_key:c.chunk_key,pattern_id:c.source_pattern_id||''});
 });
 return tasks;
}
function speedPickerUpdate(){
 const search=$('sw728Search').value.trim().toLowerCase();
 const radios=document.querySelectorAll('input[name="sw728Mode"]');radios.forEach(x=>x.checked=x.value===speed.mode);
 const filtered=catalog.filter(c=>(c.pattern+' '+(c.meaning_ko||'')).toLowerCase().includes(search));
 const selected=speed.mode==='today'?new Set(selection.map(x=>x.chunk_key)):speed.mode==='all'?new Set(catalog.map(x=>x.chunk_key)):speed.picked;
 $('sw728PickList').innerHTML=filtered.map(c=>`<label class="sw728PickItem"><input type="checkbox" data-pick="${escapeHTML(c.chunk_key)}" ${selected.has(c.chunk_key)?'checked':''} ${speed.mode!=='custom'?'disabled':''}><div><b>${escapeHTML(c.pattern)}</b><small>${escapeHTML(c.meaning_ko||'뜻 미등록')}</small></div></label>`).join('')||'<p>검색 결과가 없습니다.</p>';
 $('sw728PickedSummary').textContent=`선택 ${selected.size}개 · 문장 원문·응용 ${selected.size}개 이상`;
 $('sw728PickCount').textContent=speed.mode==='today'?'오늘 학습':speed.mode==='all'?'전체':`${speed.picked.size}개 선택`;
 $('sw728PickList').querySelectorAll('[data-pick]').forEach(x=>x.addEventListener('change',()=>{
   if(x.checked)speed.picked.add(x.dataset.pick);else speed.picked.delete(x.dataset.pick);
   speedPickerUpdate();
 }));
}
function speedPickerOpen(){
 if(speed.active&&!speed.paused)speedPause();
 $('sw728Picker').hidden=false;$('sw728PickOpen').setAttribute('aria-expanded','true');speedPickerUpdate();
}
function speedPickerClose(){$('sw728Picker').hidden=true;$('sw728PickOpen').setAttribute('aria-expanded','false')}
function speedApply(){
 if(speed.mode==='custom'&&!speed.picked.size){$('sw728PickedSummary').textContent='패턴을 한 개 이상 선택해 주세요.';return;}
 const tasks=speedBuild();if(!tasks.length){$('sw728PickedSummary').textContent='연습할 문장이 없습니다.';return;}
 speedStop();speed.items=tasks;speed.index=0;speed.round=1;speed.repeatTotal=Number($('sw730Repeat').value)||3;speed.nextDayHandler=null;speed.dayKey=`mixed:${speed.mode}`;speed.sourceType='mixed';speed.sourceLabel=`스피드 발화 ${speed.mode}`;speed.phase='idle';void speedStatsRefresh(speed.dayKey);speedUI.count.textContent=$('sw727Duration').value;speedRefreshUI();speedPickerClose();
 try{localStorage.setItem('sw728-mode',speed.mode);localStorage.setItem('sw728-picks',JSON.stringify([...speed.picked]))}catch(_){}
}
function speedOpen(){
 $('sw728PickOpen').hidden=false;const heading=document.querySelector('.sw727Head b');if(heading)heading.textContent='⚡ 스피드 발화';
 if(!catalog.length){status.textContent='학습 DB 로딩 후 스피드 발화를 시작할 수 있습니다.';return;}
 speedStop();try{speed.mode=localStorage.getItem('sw728-mode')||'today';speed.picked=new Set(JSON.parse(localStorage.getItem('sw728-picks')||'[]'))}catch(_){speed.mode='today';speed.picked=new Set()}speed.items=speedBuild();if(!speed.items.length){status.textContent='연습할 한국어/영어 문장이 없습니다.';return;}
 try{$('sw727Duration').value=localStorage.getItem('sw727-duration')||'4';$('sw727RevealDuration').value=localStorage.getItem('sw727-reveal')||'3';$('sw727Voice').checked=localStorage.getItem('sw727-voice')==='1'}catch(_){}
 try{$('sw730Repeat').value=localStorage.getItem('sw730-repeat')||'3'}catch(_){}
 speed.index=0;speed.round=1;speed.repeatTotal=Number($('sw730Repeat').value)||3;speed.nextDayHandler=null;speed.dayKey=`mixed:${speed.mode}`;speed.sourceType='mixed';speed.sourceLabel=`스피드 발화 ${speed.mode}`;speed.phase='idle';speedUI.overlay.hidden=false;void speedStatsRefresh(speed.dayKey);void speedLoadFocus();speedRefreshUI();speedPickerUpdate();speedUI.count.textContent=$('sw727Duration').value;document.body.style.overflow='hidden';
}
function speedStop(){speedWakeRelease();speed.token++;speedClear();speedStopVoice();speed.active=false;speed.paused=false;speed.phase='idle';}
function speedClose(){speedStop();speed.nextDayHandler=null;speedPickerClose();speedUI.overlay.hidden=true;document.body.style.overflow=opened?'hidden':'';}
function speedStart(){
 speedStop();speed.index=0;speed.round=1;speed.sessionId=speedNewSession();speed.roundWrites=new Set();speed.repeatTotal=Number($('sw730Repeat').value)||3;speed.active=true;speedStore();speedPrompt();void speedWakeAcquire();
}
function speedPrompt(){
 if(!speed.active)return;
 speed.token++;speedClear();speedStopVoice();speed.phase='prompt';speed.paused=false;
 speed.remainingMs=Number($('sw727Duration').value)*1000;
 speedRefreshUI();speedTickStart();
}
function speedTickStart(){
 if(!speed.active||speed.paused||speed.phase!=='prompt')return;
 const tok=speed.token;speed.deadline=performance.now()+speed.remainingMs;
 const tick=()=>{if(tok!==speed.token||speed.paused||!speed.active)return;
   speed.remainingMs=Math.max(0,speed.deadline-performance.now());speedUI.count.textContent=String(Math.ceil(speed.remainingMs/1000));
   if(speed.remainingMs<=0){speedClear();speedReveal();}
 };
 tick();speed.interval=setInterval(tick,70);
}
function speedReveal(){
 if(!speed.active)return;
 speed.token++;speedClear();speed.phase='answer';speed.paused=false;speed.remainingMs=Number($('sw727RevealDuration').value)*1000;
 speedRefreshUI();speedAnswerSchedule();
}
function speedAnswerSchedule(){
 if(!speed.active||speed.paused||speed.phase!=='answer')return;
 const tok=speed.token;const next=()=>{if(tok===speed.token&&speed.active&&!speed.paused)speedNext()};
 // Optional voice is off by default: some mobile browsers forbid speech without user gesture.
 if($('sw727Voice').checked&&'speechSynthesis' in window){
  try{
   const u=new SpeechSynthesisUtterance(speed.items[speed.index].en);u.lang='en-US';u.rate=.93;
   u.onend=()=>{if(tok===speed.token){speed.voiceTimer=setTimeout(next,850)}};
   u.onerror=()=>{if(tok===speed.token)speed.timeout=setTimeout(next,Math.max(1800,speed.remainingMs))};
   speechSynthesis.cancel();speechSynthesis.speak(u);
   // If browser speech never finishes, don't freeze the entire practice.
   speed.timeout=setTimeout(next,Math.max(9500,speed.remainingMs+2500));
   return;
  }catch(_){speedStopVoice()}
 }
 speed.deadline=performance.now()+speed.remainingMs;
 speed.timeout=setTimeout(next,speed.remainingMs);
}
function speedNext(){
 if(!speed.items.length)return;
 speed.token++;speedClear();speedStopVoice();
 if(speed.index+1>=speed.items.length){
   void speedLogRound(speed.round);
   if(speed.round<speed.repeatTotal){
     speed.round++;speed.index=0;speed.active=true;speed.phase='prompt';speed.paused=false;
     speed.remainingMs=Number($('sw727Duration').value)*1000;speedRefreshUI();speedTickStart();return;
   }
   speed.active=false;speed.paused=false;speed.phase='finished';speedWakeRelease();speedRefreshUI();
   speedUI.pos.textContent=`반복 ${speed.repeatTotal} / ${speed.repeatTotal} · 전체 ${speed.items.length*speed.repeatTotal}문장 완료`;
   speedUI.ko.textContent='연속 발화 훈련 완료!';speedUI.count.hidden=false;speedUI.count.textContent='✓';speedUI.answer.hidden=true;
   speedUI.chunk.textContent=`${speed.items.length}문장 × ${speed.repeatTotal}회 반복 완료 · 다음 DAY로 이동하거나 다시 시작할 수 있습니다.`;
   speedUI.bar.style.width='100%';$('sw727Pause').disabled=true;return;
 }
 speed.index++;speed.phase='prompt';speed.paused=false;speed.remainingMs=Number($('sw727Duration').value)*1000;speedRefreshUI();
 if(speed.active)speedTickStart();
}
function speedPause(){
 if(!speed.active)return;
 if(!speed.paused){
   if(speed.phase==='prompt')speed.remainingMs=Math.max(0,speed.deadline-performance.now());
   if(speed.phase==='answer'&&!$('sw727Voice').checked)speed.remainingMs=Math.max(0,speed.deadline-performance.now());
   speed.token++;speedClear();speedStopVoice();speed.paused=true;speedWakeRelease();speedUI.phase.textContent='일시정지';$('sw727Pause').textContent='▶ 계속';
 }else{
   speed.paused=false;speed.token++;speedRefreshUI();
   void speedWakeAcquire();
   if(speed.phase==='prompt')speedTickStart();else if(speed.phase==='answer')speedAnswerSchedule();
 }
}
$('sw728PickOpen')?.addEventListener('click',()=>{$('sw728Picker').hidden?speedPickerOpen():speedPickerClose()});
$('sw728PickClose')?.addEventListener('click',speedPickerClose);
$('sw728Search')?.addEventListener('input',speedPickerUpdate);
document.querySelectorAll('input[name="sw728Mode"]').forEach(el=>el.addEventListener('change',()=>{speed.mode=el.value;speedPickerUpdate()}));
$('sw728All')?.addEventListener('click',()=>{speed.mode='custom';speed.picked=new Set(catalog.map(x=>x.chunk_key));speedPickerUpdate()});
$('sw728None')?.addEventListener('click',()=>{speed.mode='custom';speed.picked.clear();speedPickerUpdate()});
$('sw728Apply')?.addEventListener('click',speedApply);
$('sw727SpeedOpen')?.addEventListener('click',speedOpen);
$('sw727Exit')?.addEventListener('click',speedClose);
$('sw727Start')?.addEventListener('click',speedStart);
$('sw727Pause')?.addEventListener('click',speedPause);
$('sw727Reveal')?.addEventListener('click',()=>{if(!speed.active){speed.active=true;speed.phase='prompt';void speedWakeAcquire()}speedReveal()});
$('sw727Skip')?.addEventListener('click',()=>{if(speed.phase==='finished')return;if(!speed.active){speed.active=true;speed.index=0;speedPrompt();void speedWakeAcquire();return;}speedNext()});
['sw727Duration','sw727RevealDuration','sw727Voice','sw730Repeat'].forEach(id=>$(id)?.addEventListener('change',()=>{
  speedStore();
  if(id==='sw730Repeat'){
    speed.repeatTotal=Number($('sw730Repeat').value)||3;
    if(speed.round>speed.repeatTotal)speed.round=speed.repeatTotal;
    if(speed.phase==='idle'||speed.phase==='finished')speedRefreshUI();
  }
}));
$('sw730NextDay')?.addEventListener('click',async()=>{
 if(speed.nextDayBusy)return;
 const fn=speed.nextDayHandler;
 speedStop();speed.nextDayBusy=true;$('sw730NextDay').disabled=true;
 try{
   if(typeof fn==='function'){
     const moved=await fn();
     if(!moved){
       speed.phase='finished';speedRefreshUI();
       speedUI.phase.textContent='DAY 이동 실패';
       speedUI.notice.textContent='다음 DAY를 불러오지 못했습니다. 연결 상태를 확인하고 다시 눌러 주세요.';
     }
   }else{
     // Standalone Today/All/Custom practice: resolve the next published DAY
     // from the first matched Chunk and open it directly in the same engine.
     const moved=await window.saywardFluencyCards?.nextFromStandaloneSpeed?.(speed.items);
     if(!moved){
       speed.phase='finished';speedRefreshUI();
       speedUI.phase.textContent='DAY 이동 실패';
       speedUI.notice.textContent='다음 DAY를 불러오지 못했습니다. 연결 상태를 확인하고 다시 눌러 주세요.';
     }
   }
 }catch(e){speed.phase='finished';speedRefreshUI();speedUI.phase.textContent='DAY 이동 오류';speedUI.notice.textContent=String(e?.message||e)+' · 네트워크와 로그인을 확인해 주세요.';}
 finally{speed.nextDayBusy=false;$('sw730NextDay').disabled=false;}
});
// A backgrounded Android PWA must never silently skip through exercises.
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){if(speed.active&&!speed.paused)speedPause();speedWakeRelease();}
 // Backgrounding pauses the drill; resuming explicitly with ▶ re-acquires the lock.
});
window.addEventListener('pagehide',speedWakeRelease);
// Some devices revoke wake locks on low power, calls below retry after a real user interaction.
speedUI.overlay?.addEventListener('pointerdown',()=>{
 if(speed.active&&!speed.paused&&!speedWakeSentinel)void speedWakeAcquire();
});


// One reusable runtime for every SAYWARD course adapter. Do not instantiate a second timer.
window.saywardSpeedEngine={
 startQueue(items,sourceLabel='선택한 학습',options={}){
  if(!Array.isArray(items)||!items.length) return false;
  const valid=items.filter(x=>typeof x.ko==='string'&&x.ko.trim()&&typeof x.en==='string'&&x.en.trim())
    .map(x=>({ko:x.ko.trim(),en:x.en.trim(),pattern:x.pattern||'',meaning:x.meaning||'',chunk_key:x.chunk_key||'',pattern_id:x.pattern_id||''}));
  if(!valid.length) return false;
  speedStop();speed.items=valid;speed.index=0;speed.round=1;speed.phase='idle';speed.active=false;speed.paused=false;
  speed.nextDayHandler=typeof options?.onNextDay==='function'?options.onNextDay:null;
  speed.dayKey=String(options?.dayKey||`mixed:${sourceLabel}`).slice(0,160);speed.sourceType=String(options?.sourceType||'mixed').slice(0,40);speed.sourceLabel=String(sourceLabel).slice(0,130);speed.sessionId=null;speed.roundWrites=new Set();
  try{$('sw727Duration').value=localStorage.getItem('sw727-duration')||'4';
      $('sw727RevealDuration').value=localStorage.getItem('sw727-reveal')||'3';
      $('sw727Voice').checked=localStorage.getItem('sw727-voice')==='1';
      $('sw730Repeat').value=localStorage.getItem('sw730-repeat')||'3'}catch(_){}
  speed.repeatTotal=Number($('sw730Repeat').value)||3;
  speedUI.overlay.hidden=false;
  $('sw728PickOpen').hidden=true;
  speedPickerClose();
  const heading=document.querySelector('.sw727Head b');if(heading)heading.textContent='⚡ '+sourceLabel;
  speedRefreshUI();speedUI.count.textContent=$('sw727Duration').value;
  document.body.style.overflow='hidden';void speedStatsRefresh(speed.dayKey);void speedLoadFocus();return true;
 },
 close(){speedClose()},
 getActive(){return speed.active},
};

function open(){opened=true;modal.hidden=false;document.body.style.overflow='hidden';document.getElementById('drawerClose')?.click();load().catch(e=>{status.textContent='학습 로딩 오류: '+String(e?.message||e)});}
function close(){speedClose();opened=false;modal.hidden=true;document.body.style.overflow='';try{recognition?.abort?.()}catch(_){};recognition=null;window.stopSpeech?.();}
$('sw726Close')?.addEventListener('click',close);
$('sw726Next')?.addEventListener('click',()=>{if(!catalog.length)return;const ix=selection.findIndex(x=>x.chunk_key===current?.chunk_key);setCurrent(selection[(ix+1)%selection.length]||catalog[0]);});
$('sw726Refresh')?.addEventListener('click',()=>{makeSelection();renderStats();setCurrent(selection[0]||catalog[0]);});
$('sw726HomeOpen')?.addEventListener('click',open);$('fluencyDrawer726')?.addEventListener('click',open);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened)close()});
window.saywardFluencyLab={open,close,reload:load};
})();
