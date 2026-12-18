import {mountainMap,stampCount} from './atlas.js'
import {cue,legend,rallyPanel} from './exchange.js'
import {missions,short,challenge} from './src/tour.js'
import {goals} from './src/course.js'
import {createView} from './chase.js'
import {alpineSound} from './audio.js'
import {outfits,freeGear,raceGear,courses,configure,section,sections,names,TAKE,LAND,baseY,stampKey,branchX,clockText,courseFor,clamp,fork,splits} from './src/course.js'
import {enter,step,desired,progress,waiting,dt,selectGear,speedKmh,canTrick,canBoost} from './src/rules.js'
import {courseMap} from './route-map.js'
import {readControls,drag,taps,SPIN,FLIP} from './src/controls.js'
const $=id=>document.getElementById(id)
const set=(id,str)=>{if($(id).textContent!==str)$(id).textContent=str}
const icon=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>'
const touch=matchMedia('(pointer:coarse)').matches
const {min,max,round,abs,ceil}=Math
const local=new Map(),sound=alpineSound()
const safeLoad=(name,def)=>{
 if(local.has(name))return local.get(name)
 try{
    if(window.gameStorage?.read)return window.gameStorage.read(name)??def
    return JSON.parse(localStorage.getItem(name))??def
 }catch{return def}
}
const safeSave=(name,value)=>{
 local.set(name,value)
 try{
   if(window.gameStorage?.write)return window.gameStorage.write(name,value)!==false
   localStorage.setItem(name,JSON.stringify(value));return true
 }catch{return false}
}
const query=new URLSearchParams(location.search)
const isHost=parent!==window
const events=new AbortController()
const on=(el,name,fn,opts={})=>el.addEventListener(name,fn,{...opts,signal:events.signal})
const respond=(type,data={})=>{
 if(isHost)parent.postMessage({type,slug:'alpine-line',...data},host&&host!=='null'?host:'*')
 window.dispatchEvent(new CustomEvent('zaochang:state',{detail:{type,status:mode,...data}}))
}
const qs={}
for(const name of ['course','sport','scene','speed','gateWidth','target']){
 const v=query.get(name)
 if(v==null)continue
 try{qs[name]=configure({...qs,[name]:['speed','target','gateWidth'].includes(name)?Number(v):v})[name]}catch{}
}
let cfg=configure(qs),s=enter(cfg),mode='loading',view=null,cursor=0,job=0,acc=0,quiet=safeLoad('alpine.audioOff',false)===true
let openFrom='lobby',camera='near',endAt=0,server=false,sessionBest=null,tipUntil=0,notif='',dead=false
let seq=0,uiEpoch=0,finishedUI=false,controlLocks=0,clock=0,ready=false,nextFrame=0
const pendingTaps=[],keys=new Set(),pointers=new Map(),arm=new WeakMap()
const aerial=()=>s.c.id==='glide'
const scoreKey=()=>s.route+'.best',tableKey=()=>s.route+'.times'
const canServe=/^https?:$/.test(location.protocol)&&['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&!isHost
const panelStates=new Set(['paused','routes','lost','won','ranking','atlas'])
let musicOn=safeLoad('alpine.musicOff',false)!==true
const savedStamps=safeLoad('alpine.stamps',0)
let keepsakes=Number.isInteger(savedStamps)?savedStamps&31:0,atlasReturn='lobby'
let station=!window.ALPINE_EMBED&&/^[0-4]$/.test(query.get('drop'))?Number(query.get('drop')):0
const makeRun=()=>enter(cfg,cfg.course==='free'?station:0)
function relayLobby(){
 const show=!!s.team
 document.body.dataset.rally=show?'yes':'no'
 set('tagline',show?'全山接力　 /　 五段换项':'冬季山地运动会')
 set('issue',show?'1.72 KM':'VOL. 07')
 if(!show)return
 $('story').innerHTML=legend(s)
 $('story').setAttribute('aria-label','自动换项，依次为'+s.team.map(k=>short[k]).join('、'))
}
function rallyHUD(){
 const el=$('objective')
 el.hidden=!s.team
 if(!s.team)return
 const onset=s.cuts.at(-1)?.time
 if(s.zone>0&&onset&&s.t-onset<1.8){
   set('transition',s.sport==='mtb'?'MTB　/　碎石坡':short[s.sport]+'　/　'+names[s.zone])
 }
 const label=cue(s,sections)
 set('objective',label)
 el.dataset.hint=String(!!$('how').textContent)
 el.dataset.active=String(!!(s.marks&(1<<s.zone)))
}

function timerText(seconds){
 const h=round(seconds*100)
 return String(Math.floor(h/6000)).padStart(2,'0')+':'+String(Math.floor(h/100)%60).padStart(2,'0')+'.'+String(h%100).padStart(2,'0')
}
function resetInput(){
 keys.clear()
 for(const [id,p] of pointers){
  p.node?.classList.remove('on')
  try{if(p.node?.hasPointerCapture(id))p.node.releasePointerCapture(id)}catch{}
 }
 pointers.clear();pendingTaps.length=0;$('rail').hidden=true
}
function phase(next){
 resetInput();uiEpoch++;mode=next;document.body.dataset.state=next
 $('panel').hidden=!panelStates.has(mode)
 if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
 if(mode!=='play')sound.play(false,mode==='paused'||mode==='atlas'&&atlasReturn==='paused')
 $('note').textContent=''
 cursor=performance.now();acc=0;nextFrame=0
}
function tell(str,seconds=1.45){$('note').textContent=str;tipUntil=performance.now()+seconds*1000}
function refreshMusic(){
 sound.music(musicOn)
 $('music').setAttribute('aria-pressed',String(musicOn))
 set('music',musicOn?'♪ 配乐开':'♪ 配乐关')
}
function refreshSound(){
 $('mute').innerHTML=icon(quiet?'off':'audio');$('mute').title=quiet?'打开声音':'关闭声音'
 $('mute').setAttribute('aria-label',$('mute').title);sound.mute(quiet)
}
function selectMenu(){
 $('story').removeAttribute('aria-label')
 const c=s.c,wing=aerial()
 set('rcNum',c.code);set('courseName',c.name)
 set('routeInfo',(c.length>=1000?(c.length/1000).toFixed(2)+' km':c.length+' m')+'　/　'+(s.free?'自由':round(c.time)+' s'))
 set('story',s.free?(station===3?'翼装出发，落地装备在下方选。':names[station]+'　·　'+goals[station]+'　·　地图换起点'):c.scene)
 $('garage').classList.toggle('flying',wing)
 $('garage').classList.toggle('free',s.free)
 $('garage').querySelector('[data-sport=mtb]').hidden=!s.free
 for(const btn of $('garage').children)btn.setAttribute('aria-pressed',String(btn.dataset.sport===(wing?'wing':s.gear)))
 $('sun').innerHTML=icon(cfg.scene==='blue'?'sun':'night')
 $('sun').title=cfg.scene==='blue'?'换到暮光':'换到夜场'
 $('sun').setAttribute('aria-label',$('sun').title)
 set('weather',(s.free?names[station]:wing?'冰谷':c.id==='skyline'?'东麓':'北坡')+'　/　'+(cfg.scene==='blue'?'蓝调夜场':'暮光'))
 set('elevation',round(3840+baseY(c.start)).toLocaleString('en-US')+' M')
 set('hint',wing?'A / D 穿环　Shift 俯冲':s.free?'A / D 转向　S 刹车　Q 换装　H 旗门':'A / D 转向　S 刹车　空格跳　J / K 花式　Shift 冲刺')
}
function lobby(options={}){
 cfg=configure(options,cfg)
 s=makeRun();endAt=0;finishedUI=false;phase('lobby');selectMenu();relayLobby()
 view?.frame(s,dt,'lobby');respond('ZAOCHANG_READY',{rules:cfg})
}
function start(){
 if(!ready||dead)return
 sound.play(false)
 s=makeRun();endAt=0;finishedUI=false;phase('play')
 const prev=safeLoad(scoreKey(),null)
 sessionBest=Number.isFinite(prev?.elapsed)?prev:null
 if(sessionBest&&Array.isArray(prev.samples)&&prev.samples.length<=2400&&prev.samples.every(v=>Array.isArray(v)&&v.length===12&&v.every(Number.isFinite)))s.prevTrack=prev.samples
 sound.init();sound.play(true);sound.event({type:'start'},s);if(s.wing)sound.event({type:'take'},s);sound.update(s)
 $('swap').hidden=!s.free
 set('record',sessionBest&&!s.free?'个人最佳  '+timerText(sessionBest.elapsed):'')
 $('sections').textContent=''
 $('how').dataset.early='true';$('global').hidden=false
 const ticks=[...sections].filter(d=>d>s.d&&d<s.c.end)
 for(const d of ticks){
   const e=document.createElement('i');e.style.left=(d-s.c.start)/s.c.length*100+'%';$('sections').append(e)
 }
 $('sections').append(document.createTextNode(''))
 updateHUD()
 view.frame(s,dt,'play',camera)
 cursor=performance.now();respond('ZAOCHANG_STARTED',{rules:cfg})
}
function button(text,fn,className=''){
 const b=document.createElement('button')
 b.textContent=text;b.className=className
 if(className==='primary')b.insertAdjacentHTML('beforeend',icon('arrow'))
 b.onclick=e=>{
   if(e.detail>0&&arm.get(b)!==uiEpoch)return
   if((mode==='lost'||mode==='won')&&performance.now()-endAt<530)return
   fn()
 }
 return b
}
on(document,'pointerdown',e=>{const b=e.target.closest?.('button');if(b)arm.set(b,uiEpoch)},{capture:true})
function sheet(state,caption,title,html,actions=[]){
 phase(state);$('details').onpointerleave=null;set('kicker',caption);set('panelHeading',title)
 $('details').innerHTML=html;$('actions').replaceChildren(...actions)
 $('panel').scrollTop=0
}
function setCourse(){
 sheet('routes','ALPINE LINE  /  01–06','选择赛道','')
 const map=courseMap()
 $('details').append(map.box)
 map.paint(s.c)
 const preview=(course,item)=>{
   $('details').querySelector('.preview')?.classList.remove('preview')
   if(item)item.classList.add('preview')
   map.paint(course)
 }
 $('details').onpointerleave=()=>preview(s.c)
 for(const [id,o] of Object.entries(courses)){
  const c=courseFor({...cfg,course:id},id==='free'?station:0)
  const btn=button('',()=>lobby({course:id}),'route')
  btn.setAttribute('aria-pressed',String(id===cfg.course));btn.dataset.course=id
  btn.onpointermove=e=>{if(e.pointerType==='mouse'&&Math.abs(e.movementX)+Math.abs(e.movementY)>0)preview(c,btn)}
  btn.onfocus=()=>preview(c,btn)
  btn.innerHTML='<strong>'+o.code+'</strong><b>'+o.name+'</b><span>'+Math.round(c.time)+' 秒</span><small>'+(id==='free'?'地图选点，途中换装，收集五个印记。':o.scene)+'</small>'
  $('details').append(btn)
 }
}
function openAtlas(){
 if(mode==='play'&&s.free)pause()
 if(!['lobby','paused','won'].includes(mode))return
 atlasReturn=mode
 const initial=s.free&&mode==='paused'?s.zone:s.free?station:0
 const kit=s.free?s.swapTo||s.gear:cfg.sport
 const title=atlasReturn==='paused'?'自由滑行　/　出发后重开':'自由滑行　/　'+outfits[kit].name
 sheet('atlas',title,'雪山地图','')
 const map=mountainMap({initial,earned:keepsakes,back:closePanel,go:i=>{
   // Do not change the current run or the selected equipment on cancel.
   station=i
   cfg=configure({course:'free',sport:kit},cfg)
   start()
 }})
 $('details').append(map)
}
function backFromMap(){
 if(atlasReturn==='paused'){
    // Rebuild the pause menu without advancing the frozen run.
    pause(true)
 }else if(atlasReturn==='won')showResult()
 else lobby()
}
function row(k,v){return '<div class="line"><span>'+k+'</span><b>'+v+'</b></div>'}
function pause(fromMap=false){
 if(mode!=='play'&&!(fromMap===true&&mode==='atlas'))return
 phase('paused')
 const guide=touch?'空白处左右拖转向，下拉刹车。直道按住冲刺，松手或腾空回充。点跳、转体或空翻随时起飞。':'A / D 或 ← → 转向，S 或 ↓ 刹车。空格跳，J 转体，K 空翻。Shift / W / ↑ 冲刺，松手或腾空回充。'
 const race=s.free?'自由滑行不计排名。地面立即换装，空中选择会在落雪时生效。':(s.c.id==='dash'?'漏过 4 道门就出局。':'至少通过 '+s.c.goal+' 个检查点。漏过一个加时 0.65 秒。')+' 花式星需零摔倒且达到 '+s.c.flair+' 分。'
 sheet('paused','PAUSED  /  '+s.c.name,'暂停中',row('当前进度',Math.floor(progress(s)*100)+'%　'+timerText(s.t))+
    (s.team?'<p class="goalnote">'+short[s.sport]+'　·　'+missions[challenge(s)]+'</p>':'')+
    '<p>'+guide+(s.wing?'':'亮坡起跳，可接两种花式，自动落稳。')+'翼装按住'+(touch?'俯冲':'Shift')+'下潜，松开拉平。</p><p class="sub">'+race+'</p>',
    [button('继续滑行',resume,'primary'),button('重开',start),button('大厅',()=>lobby()),...(s.free?[button('雪山地图',openAtlas,'atlas-link')]:[]),button(camera==='near'?'远镜头':'近镜头',()=>{camera=camera==='near'?'wide':'near';resume()})])
 respond('ZAOCHANG_PAUSED',{paused:true})
}
function resume(){
 if(mode!=='paused')return
 phase('play');sound.init();sound.play(true);cursor=performance.now();respond('ZAOCHANG_PAUSED',{paused:false})
}
function closePanel(){
 if(mode==='atlas')backFromMap()
 else if(mode==='paused')resume()
 else if(mode==='ranking'&&['won','lost'].includes(openFrom))showResult()
 else lobby()
}
function listRows(items,net){
 const rows=items.slice(0,6).map((r,i)=>row((i+1<10?'0':'')+(i+1)+'　'+(net?'雪友 '+String(r.rider).replace(/[^0-9A-Z]/g,'').slice(0,5):'本机'),timerText(r.elapsed)+' · '+r.passed+' 门')).join('')
 return rows||'<p>本赛道还没有完赛记录。</p>'
}
async function rankings(){
 openFrom=mode
 const timeList=safeLoad(tableKey(),[])
 const base=s.c.name+' / '+outfits[aerial()?'wing':s.gear].name
 const matching=Array.isArray(timeList)?timeList.filter(r=>Number.isFinite(r?.elapsed)&&Number.isInteger(r?.passed)):[]
 sheet('ranking',base,'成绩榜',s.free?'<p>自由滑行不计时排名。切换到比赛赛道后，可以在这里挑战个人最佳。</p>':'<p>本机最佳成绩 · 同路线、同装备、同规则</p>'+listRows(matching,false),[button('返回',closePanel,'primary')])
 if(!server||s.free)return
 const current=uiEpoch
 try{
  const resp=await fetch('/api/ranking?key='+encodeURIComponent(s.route),{cache:'no-store'})
  if(!resp.ok)return
  const x=await resp.json()
  if(mode!=='ranking'||current!==uiEpoch||!x?.entries)return
  $('details').innerHTML='<p>本站计时榜 · 仅收录输入复演通过的成绩</p>'+listRows(x.entries,true)+(matching.length?'<p class="sub">本机最佳　'+timerText(matching[0].elapsed)+'</p>':'')
 }catch{}
}
function keepResult(){
 endAt=performance.now();s.fresh=false
 if(s.win&&!s.free){
   const record={elapsed:s.elapsed,passed:s.passed,style:s.style,cuts:s.cuts}
   const old=safeLoad(tableKey(),[])
   let arr=Array.isArray(old)?old.filter(r=>Number.isFinite(r?.elapsed)&&Number.isInteger(r?.passed)):[]
   arr.push(record);arr.sort((a,b)=>a.elapsed-b.elapsed||b.passed-a.passed)
   safeSave(tableKey(),arr.slice(0,8))
   if(!sessionBest||sessionBest.elapsed>s.elapsed){
     s.fresh=true;safeSave(scoreKey(),{...record,samples:s.samples})
   }
   if(server){
    let rider=String(safeLoad('alpine.rider',''))
    if(!/^[A-Z0-9]{5}$/.test(rider)){rider=Math.random().toString(36).slice(2,7).toUpperCase();safeSave('alpine.rider',rider)}
    const round=s
    round.sending=fetch('/api/ranking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rider,settings:s.cfg,commands:s.log})}).then(async r=>{
     if(!r.ok)return
     const reply=await r.json()
     if(s!==round||!reply.ok)return
     s.net=reply.rank
     if(mode==='won'&&$('netRank'))set('netRank','本站第 '+s.net+' 名 · 雪友 '+rider)
    }).catch(()=>{})
   }
 }
 respond('ZAOCHANG_END',{win:s.win,timeMs:round(s.elapsed*1000),score:s.style,passed:s.passed,course:s.c.id,ruleKey:s.route})
}
function showResult(){
 const caption=s.win?s.free?'自由滑行完成':s.fresh?'个人新纪录':s.finishReason:'再试一次'
 let body='<div class="big">'+timerText(s.elapsed)+'</div>'
 if(!s.win)body+='<p>'+s.finishReason+'。'+(s.c.id==='dash'?'进入旗门前减小转向，给雪板留出回正的距离。':'需通过 '+s.c.goal+' 个检查点。看上方方向提示，用短按修正线路。')+'</p>'
 if(!s.free)body+=row('实跑 / 加时',timerText(s.t)+'  +'+s.penalty.toFixed(2)+' s')
 body+=row('检查点 / 花式分',s.passed+' / '+s.c.gates.length+'　  '+s.style+' 分')
 if(s.free)body+=row('本局印记　·　累计打卡',stampCount(s.stamps)+' 枚　·　'+stampCount(keepsakes)+' / 5')
 if(s.wing||s.c.end>TAKE&&s.d>TAKE&&s.c.start<LAND)body+=row('穿环 / 完美动作',s.rings+' 次　 /　 '+s.perfect+' 次')
 if(s.trickCount)body+=row('完美落稳 / 摔倒',s.stomps+' 次　 /　 '+s.falls+' 次')
 if(s.win&&!s.free){
   const neat=!s.miss,stylish=s.style>=s.c.flair&&!s.falls
   const goals=[[true,'完赛'],[neat,neat?'全通过':'漏 '+s.miss+' 道'],[stylish,stylish?'花式达标':s.falls?'摔倒 '+s.falls+' 次':'花式差 '+Math.ceil(s.c.flair-s.style)+' 分']]
   body+='<div class="medals" aria-label="获得 '+s.stars+' 星">'+goals.map(([earned,k])=>'<span class="'+(earned?'lit':'')+'"><b>'+(earned?'★':'☆')+'</b> '+k+'</span>').join('')+'</div>'
 }
 if(s.team)body+=rallyPanel(s)
 if(s.win&&server&&!s.free)body+='<p id="netRank" class="sub">'+(s.net?'本站第 '+s.net+' 名':'成绩已保留在本机')+'</p>'
 sheet(s.win?'won':'lost',s.c.name+'　/　'+outfits[aerial()?'wing':s.gear].name,caption,body,
   [button('再来一局',start,'primary'),button('换赛道',setCourse),button('大厅',()=>lobby()),...(!s.free?[button('成绩榜',rankings)]:[button('雪山地图',openAtlas,'atlas-link')])])
}
const glyphs={
 snow:[['跳','M5 12l7-7 7 7M5 19l7-7 7 7'],['转体','M8 17C-1 15 1 6 12 6s13 9 2 11m3-5-4 5 5 3'],['空翻','M5 16a8 8 0 1 1 8 4M3 10l2 7 6-3']],
 wheels:[['兔跳','M3 20h18M4 14l8-9 8 9m-8-8v9'],['转车','M5 11a4 4 0 1 0 .1 0M19 11a4 4 0 1 0 .1 0M5 15l5-8 5 8h4l-4-11h-3'],['后空翻','M4 11a8 8 0 1 1 7 9M2 5l2 7 6-3']],
 wing:[['展翼','M2 6l10 5 10-5-4 9-6 3-6-3z'],['桶滚','M3 12h18M15 19a8 8 0 1 1 5-12M15 7h5V2'],['翻身','M4 15a8 8 0 0 1 14-8l2 3M4 14l2 3a8 8 0 0 0 14-8M14 10h6V4']]
}
function actionHUD(up){
 const nav=$('touch'),el=$('sprint')
 if(nav.dataset.gear!==s.sport){
   nav.dataset.gear=s.sport
   const group=s.wing?'wing':s.sport==='mtb'||s.sport==='bike'?'wheels':'snow'
   const labels=glyphs[group]
   for(const [i,id] of ['jump','spin','flip'].entries()){
     set(id+'Name',labels[i][0])
     $(id).querySelector('path').setAttribute('d',labels[i][1])
   }
   set('sprintName',s.wing?'俯冲':'冲刺')
 }
 const bright=s.air?canBoost(s):!s.wing&&up<=8
 $('jump').classList.toggle('ready',bright)
 $('spin').classList.toggle('dim',!canTrick(s,SPIN)||!!s.aero)
 $('flip').classList.toggle('dim',!canTrick(s,FLIP)||!!s.aero)
 el.classList.toggle('low',s.exhausted&&!s.wing)
 el.classList.toggle('boost',s.sprinting)
 $('energy').style.strokeDashoffset=String(100*(1-s.energy))
 set('sprintSub',s.wing?(s.sprinting?'松开拉平':'按住'):round(s.energy*100)+'%')
 set('drive',s.reset?'回正中':s.braking?'刹车':s.exhausted?'耗尽回充':s.sprinting?(s.wing?'俯冲中':'冲刺中'):s.wing?'滑翔':s.energy<1?'体力回充':s.air?'体力已满':'按住冲刺')
 $('hud').classList.toggle('boost',s.sprinting)
}
function hudSignal(){
 const g=s.next,up=waiting(s),remaining=s.c.end-s.d,side=desired(s)-s.x
 const kit=outfits[s.sport]
 const forkG=g?.two&&g.d===splits[fork(g.d)]?.d
 let label='对准旗门',sym='◆',dist=g?ceil(g.d-s.d):ceil(remaining)
 if(s.c.end>TAKE&&s.d<TAKE&&TAKE-s.d<=max(52,s.speed*2.55)){
   label='穿门换翼装';sym='✦';dist=ceil(TAKE-s.d)
 }else if(s.wing&&!s.c.flyingEnd&&LAND-s.d<46){
   label='准备落雪';sym='↘';dist=ceil(LAND-s.d)
 }else if(!g||remaining<18){
   label=s.c.flyingEnd?'空中冲线':'冲向终点';sym='⚑';dist=ceil(remaining)
 }else if(forkG){
   label=g.sign<0?'左抢秒　右稳行':'左低台　右高台';sym='↔'
 }else if(up<max(12,s.speed*.73)&&up<g.d-s.d&&!s.air){
   label=s.gear==='mtb'?'抬轮过台':s.gear==='bike'?'冲上跳台':'起跳准备';sym='↑';dist=ceil(up)
 }else if(abs(side)>g.width*(g.two?.348:.425)){
   label=side>0?'向右':'向左';sym=side>0?'→':'←'
 }else if(g.ring){
   label=s.depth>4.43?'松开拉平':'对准光环';sym=s.depth>4.43?'↑':'◎'
 }else if(g.two)label='走稳当前线'
 set('steer',sym);set('cue',label);set('away',dist+' m')
 let last=s.event
 const active=last&&last.until>s.t
 // An airborne gate can be crossed mid-spin. Keep the trick readable and
 // only add a compact miss cue. Counters and time penalties stay on screen.
 const left=s.air?(s.air.start+s.air.length-s.d)/s.speed:0
 const inFlight=s.air?((s.air.guard>s.tick?'落稳中':s.stunt.label)+'　'+left.toFixed(1)+' s'):''
 const msg=s.reset?s.bail?'BAIL!':'回到赛道':inFlight||(active?last.label:'')
 set('feed',s.aero?.move||(!s.air&&active&&['switch','take','touch'].includes(last.type)?'':msg))
 const tone=active&&!s.air?(last.result||(['miss','fall','scrape'].includes(last.type)?'bad':'')):''
 if($('feed').dataset.tone!==tone)$('feed').dataset.tone=tone
 actionHUD(up)
 if(s.free)set('swap',s.swapTo?'落地换'+(s.swapTo==='mtb'?'山地车':s.swapTo==='bike'?'摩托':outfits[s.swapTo].name):'换装备')
 if($('jump').dataset.k!==s.sport){
    $('jump').dataset.k=s.sport;$('sportLabel').previousElementSibling.querySelector('use').setAttribute('href','#i-'+s.sport)
    set('sportLabel',kit.name)
    if(mode==='play')respond('ALPINE_SPORT',{sport:s.sport})
 }
 let notice='',sub=''
 const part=s.cuts.at(-1),age=s.t-(part?.time??0)
 if(part&&age<1.8){
   notice=['雪顶出发','深入林海','飞跃公园','翼装展开',outfits[s.gear].name+'落雪'][s.zone]
   const old=sessionBest?.cuts?.find(a=>a?.zone===part.zone)
   const diff=old?part.adjusted-old.adjusted:0
   sub=Number.isFinite(old?.adjusted)?'与最佳 '+(diff>=0?'+':'')+diff.toFixed(2)+' s':'分段点 '+timerText(part.time)
 }else if(remaining<100&&remaining>max(60,100-s.speed*1.3)&&s.c.length>150){
   notice='最后 100 米';sub=s.c.flyingEnd?'从光环中穿过':'穿过终点门'
 }
 set('transition',notice);set('verse',sub)
 let guide=''
 if(s.wing&&s.d<TAKE+115)guide=touch?'左右穿环　按住俯冲　松开拉平':'左右穿环　按住 Shift 俯冲　松开拉平'
 else if(s.air){
   if(canTrick(s,SPIN)||canTrick(s,FLIP))guide=s.air.used?'再点另一招 · 双招加分':touch?'点转体或空翻　自动落稳':'J 转体　K 空翻　自动落稳'
 }else if(up<24)guide=up<=8?'亮坡 · 点跳或花式飞得更高':'前方亮坡 · 可接两招'
 else if(s.t<2.65)guide=touch?'左右拖动　下拉刹车　点花式直接起跳':'A / D 转向　S 刹车　空格跳　J / K 花式　Shift 冲刺'
 set('how',guide)
}
function updateHUD(){
 if(s.done)return
 const pct=progress(s)
 set('timer',timerText(s.t));set('lap',s.c.name)
 set('penalty',s.penalty?'+'+s.penalty.toFixed(2):'')
 $('progressbar').firstElementChild.style.width=pct*100+'%';$('progressbar').lastElementChild.style.left=pct*100+'%'
 $('sections').lastChild.textContent=names[s.zone]+'　·　'+ceil(s.c.end-s.d)+' m'
 set('count',s.passed+'/'+s.c.gates.length);set('gateText',aerial()?'穿环':'通过');set('stylePts',String(s.style))
 set('needed',s.free?(s.stamps&(1<<s.zone)?'✓ 已打卡 · '+stampCount(keepsakes)+'/5':goals[s.zone]):s.c.id==='dash'?'漏门 '+s.miss+' / 4':s.passed>=s.c.goal?'已达标，冲向终点':s.passed+s.c.gates.length-s.index<s.c.goal?'本局未达标':'还需 '+(s.c.goal-s.passed)+(aerial()?' 环':' 道'))
 set('km',String(speedKmh(s)))
 document.querySelector('.ticks i').style.width=clamp(s.speed/48)*100+'%'
 set('surface',s.air?'腾空':({hardpack:'硬雪',powder:'粉雪',gravel:'碎石',air:'飞行'})[s.surface])
 set('combo','×'+s.combo)
 hudSignal();rallyHUD()
}
function bindInput(){
 // Short, tapered streaks fan out from the vanishing point at the edges.
 for(let i=0;i<38;i++){
   const ray=document.createElement('i')
   ray.style.cssText='--angle:'+((i%2?180:0)+((i*37)%85-42))+'deg;--delay:-'+i*.083+'s;--period:'+(330+i%5*62)+'ms'
   $('rush').append(ray)
 }

 on($('start'),'pointerdown',()=>{if(!quiet&&mode==='lobby')sound.init()})
 on($('start'),'click',e=>{if(mode==='lobby'&&(!e.detail||arm.get($('start'))===uiEpoch))start()})
 on($('garage'),'click',e=>{
  const b=e.target.closest('[data-sport]');if(!b||b.disabled||mode!=='lobby')return
  lobby({sport:b.dataset.sport})
 })
 on($('music'),'click',()=>{musicOn=!musicOn;safeSave('alpine.musicOff',!musicOn);refreshMusic()})
 on($('atlas'),'click',openAtlas)
 on($('pause'),'click',pause);on($('rank'),'click',rankings)
 on($('sun'),'click',()=>lobby({scene:cfg.scene==='blue'?'sunset':'blue'}))
 on($('mute'),'click',()=>{quiet=!quiet;safeSave('alpine.audioOff',quiet);refreshSound();if(!quiet&&mode==='play')sound.init();$('mute').blur()})
 on($('wide'),'click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{tell('可使用浏览器的全屏功能')}})
 if(!document.fullscreenEnabled)$('wide').hidden=true
 on($('courseBtn'),'click',setCourse);on($('close'),'click',closePanel)
 const cycle=()=>{
  if(!s.free||mode!=='play')return
  const next=freeGear[(freeGear.indexOf(s.swapTo||s.gear)+1)%freeGear.length]
  if(selectGear(s,next)&&!s.air&&!s.wing)sound.event({type:'swap'},s)
  if(s.air||s.wing)tell(s.swapTo?'落雪后换成'+outfits[s.swapTo].name:'已取消换装',1.04)
 }
 on($('swap'),'click',cycle)
 on(document,'visibilitychange',()=>{if(document.hidden)pause()})
 on(window,'blur',resetInput)
 const rotate=()=>{resetInput();view?.resize()}
 on(window,'orientationchange',rotate)
 if(window.screen?.orientation?.addEventListener)on(window.screen.orientation,'change',rotate)
 const layout=matchMedia('(orientation:portrait)')
 if(layout.addEventListener)on(layout,'change',rotate)
 on(document,'fullscreenchange',()=>{view?.resize();$('wide').title=document.fullscreenElement?'退出全屏':'全屏'})
 on(window,'keydown',e=>{
   if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey)return
   if(!e.repeat&&e.code==='KeyM'&&(mode==='lobby'||mode==='atlas'||s.free&&['play','won','paused'].includes(mode))){if(mode==='atlas')backFromMap();else openAtlas();return}
   if(e.key==='Escape'||e.code==='KeyP'){
     if(!e.repeat){if(mode==='play')pause();else if(panelStates.has(mode))closePanel()}
     return
   }
   if(e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible')&&['Enter','Space'].includes(e.code))return
   if(['Space','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Enter'].includes(e.code))e.preventDefault()
   if(e.code==='Enter'&&!e.repeat){
     if(mode==='lobby')start()
     else if(mode==='paused')resume()
     else if(['won','lost'].includes(mode)&&performance.now()-endAt>530)start()
     return
   }
   if(mode==='lobby'&&!e.repeat){
    if(['ArrowLeft','ArrowRight'].includes(e.code)&&!aerial()){
     const list=s.free?freeGear:raceGear;lobby({sport:list[(list.indexOf(s.gear)+(e.code==='ArrowLeft'?list.length-1:1))%list.length]})
    }
    if(['ArrowUp','ArrowDown'].includes(e.code)){const a=Object.keys(courses);lobby({course:a[(a.indexOf(s.c.id)+(e.code==='ArrowUp'?a.length-1:1))%a.length]})}
    return
   }
   if(mode!=='play')return
   if(!e.repeat&&e.code==='KeyQ')cycle()
   if(!e.repeat&&e.code==='KeyH'&&s.free){s.raceFlags=!s.raceFlags;tell(s.raceFlags?'赛门旗开启':'雪道标杆开启');return}
   if(!e.repeat&&e.code==='KeyV'){tell(view.toggleMotion()?'动感镜头开启':'舒适镜头开启');return}
   if(!e.repeat&&e.code==='KeyC')camera=camera==='wide'?'near':'wide'
   if(!e.repeat&&taps[e.code])pendingTaps.push(taps[e.code])
   keys.add(e.code)
 })
 on(window,'keyup',e=>keys.delete(e.code))
 const touchables=[$('world'),...$('touch').querySelectorAll('button')]
 function move(p,e){
   if(p.id!=='world')return
   const dx=e.clientX-p.x,dy=e.clientY-p.y
   Object.assign(p,drag(dx,dy,p.brake))
   $('knob').style.transform='translate('+clamp(dx,-44,44)+'px,'+(p.brake?12*p.brake:0)+'px)'
   $('rail').classList.toggle('brake',!!p.brake)
 }
 for(const el of touchables){
   on(el,'pointerdown',e=>{
    if(mode!=='play'||e.button!==0||[...pointers.values()].some(p=>p.node===el))return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    const p={node:el,id:el.id,x:e.clientX,y:e.clientY}
    pointers.set(e.pointerId,p)
    if(p.id==='world'){
      const rail=$('rail')
      rail.hidden=false;rail.style.left=p.x+'px';rail.style.top=p.y+'px'
      move(p,e)
    }else{
      if(taps[p.id])pendingTaps.push(taps[p.id])
      el.classList.add('on')
    }
   })
   on(el,'pointermove',e=>{
     const p=pointers.get(e.pointerId)
     if(p&&mode==='play')move(p,e)
   })
   for(const type of ['pointerup','pointercancel','lostpointercapture'])on(el,type,e=>{
     const p=pointers.get(e.pointerId)
     if(!p)return
     pointers.delete(e.pointerId);p.node.classList.remove('on')
     if(p.id==='world')$('rail').hidden=true
   })
 }
}
function frame(now){
 if(dead)return
 const actionFrame=mode==='play'||mode==='coast'
 if(now<cursor||actionFrame&&now<nextFrame-.82){job=requestAnimationFrame(frame);return}
 if(actionFrame){
   // A high-refresh touch display should not pay to re-render identical poses.
   const interval=1000/(touch?60:120)
   nextFrame=(Math.abs(nextFrame-now)>interval?now:nextFrame)+interval
 }
 const delta=clamp((now-cursor)*.001,.0001,.167);cursor=now
 if(tipUntil&&now>tipUntil){$('note').textContent='';tipUntil=0}
 if(!document.hidden&&view){
  if(mode==='lobby'||mode==='routes'||mode==='ranking'&&openFrom==='lobby'){
    if(now-clock>(touch?32:21)){view.frame(s,clamp((now-clock)*.001,dt,.1),'lobby');clock=now}
  }else if(mode==='play'){
   acc+=delta
   while(acc>=dt&&!s.done){
     const [v,a]=readControls(keys,pointers,pendingTaps.shift())
     step(s,v,a)
     for(const e of s.events){
       sound.event(e,s)
       if(e.type==='stamp'&&s.free&&!(keepsakes&(1<<e.zone))){
          keepsakes|=1<<e.zone;safeSave('alpine.stamps',keepsakes)
          tell(keepsakes===31?'五站集齐　·　全山达成':names[e.zone]+'　·　打卡成功',1.2)
       }
     }
     acc-=dt
   }
   sound.update(s);updateHUD();view.frame(s,delta,'play',camera)
   if(s.done){
     keepResult();resetInput();uiEpoch++
     mode='coast';document.body.dataset.state='coast';$('global').hidden=true
     sound.event({type:'finish'},s)
   }
  }else if(mode==='coast'){
    view.frame(s,delta,s.win?'won':'lost',camera)
    if(now-endAt>1980){$('global').hidden=false;showResult()}
  }
 }
 job=requestAnimationFrame(frame)
}
function applyRules(data,id){
 try{
  if(!data||typeof data!=='object')throw Error('空配置')
  if(data.audio){quiet=!!data.audio.muted;refreshSound();return}
  const next=configure(data,cfg)
  const pending=Object.keys(next).filter(k=>next[k]!==s.cfg[k])
  cfg=next
  if(mode==='lobby')lobby()
  respond('ZAOCHANG_RULES_CHANGED',{requestSeq:id,rules:s.cfg,pendingRestartKeys:mode==='lobby'?[]:pending,nextRules:cfg})
 }catch{respond('ZAOCHANG_RULES_REJECTED',{requestSeq:id})}
}
function destroy(){
 if(dead)return
 dead=true;cancelAnimationFrame(job);events.abort();resetInput();sound.dispose();view?.dispose();view=null;phase('disposed')
 respond('ZAOCHANG_DISPOSED')
}
const host=(()=>{try{const ref=document.referrer&&new URL(document.referrer);return ref&&/^https?:$/.test(ref.protocol)?ref.origin:''}catch{return ''}})()
function bridge(e){
 if(!isHost||e.source!==parent||host&&host!=='null'&&host!==e.origin)return
 const m=e.data
 if(!m||typeof m!=='object')return
 if(m.type==='ZAOCHANG_DISPOSE'){destroy();return}
 if(!ready)return
 if(m.type==='ZAOCHANG_HELLO'||m.type==='ZAOCHANG_PING')respond('ZAOCHANG_READY',{rules:s.cfg})
 if(m.type==='ZAOCHANG_APPLY_RULES'&&Number.isSafeInteger(m.requestSeq)&&m.requestSeq>seq){
    seq=m.requestSeq;applyRules(m.rules??m.payload,seq)
 }
 if(m.type==='ZAOCHANG_PAUSE'){m.paused!==false?pause():resume()}
 if(m.type==='ZAOCHANG_RESUME')resume()
 if(m.type==='ZAOCHANG_RESTART')start()
}
let boot
async function mount(){
 bindInput();on(window,'message',bridge);on(window,'pagehide',e=>{if(!e.persisted)destroy();else pause()})
 refreshSound();refreshMusic()
 $('retry').onclick=()=>location.reload()
 if(document.fonts)document.fonts.load('bold 18px Inter').catch(()=>{})
 if(canServe&&!window.ALPINE_PACKED)fetch('./',{method:'HEAD'}).then(r=>{server=r.headers.get('X-Alpine-Ranking')==='local-v1'}).catch(()=>{})
 try{
   if(!window.gameConfig&&!window.ALPINE_PACKED){
     const r=await fetch('./game_config.json')
     if(!r.ok)throw Error('游戏配置缺失')
     cfg=configure(qs,configure(await r.json()))
     if(dead)return
   }
   view=await createView($('world'))
   if(dead){view.dispose();return}
   ready=true;$('start').disabled=false
   lobby()
   job=requestAnimationFrame(frame)
 }catch(e){if(dead)return;phase('error');set('status','无法载入三维场景，请检查浏览器的硬件加速或用离线版打开。');$('retry').hidden=false;console.error(e)}
}
window.run=function run(kind='play'){
 if(dead)throw Error('当前页面已释放')
 if(window.gameConfig)cfg=window.ALPINE_EMBED?configure(window.gameConfig):configure(qs,configure(window.gameConfig))
 if(!boot)boot=mount()
 else if(ready)lobby()
 const api={destroy,pause,resume,stats:()=>view?.stats,ready:boot}
 // The container can dispose synchronously even before image decode completes.
 // Awaiting run() is also supported for a controller waiting for readiness.
 return Object.assign(boot.then(()=>api),api)
}
window.destroy=destroy
if(!window.ALPINE_EMBED)window.run('play')
