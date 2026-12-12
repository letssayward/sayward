/* SAYWARD Chunk Fluency Lab v7.0.26 - database-backed pilot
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
 <h3 class="sw726Pattern">${escapeHTML(c.pattern)}</h3>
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
 a.client.from('sayward_fluency_catalog').select('chunk_key,source_item_id,pattern,example_en,example_ko,transfer_en,transfer_ko,priority').eq('owner_user_id',a.uid).eq('enabled',true).order('priority',{ascending:true}).order('chunk_key',{ascending:true}),
 a.client.from('sayward_fluency_attempts').select('attempt_id,chunk_key,stage,rating,response_ms,created_at').eq('user_id',a.uid).order('created_at',{ascending:false}).limit(1200)
 ]);
 if(c.error||h.error){status.textContent='학습 DB 연결 실패: '+(c.error||h.error).message;lesson.innerHTML='<div class="sw726Card">네트워크 또는 DB 권한을 확인해 주세요.</div>';return;}
 catalog=c.data||[];attempts=h.data||[];makeSelection();renderStats();setCurrent(selection[0]||catalog[0]);
}
function open(){opened=true;modal.hidden=false;document.body.style.overflow='hidden';document.getElementById('drawerClose')?.click();load().catch(e=>{status.textContent='학습 로딩 오류: '+String(e?.message||e)});}
function close(){opened=false;modal.hidden=true;document.body.style.overflow='';try{recognition?.abort?.()}catch(_){};recognition=null;window.stopSpeech?.();}
$('sw726Close')?.addEventListener('click',close);
$('sw726Next')?.addEventListener('click',()=>{if(!catalog.length)return;const ix=selection.findIndex(x=>x.chunk_key===current?.chunk_key);setCurrent(selection[(ix+1)%selection.length]||catalog[0]);});
$('sw726Refresh')?.addEventListener('click',()=>{makeSelection();renderStats();setCurrent(selection[0]||catalog[0]);});
$('sw726HomeOpen')?.addEventListener('click',open);$('fluencyDrawer726')?.addEventListener('click',open);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened)close()});
window.saywardFluencyLab={open,close,reload:load};
})();
