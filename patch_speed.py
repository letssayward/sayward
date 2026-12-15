#!/usr/bin/env python3
"""Apply a narrowly scoped v7.0.36 -> v7.0.37 patch. No network or DB writes."""
from pathlib import Path
import re, sys, shutil, subprocess, tempfile

def once(s, old, new):
    if s.count(old)!=1: raise ValueError(f'Expected exactly one anchor: {old[:90]}')
    return s.replace(old,new,1)

def patch(html, js):
    html=once(html,'<meta name="sayward-release" content="7.0.36">','<meta name="sayward-release" content="7.0.37">')
    html=once(html,'src="./sayward-fluency.js"','src="./sayward-fluency.js?v=7.0.37"')
    options=''.join(f'<option value="{i}"'+(' selected' if i==4 else '')+f'>{i}초</option>' for i in range(1,9))
    html,n=re.subn(r'(<select id="sw727RevealDuration">).*?(</select>)',lambda m:m[1]+options+m[2],html,flags=re.S)
    if n!=1: raise ValueError('Answer duration select missing or duplicated')
    html=once(html,'<button id="sw728PickOpen"','<label class="sw727AutoVoice" style="grid-column:1/-1"><input id="sw737AutoLength" type="checkbox" checked> 문장 길이 자동 조절</label>\n    <button id="sw728PickOpen"')
    html=once(html,'<div id="sw727English"','<div id="sw737TimeInfo" hidden style="text-align:center;font-size:12px;margin:4px 0;color:inherit"></div><div id="sw727English"')
    html=once(html,'카운트다운은 발화를 시작할 목표 시간입니다. 긴 문장을 끝내야 하는 시간 제한은 아닙니다.','첫 카운트다운은 발화 시작 목표, 두 번째는 정답 확인 시간입니다.')
    js=once(js,"speedUI.count.hidden=speed.phase==='answer';","speedUI.count.hidden=false;\n  $('sw737TimeInfo').hidden=speed.phase!=='answer';")
    js=once(js,"speedUI.phase.textContent=state[speed.phase]||'준비';","speedUI.phase.textContent=state[speed.phase]||'준비';\n  if(speed.phase==='answer') speedUI.count.textContent=String(Math.ceil(speed.remainingMs/1000));")
    js=once(js,"const speedStore=()=>{",'''function speedAnswerTiming(text, base, auto){
 const words=(String(text||'').match(/[\\p{L}\\p{N}]+(?:[’'-][\\p{L}\\p{N}]+)*/gu)||[]).length;
 const b=Math.max(1,Math.min(8,Number(base)||4));
 const extra=auto?Math.min(6,Math.max(0,Math.floor((words-4)/4))):0;
 return {words,base:b,extra,seconds:b+extra};
}
function speedLoadTiming(){
 try{
  $('sw737AutoLength').checked=localStorage.getItem('sw737-auto-length')!=='0';
 }catch(_){}
}
const speedStore=()=>{try{localStorage.setItem('sw737-auto-length',$('sw737AutoLength').checked?'1':'0')}catch(_){};''')
    old="localStorage.getItem('sw727-reveal')||'3'"
    if js.count(old)!=2: raise ValueError('Unexpected number of timing load paths')
    js=js.replace(old,"localStorage.getItem('sw727-reveal')||'4'")
    js=once(js,"function speedOpen(){","function speedOpen(){\n speedLoadTiming();")
    js=once(js,"if(!Array.isArray(items)||!items.length) return false;","if(!Array.isArray(items)||!items.length) return false;\n  speedLoadTiming();")
    js=once(js,"speed.remainingMs=Number($('sw727RevealDuration').value)*1000;",'''const timing=speedAnswerTiming(speed.items[speed.index].en,$('sw727RevealDuration').value,$('sw737AutoLength').checked);
 speed.remainingMs=timing.seconds*1000;
 speed.answerVoiceDone=false;
 $('sw737TimeInfo').textContent=`기본 ${timing.base}초 + 추가 ${timing.extra}초 · ${timing.words}단어`;''')
    start=js.index('function speedAnswerSchedule(){'); end=js.index('function speedNext(){',start)
    js=js[:start]+'''function speedAnswerSchedule(){
 if(!speed.active||speed.paused||speed.phase!=='answer')return;
 const tok=speed.token;
 const valid=()=>tok===speed.token&&speed.active&&!speed.paused&&speed.phase==='answer';
 speed.deadline=performance.now()+speed.remainingMs;
 let voiceDone=speed.answerVoiceDone||!$('sw727Voice').checked||!('speechSynthesis' in window);
 let advanced=false;
 const tick=()=>{
  if(!valid()||advanced)return;
  speed.remainingMs=Math.max(0,speed.deadline-performance.now());
  speedUI.count.textContent=String(Math.ceil(speed.remainingMs/1000));
  if(speed.remainingMs===0&&!voiceDone){$('sw737TimeInfo').textContent='정답 음성 재생 중…';}
  if(speed.remainingMs===0&&voiceDone){advanced=true;speedClear();speedNext();}
 };
 const finishVoice=()=>{if(!valid())return;voiceDone=true;speed.answerVoiceDone=true;tick();};
 if(!voiceDone){
  try{
   const u=new SpeechSynthesisUtterance(speed.items[speed.index].en);u.lang='en-US';u.rate=.93;
   u.onend=finishVoice;u.onerror=finishVoice;
   speechSynthesis.cancel();speechSynthesis.speak(u);
   const words=speedAnswerTiming(speed.items[speed.index].en,4,true).words;
   // Only recover a stalled synthesizer; normal audio must finish before advancing.
   speed.voiceTimer=setTimeout(()=>{if(valid()&&!voiceDone){speedStopVoice();finishVoice();}},Math.max(30000,words*1200+10000,speed.remainingMs+10000));
  }catch(_){voiceDone=true;speed.answerVoiceDone=true;}
 }
 speed.interval=setInterval(tick,70);tick();
}
'''+js[end:]
    js=once(js,"if(speed.phase==='answer'&&!$('sw727Voice').checked)","if(speed.phase==='answer')")
    js=once(js,"['sw727Duration','sw727RevealDuration','sw727Voice','sw730Repeat']","['sw727Duration','sw727RevealDuration','sw727Voice','sw730Repeat','sw737AutoLength']")
    # A prompt timer must not overwrite the answer interval during a zero-length synchronous transition.
    js=once(js,'tick();speed.interval=setInterval(tick,70);','speed.interval=setInterval(tick,70);tick();')
    return html,js

if __name__=='__main__':
    root=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
    hp,jp=root/'index.html',root/'sayward-fluency.js'
    try:
        html,js=patch(hp.read_text(encoding='utf-8'),jp.read_text(encoding='utf-8'))
        if shutil.which('node'):
            with tempfile.TemporaryDirectory() as tmp:
                test=Path(tmp)/'check.js';test.write_text(js,encoding='utf-8');subprocess.run(['node','--check',str(test)],check=True)
        for p in (hp,jp):
            backup=p.with_name(p.name+'.v7.0.36.bak')
            if not backup.exists(): shutil.copy2(p,backup)
        hp.write_text(html,encoding='utf-8');jp.write_text(js,encoding='utf-8')
        print('Patched v7.0.37. Review, test, then commit only index.html and sayward-fluency.js.')
    except Exception as e:
        sys.exit('Patch stopped: '+str(e))
