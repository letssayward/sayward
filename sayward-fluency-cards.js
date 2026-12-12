/* SAYWARD v7.0.29: SECTION-DAY cards / adapters. Shared window.saywardSpeedEngine only. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const safe=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const state={uid:'',section:'',day:1,sections:[],days:[],assign:[],catalog:[],course:'my',lesson:1,courseRows:[],listening:false,playerIndex:0,speechToken:0};
const login=()=>{const s=window.saywardAuth?.snapshot?.(),client=window.saywardAuth?.getClient?.();return s?.authenticated&&s?.uid&&client?{client,uid:s.uid}:null};
const message=t=>{if($('sw729Message'))$('sw729Message').textContent=t};
const dayItems=()=>state.assign.filter(a=>a.section_id===state.section&&a.day_no===state.day&&a.status==='published').sort((a,b)=>a.sort_order-b.sort_order).map(a=>state.catalog.find(c=>c.chunk_key===a.chunk_key)).filter(Boolean);
const buildQueue=(chunks)=>chunks.flatMap(c=>[c.example_ko&&c.example_en?{ko:c.example_ko,en:c.example_en,pattern:c.pattern,meaning:c.meaning_ko,chunk_key:c.chunk_key}:null,c.transfer_ko&&c.transfer_en&&c.transfer_en!==c.example_en?{ko:c.transfer_ko,en:c.transfer_en,pattern:c.pattern,meaning:c.meaning_ko,chunk_key:c.chunk_key}:null].filter(Boolean));
function renderDays(){
 const inSection=state.days.filter(d=>d.section_id===state.section).sort((a,b)=>a.day_no-b.day_no);
 $('sw729Days').innerHTML=inSection.map(d=>{const n=state.assign.filter(a=>a.section_id===d.section_id&&a.day_no===d.day_no&&a.status==='published').length;return `<button type="button" class="sw729Day" data-day="${d.day_no}" ${!n?'disabled':''} aria-pressed="${d.day_no===state.day}"><b>DAY ${d.day_no}</b><small>${n} / ${d.target_chunks}개</small></button>`}).join('');
 $('sw729Days').querySelectorAll('[data-day]').forEach(b=>b.addEventListener('click',()=>{stopListening();state.day=Number(b.dataset.day);renderDays();renderDetail()}));
 renderDetail();
}
function renderDetail(){
 const chunks=dayItems();
 if(!chunks.length){$('sw729Detail').innerHTML='<p class="sw729Message">이 DAY는 콘텐츠 검수 후 공개됩니다.</p>';return;}
 $('sw729Detail').innerHTML=`<b>DAY ${state.day} · 등록 ${chunks.length}개 Chunk</b><div>${chunks.map((c,i)=>`<label class="sw729Chunk"><input type="checkbox" data-chunk="${safe(c.chunk_key)}" checked><span><strong>${i+1}. ${safe(c.pattern)}</strong><small>${safe(c.meaning_ko||'뜻 미등록')}</small></span></label>`).join('')}</div><div class="sw729Actions"><button id="sw729Learn" type="button">📖 일반 학습</button><button id="sw729Listen" type="button">🎧 연속 듣기</button><button id="sw729Speed" type="button">⚡ Speed 발화</button></div><div id="sw729Player" class="sw729Player" hidden></div>`;
 $('sw729Learn').addEventListener('click',()=>{stopListening();const chosen=selectedChunks();if(!chosen.length){message('패턴을 한 개 이상 선택하세요.');return;}let i=0;const p=$('sw729Player');p.hidden=false;
  const show=()=>{const c=chosen[i];p.innerHTML=`<b>📖 ${i+1} / ${chosen.length} · ${safe(c.pattern)}</b><p><strong>${safe(c.meaning_ko||'')}</strong></p><p>대표 문장: ${safe(c.example_en)}<br>${safe(c.example_ko)}</p><p>상황 응용: ${safe(c.transfer_en)}<br>${safe(c.transfer_ko)}</p><button id="sw729Prev" type="button">← 이전</button> <button id="sw729Audio" type="button">🔊 듣기</button> <button id="sw729Next" type="button">다음 →</button> <button id="sw729Hide" type="button">닫기</button>`;
   $('sw729Prev').disabled=i===0;$('sw729Next').disabled=i===chosen.length-1;
   $('sw729Prev').onclick=()=>{i--;show()};$('sw729Next').onclick=()=>{i++;show()};$('sw729Hide').onclick=()=>{p.hidden=true};
   $('sw729Audio').onclick=()=>{if(!('speechSynthesis' in window))return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(c.example_en);u.lang='en-US';u.rate=.93;speechSynthesis.speak(u)}catch(_){}};
  };show();message('일반 학습: 패턴 뜻과 원문·응용을 카드별로 확인합니다.');});
 $('sw729Listen').addEventListener('click',()=>{if(state.listening){stopListening();return;}const tasks=buildQueue(selectedChunks());if(!tasks.length){message('선택한 패턴에 발화 문장이 없습니다.');return;}startListening(tasks)});
 $('sw729Speed').addEventListener('click',()=>{stopListening();const q=buildQueue(selectedChunks());if(!q.length){message('선택한 패턴에 발화 문장이 없습니다.');return;}if(!window.saywardSpeedEngine?.startQueue(q,`S${state.section} DAY ${state.day}`,{onNextDay:nextFluencyDay}))message('Speed 엔진을 불러올 수 없습니다.')});
}
async function nextFluencyDay(){
 const available=state.days.filter(d=>state.assign.some(a=>a.section_id===d.section_id&&a.day_no===d.day_no&&a.status==='published'))
 .sort((a,b)=>{
   const sa=state.sections.find(s=>s.section_id===a.section_id)?.sort_order||99;
   const sb=state.sections.find(s=>s.section_id===b.section_id)?.sort_order||99;
   return sa-sb||a.day_no-b.day_no;
 });
 const ix=available.findIndex(d=>d.section_id===state.section&&d.day_no===state.day);
 const next=available[ix+1];if(!next)return false;
 stopListening();state.section=next.section_id;state.day=next.day_no;
 $('sw729Section').value=next.section_id;renderDays();
 const queue=buildQueue(dayItems());if(!queue.length)return false;
 message(`S${next.section_id} DAY ${next.day_no}로 이동했습니다.`);
 return !!window.saywardSpeedEngine?.startQueue(queue,`S${next.section_id} DAY ${next.day_no}`,{onNextDay:nextFluencyDay});
}
function selectedChunks(){const keys=[...$('sw729Detail').querySelectorAll('[data-chunk]:checked')].map(el=>el.dataset.chunk);return dayItems().filter(c=>keys.includes(c.chunk_key));}
function stopListening(){state.speechToken++;state.listening=false;try{speechSynthesis.cancel()}catch(_){}const b=$('sw729Listen');if(b)b.textContent='🎧 연속 듣기';}
function startListening(tasks){if(!('speechSynthesis' in window)){message('이 브라우저는 음성 재생을 지원하지 않습니다.');return;}stopListening();const token=state.speechToken;state.listening=true;state.playerIndex=0;$('sw729Listen').textContent='⏹ 연속 듣기 중지';const p=$('sw729Player');p.hidden=false;p.innerHTML='<b>🎧 연속 듣기</b><p id="sw729ListeningNow"></p>';const next=()=>{if(token!==state.speechToken||!state.listening)return;if(state.playerIndex>=tasks.length){stopListening();message(`연속 듣기 ${tasks.length}문장 완료. 이는 발화 성공으로 채점하지 않습니다.`);return;}const t=tasks[state.playerIndex++];const out=$('sw729ListeningNow');if(out)out.textContent=`${state.playerIndex}/${tasks.length} · ${t.en}\n${t.ko}`;const u=new SpeechSynthesisUtterance(t.en);u.lang='en-US';u.rate=.93;u.onend=()=>{if(token===state.speechToken)next()};u.onerror=()=>{if(token===state.speechToken){stopListening();message('음성 자동 재생이 중단되었습니다. 브라우저의 재생 정책을 확인하세요.')}};try{speechSynthesis.speak(u)}catch(e){stopListening();message('음성 재생 실패: '+e.message)}};next();}
async function loadCards(){const a=login();if(!a){message('로그인하면 SECTION–DAY 데이터를 가져옵니다.');return;}if(state.uid&&state.uid!==a.uid){state.section='';state.catalog=[];}state.uid=a.uid;
 const q=await Promise.all([a.client.from('sayward_fluency_sections').select('*').order('sort_order'),a.client.from('sayward_fluency_days').select('*'),a.client.from('sayward_fluency_assignments').select('*'),a.client.from('sayward_fluency_catalog').select('chunk_key,pattern,meaning_ko,example_en,example_ko,transfer_en,transfer_ko').eq('owner_user_id',a.uid).eq('enabled',true)]);
 const err=q.find(x=>x.error);if(err){message('SECTION–DAY DB 조회 실패: '+err.error.message);return;}
 [state.sections,state.days,state.assign,state.catalog]=q.map(x=>x.data||[]);
 const sel=$('sw729Section');sel.innerHTML=state.sections.map(s=>`<option value="${safe(s.section_id)}">${safe(s.section_id)} · ${safe(s.name_ko)} (목표 ${s.target_days*10}개)</option>`).join('');
 if(!state.sections.some(s=>s.section_id===state.section))state.section=state.sections[0]?.section_id||'';
 sel.value=state.section;state.day=1;renderDays();message(`현재 ${state.catalog.length}개 Chunk 공개 · 나머지는 검수 후 DAY에 배정합니다.`);
 await updateCourseLessons();
}
async function updateCourseLessons(){const a=login();if(!a)return;state.course=$('sw729Course').value;const table=state.course==='my'?'sayward_my_lesson_items':'sayward_course_items';let query=a.client.from(table).select('lesson_no').eq('owner_user_id',a.uid).eq('section','chunks');if(state.course!=='my')query=query.eq('course',state.course);const {data,error}=await query.order('lesson_no',{ascending:true}).limit(2000);
 if(error){message('수업 목록 조회 실패: '+error.message);return;}
 const nums=[...new Set((data||[]).map(x=>x.lesson_no))].sort((a,b)=>a-b);$('sw729Lesson').innerHTML=nums.map(n=>`<option value="${n}">DAY ${n}</option>`).join('');state.lesson=nums[0]||1;
}
async function nextCourseDay(course,currentLesson){
 const sel=$('sw729Course'),lesson=$('sw729Lesson');
 if(sel.value!==course){sel.value=course;await updateCourseLessons();}
 const numbers=[...lesson.options].map(o=>Number(o.value)).filter(n=>n>currentLesson).sort((a,b)=>a-b);
 if(!numbers.length)return false;
 lesson.value=String(numbers[0]);
 await startCourseSpeed();
 return true;
}
async function startCourseSpeed(){const a=login();if(!a){message('먼저 로그인하세요.');return;}const course=$('sw729Course').value,n=Number($('sw729Lesson').value);if(!n){message('DAY를 선택하세요.');return;}const table=course==='my'?'sayward_my_lesson_items':'sayward_course_items';let q=a.client.from(table).select('content,sort_index').eq('owner_user_id',a.uid).eq('section','chunks').eq('lesson_no',n).order('sort_index').limit(500);if(course!=='my')q=q.eq('course',course);
 const {data,error}=await q;if(error){message('수업 데이터 조회 실패: '+error.message);return;}
 const tasks=[];let skipped=0;
 for(const r of data||[]){const c=r.content||{},pattern=c.pattern||'';let all=Array.isArray(c.examples)?c.examples:[];if(!all.length)all=[{en:c.example,ko:c.exampleKo}];
 for(const e of all){const en=e?.en||c.example,ko=e?.ko||c.exampleKo;if(en&&ko&&en.trim()&&ko.trim())tasks.push({ko,en,pattern,meaning:c.ko||'',chunk_key:c.patternId||''});else skipped++;}}
 if(!tasks.length){message('이 DAY에는 한국어 번역이 있는 문장이 없습니다. 원문 수업의 문장 번역을 보완해야 합니다.');return;}
 stopListening();window.saywardSpeedEngine?.startQueue(tasks,`${course==='my'?'MY수업':course.toUpperCase()} DAY ${n}`,{
  onNextDay:()=>nextCourseDay(course,n)
});
 message(`${tasks.length}문장 Speed 발화 시작 · 번역 누락 ${skipped}문장 제외 · 기존 원본을 변경하지 않았습니다.`);
}
$('sw729Section')?.addEventListener('change',e=>{stopListening();state.section=e.target.value;state.day=1;renderDays()});
$('sw729Course')?.addEventListener('change',()=>{updateCourseLessons().catch(e=>message(e.message))});
$('sw729CourseSpeed')?.addEventListener('click',()=>startCourseSpeed().catch(e=>message(e.message)));
$('sw726HomeOpen')?.addEventListener('click',()=>setTimeout(loadCards,80));
$('fluencyDrawer726')?.addEventListener('click',()=>setTimeout(loadCards,80));
// A modal opened by other code should also load the cards.
const modal=$('sw726Modal');if(modal){new MutationObserver(()=>{if(!modal.hidden&&!state.listening)loadCards().catch(e=>message(e.message));else if(modal.hidden)stopListening()}).observe(modal,{attributes:true,attributeFilter:['hidden']});}
window.saywardFluencyCards={reload:loadCards};
})();
