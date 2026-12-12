/* SAYWARD v7.0.31: SECTION-DAY cards / adapters. Shared window.saywardSpeedEngine only. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const safe=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const state={uid:'',section:'',day:1,sections:[],days:[],assign:[],catalog:[],course:'my',lesson:1,courseRows:[],listening:false,playerIndex:0,speechToken:0,extras:new Map(),seedStatus:''};
const login=()=>{const s=window.saywardAuth?.snapshot?.(),client=window.saywardAuth?.getClient?.();return s?.authenticated&&s?.uid&&client?{client,uid:s.uid}:null};
const message=t=>{if($('sw729Message'))$('sw729Message').textContent=t};
const dayItems=()=>state.assign.filter(a=>a.section_id===state.section&&a.day_no===state.day&&a.status==='published').sort((a,b)=>a.sort_order-b.sort_order).map(a=>state.catalog.find(c=>c.chunk_key===a.chunk_key)).filter(Boolean);
const buildQueue=chunks=>chunks.flatMap(c=>{
 const first=[c.example_ko&&c.example_en?{ko:c.example_ko,en:c.example_en,pattern:c.pattern,meaning:c.meaning_ko,chunk_key:c.chunk_key,pattern_id:c.source_pattern_id||''}:null,c.transfer_ko&&c.transfer_en&&c.transfer_en!==c.example_en?{ko:c.transfer_ko,en:c.transfer_en,pattern:c.pattern,meaning:c.meaning_ko,chunk_key:c.chunk_key,pattern_id:c.source_pattern_id||''}:null].filter(Boolean);
 for(const x of state.extras.get(c.chunk_key)||[])if(x.example_ko&&x.example_en)first.push({ko:x.example_ko,en:x.example_en,pattern:c.pattern,meaning:c.meaning_ko,chunk_key:c.chunk_key,pattern_id:c.source_pattern_id||''});
 const seen=new Set();return first.filter(q=>{const k=q.en.trim().toLowerCase();if(seen.has(k))return false;seen.add(k);return true});
});

let seedLoading=null;
async function loadExpansionExamples(auth){
 const result=await auth.client.from('sayward_fluency_examples').select('chunk_key,example_order,example_en,example_ko,example_kind').eq('owner_user_id',auth.uid).order('example_order').limit(2000);
 const serverRows=result.error?[]:result.data||[];
 const merge=new Map(serverRows.map(r=>[`${r.chunk_key}:${r.example_order}`,r]));
 let pending=[],failure=result.error?result.error.message:'';
 try{
   if(!seedLoading)seedLoading=fetch('./sayward-fluency-120-seed.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('학습 문장 파일 누락');return r.json()});
   const seed=await seedLoading;
   const ranks=Object.keys(seed.new).map(Number);
   const lookup=await auth.client.from('sayward_fluency_candidates').select('selection_rank,source_pattern_id').in('selection_rank',ranks).limit(200);
   if(lookup.error)throw lookup.error;
   const byRank=new Map((lookup.data||[]).map(c=>[String(c.selection_rank),c.source_pattern_id]));
   const desired=[];
   for(const [rank,items] of Object.entries(seed.new)){
     const id=byRank.get(rank);if(!id)continue;
     for(let i=0;i<items.length;i++)desired.push({owner_user_id:auth.uid,chunk_key:'official-'+id,example_order:i+1,example_en:items[i].en,example_ko:items[i].ko,example_kind:'transfer'});
   }
   for(const [key,items] of Object.entries(seed.old)){
     for(let i=0;i<items.length;i++)desired.push({owner_user_id:auth.uid,chunk_key:key,example_order:i+1,example_en:items[i].en,example_ko:items[i].ko,example_kind:'transfer'});
   }
   pending=desired.filter(r=>!merge.has(`${r.chunk_key}:${r.example_order}`));
   // Keep existing DB-edited content authoritative. Sync only missing IDs.
   if(!result.error&&pending.length){
     for(let i=0;i<pending.length;i+=80){
       const batch=pending.slice(i,i+80);
       const written=await auth.client.from('sayward_fluency_examples').upsert(batch,{onConflict:'owner_user_id,chunk_key,example_order'}).select('chunk_key,example_order,example_en,example_ko,example_kind');
       if(written.error){failure=written.error.message;break;}
       for(const r of written.data||[])merge.set(`${r.chunk_key}:${r.example_order}`,r);
     }
   }
   // Bundled examples remain usable if an import is partially blocked; DB wins for existing IDs.
   for(const r of desired){const key=`${r.chunk_key}:${r.example_order}`;if(!merge.has(key))merge.set(key,r);}
   const count=desired.length;
   state.seedStatus=failure?`응용 문장 ${count}개 로드 · DB 동기화 미완료: ${failure}`:`응용 문장 ${count}개 · DB 동기화 확인`;
 }catch(e){failure=String(e?.message||e);state.seedStatus=`응용 문장 불러오기 오류: ${failure}`;}
 state.extras=new Map();
 for(const r of [...merge.values()].sort((a,b)=>a.example_order-b.example_order)){
   const arr=state.extras.get(r.chunk_key)||[];arr.push(r);state.extras.set(r.chunk_key,arr);
 }
 return {count:[...merge.values()].length,pending:pending.length,error:failure};
}
function renderDays(){
 const inSection=state.days.filter(d=>d.section_id===state.section).sort((a,b)=>a.day_no-b.day_no);
 $('sw729Days').innerHTML=inSection.map(d=>{const n=state.assign.filter(a=>a.section_id===d.section_id&&a.day_no===d.day_no&&a.status==='published').length;return `<button type="button" class="sw729Day" data-day="${d.day_no}" ${!n?'disabled':''} aria-pressed="${d.day_no===state.day}"><b>DAY ${d.day_no}</b><small>${n} / ${d.target_chunks}개</small></button>`}).join('');
 $('sw729Days').querySelectorAll('[data-day]').forEach(b=>b.addEventListener('click',()=>{stopListening();state.day=Number(b.dataset.day);renderDays();renderDetail()}));
 renderDetail();
}
function renderDetail(){
 const chunks=dayItems();
 const key=`fluency:${state.section}:${state.day}`;
 const box=$('sw735DayStats');if(box){box.textContent='DAY 반복 기록 확인 중…';void window.saywardSpeedProgress?.roundSummary(key).then(n=>{if(box&&key===`fluency:${state.section}:${state.day}`)box.textContent=`S${state.section} DAY ${state.day} · 오늘 ${n.today}회 / 누적 ${n.total}회 완주 (자동채점 아님)`}).catch(e=>{if(box)box.textContent='반복 기록 조회 실패: '+e.message})}
 if(!chunks.length){$('sw729Detail').innerHTML='<p class="sw729Message">이 DAY는 콘텐츠 검수 후 공개됩니다.</p>';return;}
 $('sw729Detail').innerHTML=`<b>DAY ${state.day} · 등록 ${chunks.length}개 Chunk</b><div>${chunks.map((c,i)=>`<label class="sw729Chunk"><input type="checkbox" data-chunk="${safe(c.chunk_key)}" checked><span><strong>${i+1}. ${safe(c.pattern)}</strong><small>${safe(c.meaning_ko||'뜻 미등록')} · ${buildQueue([c]).length}문장</small></span></label>`).join('')}</div><div class="sw729Actions"><button id="sw729Learn" type="button">📖 일반 학습</button><button id="sw729Listen" type="button">🎧 연속 듣기</button><button id="sw729Speed" type="button">⚡ Speed 발화</button></div><div id="sw729Player" class="sw729Player" hidden></div>`;
 $('sw729Learn').addEventListener('click',()=>{stopListening();const chosen=selectedChunks();if(!chosen.length){message('패턴을 한 개 이상 선택하세요.');return;}let i=0;const p=$('sw729Player');p.hidden=false;
  const show=()=>{const c=chosen[i];p.innerHTML=`<b>📖 ${i+1} / ${chosen.length} · ${safe(c.pattern)}</b><p><strong>${safe(c.meaning_ko||'')}</strong></p><div class="sw731Sentences">${buildQueue([c]).map((x,j)=>`<div class="sw731Sentence"><b>${j===0?'대표 문장':`응용 ${j}`}.</b><span>${safe(x.en)}</span><small>${safe(x.ko)}</small><button type="button" data-audio="${j}">🔊</button></div>`).join('')}</div><button id="sw729Prev" type="button">← 이전</button> <button id="sw729Audio" type="button">🔊 듣기</button> <button id="sw729Next" type="button">다음 →</button> <button id="sw729Hide" type="button">닫기</button>`;
   $('sw729Prev').disabled=i===0;$('sw729Next').disabled=i===chosen.length-1;
   $('sw729Prev').onclick=()=>{i--;show()};$('sw729Next').onclick=()=>{i++;show()};$('sw729Hide').onclick=()=>{p.hidden=true};
   const say=t=>{try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-US';u.rate=.93;speechSynthesis.speak(u)}catch(_){}};
   $('sw729Audio').onclick=()=>say(c.example_en);
   p.querySelectorAll('[data-audio]').forEach(b=>b.addEventListener('click',()=>say(buildQueue([c])[Number(b.dataset.audio)]?.en||c.example_en)));
  };show();message('일반 학습: 패턴 뜻과 원문·응용을 카드별로 확인합니다.');});
 $('sw729Listen').addEventListener('click',()=>{if(state.listening){stopListening();return;}const tasks=buildQueue(selectedChunks());if(!tasks.length){message('선택한 패턴에 발화 문장이 없습니다.');return;}startListening(tasks)});
 $('sw729Speed').addEventListener('click',()=>{stopListening();const q=buildQueue(selectedChunks());if(!q.length){message('선택한 패턴에 발화 문장이 없습니다.');return;}if(!window.saywardSpeedEngine?.startQueue(q,`S${state.section} DAY ${state.day}`,{onNextDay:nextFluencyDay,dayKey:`fluency:${state.section}:${state.day}`,sourceType:'fluency'}))message('Speed 엔진을 불러올 수 없습니다.')});
}
// Navigation uses ALL published, playable DAYs rather than the current source selection.
function availableFluencyDays(){
 const chunks=new Map(state.catalog.map(c=>[c.chunk_key,c]));
 const playable=new Set(state.assign.filter(a=>a.status==='published' &&
   chunks.has(a.chunk_key) && buildQueue([chunks.get(a.chunk_key)]).length>0)
   .map(a=>`${a.section_id}:${a.day_no}`));
 return state.days.filter(d=>playable.has(`${d.section_id}:${d.day_no}`))
   .sort((a,b)=>{
     const sa=state.sections.find(s=>s.section_id===a.section_id)?.sort_order||99;
     const sb=state.sections.find(s=>s.section_id===b.section_id)?.sort_order||99;
     return sa-sb||a.day_no-b.day_no;
   });
}
async function ensureDayCatalog(){
 // On standalone Speed entry the SECTION-DAY modal may not have been loaded yet.
 if(!state.sections.length||!state.catalog.length||!state.assign.length||!state.days.length){
   await loadCards();
 }
 if(!state.sections.length||!state.catalog.length||!state.assign.length||!state.days.length)
   throw new Error('SECTION–DAY 데이터 조회 실패. 로그인을 확인하고 다시 시도하세요.');
 const days=availableFluencyDays();
 if(!days.length)throw new Error('공개된 발화 문장이 있는 DAY를 찾지 못했습니다.');
 return days;
}
async function playFluencyDay(next){
 if(!next)return false;
 const queueFor=state.assign.filter(a=>a.section_id===next.section_id&&a.day_no===next.day_no&&a.status==='published')
   .sort((a,b)=>a.sort_order-b.sort_order)
   .map(a=>state.catalog.find(c=>c.chunk_key===a.chunk_key)).filter(Boolean);
 const queue=buildQueue(queueFor);
 if(!queue.length)throw new Error(`S${next.section_id} DAY ${next.day_no}에 발화할 문장이 없습니다.`);
 stopListening();
 state.section=next.section_id;state.day=next.day_no;
 $('sw729Section').value=next.section_id;
 renderDays();
 const result=window.saywardSpeedEngine?.startQueue(queue,`S${next.section_id} DAY ${next.day_no}`,{
   onNextDay:nextFluencyDay,dayKey:`fluency:${next.section_id}:${next.day_no}`,sourceType:'fluency'
 });
 if(!result)throw new Error('공통 Speed 엔진에서 다음 DAY를 열지 못했습니다.');
 message(`S${next.section_id} DAY ${next.day_no}로 이동했습니다. ▶ 처음부터를 누르면 시작됩니다.`);
 return true;
}
function followingDay(days,idx){
 // Cycle back to the first PUBLISHED DAY when the last one is finished.
 if(!days.length)return null;
 return days[idx>=0?(idx+1)%days.length:0];
}
async function nextFluencyDay(){
 const days=await ensureDayCatalog();
 const ix=days.findIndex(d=>d.section_id===state.section&&d.day_no===state.day);
 const next=followingDay(days,ix);
 if(days.length===1&&ix===0)message('현재 공개된 DAY가 하나뿐입니다. 같은 DAY를 반복합니다.');
 return playFluencyDay(next);
}
async function nextFromStandaloneSpeed(items){
 const days=await ensureDayCatalog();
 // In Today's/Custom/All mode a sentence can belong to any SECTION. Use the
 // first registered Chunk in the queue as the anchor; then advance ONE DAY.
 const firstKey=(items||[]).find(x=>x.chunk_key&&state.assign.some(a=>a.chunk_key===x.chunk_key&&a.status==='published'))?.chunk_key;
 const anchor=firstKey?state.assign.find(a=>a.chunk_key===firstKey&&a.status==='published'):null;
 const idx=anchor?days.findIndex(d=>d.section_id===anchor.section_id&&d.day_no===anchor.day_no):-1;
 const next=followingDay(days,idx);
 return playFluencyDay(next);
}

function selectedChunks(){const keys=[...$('sw729Detail').querySelectorAll('[data-chunk]:checked')].map(el=>el.dataset.chunk);return dayItems().filter(c=>keys.includes(c.chunk_key));}
function stopListening(){state.speechToken++;state.listening=false;try{speechSynthesis.cancel()}catch(_){}const b=$('sw729Listen');if(b)b.textContent='🎧 연속 듣기';}
function startListening(tasks){if(!('speechSynthesis' in window)){message('이 브라우저는 음성 재생을 지원하지 않습니다.');return;}stopListening();const token=state.speechToken;state.listening=true;state.playerIndex=0;$('sw729Listen').textContent='⏹ 연속 듣기 중지';const p=$('sw729Player');p.hidden=false;p.innerHTML='<b>🎧 연속 듣기</b><p id="sw729ListeningNow"></p>';const next=()=>{if(token!==state.speechToken||!state.listening)return;if(state.playerIndex>=tasks.length){stopListening();message(`연속 듣기 ${tasks.length}문장 완료. 이는 발화 성공으로 채점하지 않습니다.`);return;}const t=tasks[state.playerIndex++];const out=$('sw729ListeningNow');if(out)out.textContent=`${state.playerIndex}/${tasks.length} · ${t.en}\n${t.ko}`;const u=new SpeechSynthesisUtterance(t.en);u.lang='en-US';u.rate=.93;u.onend=()=>{if(token===state.speechToken)next()};u.onerror=()=>{if(token===state.speechToken){stopListening();message('음성 자동 재생이 중단되었습니다. 브라우저의 재생 정책을 확인하세요.')}};try{speechSynthesis.speak(u)}catch(e){stopListening();message('음성 재생 실패: '+e.message)}};next();}
async function loadCards(){const a=login();if(!a){message('로그인하면 SECTION–DAY 데이터를 가져옵니다.');return;}if(state.uid&&state.uid!==a.uid){state.section='';state.catalog=[];}state.uid=a.uid;
 const q=await Promise.all([a.client.from('sayward_fluency_sections').select('*').order('sort_order'),a.client.from('sayward_fluency_days').select('*'),a.client.from('sayward_fluency_assignments').select('*'),a.client.from('sayward_fluency_catalog').select('chunk_key,source_pattern_id,pattern,meaning_ko,example_en,example_ko,transfer_en,transfer_ko').eq('owner_user_id',a.uid).eq('enabled',true)]);
 const err=q.find(x=>x.error);if(err){message('SECTION–DAY DB 조회 실패: '+err.error.message);return;}
 [state.sections,state.days,state.assign,state.catalog]=q.map(x=>x.data||[]);
 const sync=await loadExpansionExamples(a);
 const sel=$('sw729Section');sel.innerHTML=state.sections.map(s=>`<option value="${safe(s.section_id)}">${safe(s.section_id)} · ${safe(s.name_ko)} (목표 ${s.target_days*10}개)</option>`).join('');
 if(!state.sections.some(s=>s.section_id===state.section))state.section=state.sections[0]?.section_id||'';
 sel.value=state.section;state.day=1;renderDays();message(`공개 Chunk ${state.catalog.length}개 · 발화 문장 ${state.catalog.reduce((sum,c)=>sum+buildQueue([c]).length,0)}개 · ${state.seedStatus}`);
 await updateCourseLessons();
 void window.saywardSpeedProgress?.loadFocus();
}
async function updateCourseLessons(){const a=login();if(!a)return;state.course=$('sw729Course').value;const table=state.course==='my'?'sayward_my_lesson_items':'sayward_course_items';let query=a.client.from(table).select('lesson_no').eq('owner_user_id',a.uid).eq('section','chunks');if(state.course!=='my')query=query.eq('course',state.course);const {data,error}=await query.order('lesson_no',{ascending:true}).limit(2000);
 if(error){message('수업 목록 조회 실패: '+error.message);return;}
 const nums=[...new Set((data||[]).map(x=>x.lesson_no))].sort((a,b)=>a-b);$('sw729Lesson').innerHTML=nums.map(n=>`<option value="${n}">DAY ${n}</option>`).join('');state.lesson=nums[0]||1;
 void updateCourseRoundStats();
}
async function updateCourseRoundStats(){
 const course=$('sw729Course')?.value,n=Number($('sw729Lesson')?.value),box=$('sw735CourseStats');if(!box||!course||!n)return;
 const k=`course:${course}:${n}`;box.textContent='기존 수업 DAY 반복 기록 조회 중…';
 try{const count=await window.saywardSpeedProgress.roundSummary(k);if(k===`course:${$('sw729Course').value}:${$('sw729Lesson').value}`)box.textContent=`${course==='my'?'MY수업':course.toUpperCase()} DAY ${n} · 오늘 ${count.today}회 / 누적 ${count.total}회 완주 (자동채점 아님)`}
 catch(e){box.textContent='반복 기록 조회 실패 · '+e.message}
}
async function nextCourseDay(course,currentLesson){
 const sel=$('sw729Course'),lesson=$('sw729Lesson');
 if(sel.value!==course){sel.value=course;await updateCourseLessons();}
 const all=[...lesson.options].map(o=>Number(o.value)).filter(n=>Number.isFinite(n)).sort((a,b)=>a-b);
 if(!all.length)throw new Error('이 수업에는 등록된 DAY가 없습니다.');
 const next=all.find(n=>n>currentLesson)??all[0];
 lesson.value=String(next);
 await startCourseSpeed();
 return true;
}
async function startCourseSpeed(){const a=login();if(!a){message('먼저 로그인하세요.');return;}const course=$('sw729Course').value,n=Number($('sw729Lesson').value);if(!n){message('DAY를 선택하세요.');return;}const table=course==='my'?'sayward_my_lesson_items':'sayward_course_items';let q=a.client.from(table).select('content,sort_index').eq('owner_user_id',a.uid).eq('section','chunks').eq('lesson_no',n).order('sort_index').limit(500);if(course!=='my')q=q.eq('course',course);
 const {data,error}=await q;if(error){message('수업 데이터 조회 실패: '+error.message);return;}
 const tasks=[];let skipped=0;
 for(const r of data||[]){const c=r.content||{},pattern=c.pattern||'';let all=Array.isArray(c.examples)?c.examples:[];if(!all.length)all=[{en:c.example,ko:c.exampleKo}];
 for(const e of all){const en=e?.en||c.example,ko=e?.ko||c.exampleKo;if(en&&ko&&en.trim()&&ko.trim())tasks.push({ko,en,pattern,meaning:c.ko||'',chunk_key:c.patternId||c.pattern_id||'',pattern_id:c.patternId||c.pattern_id||''});else skipped++;}}
 if(!tasks.length){message('이 DAY에는 한국어 번역이 있는 문장이 없습니다. 원문 수업의 문장 번역을 보완해야 합니다.');return;}
 stopListening();window.saywardSpeedEngine?.startQueue(tasks,`${course==='my'?'MY수업':course.toUpperCase()} DAY ${n}`,{
  onNextDay:()=>nextCourseDay(course,n),dayKey:`course:${course}:${n}`,sourceType:'course'
});
 message(`${tasks.length}문장 Speed 발화 시작 · 번역 누락 ${skipped}문장 제외 · 기존 원본을 변경하지 않았습니다.`);
}
$('sw729Section')?.addEventListener('change',e=>{stopListening();state.section=e.target.value;state.day=1;renderDays()});
$('sw729Course')?.addEventListener('change',()=>{updateCourseLessons().catch(e=>message(e.message))});
$('sw729Lesson')?.addEventListener('change',()=>{void updateCourseRoundStats()});
$('sw735FocusSpeed')?.addEventListener('click',()=>{void window.saywardSpeedProgress?.startFocusQueue()});
window.addEventListener('sayward-speed-round-saved',()=>{if(state.section)renderDetail();void updateCourseRoundStats()});
$('sw729CourseSpeed')?.addEventListener('click',()=>startCourseSpeed().catch(e=>message(e.message)));
$('sw726HomeOpen')?.addEventListener('click',()=>setTimeout(loadCards,80));
$('fluencyDrawer726')?.addEventListener('click',()=>setTimeout(loadCards,80));
// A modal opened by other code should also load the cards.
const modal=$('sw726Modal');if(modal){new MutationObserver(()=>{if(!modal.hidden&&!state.listening)loadCards().catch(e=>message(e.message));else if(modal.hidden)stopListening()}).observe(modal,{attributes:true,attributeFilter:['hidden']});}
window.saywardFluencyCards={reload:loadCards,nextFromStandaloneSpeed,openDaySelector(){
 const section=$('sw729Section');if(!section)return false;
 section.scrollIntoView({behavior:'smooth',block:'center'});
 section.focus({preventScroll:true});
 message('학습할 SECTION과 DAY를 선택한 다음 ⚡ Speed 발화를 눌러 주세요.');
 return true;
}};
})();
