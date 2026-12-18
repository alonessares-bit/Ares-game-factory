import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {configure,courseFor,stampKey,baseConfig,centre,terrain,TAKE,LAND,END,sections,clamp} from '../game/src/course.js'
import {enter,step,currentY,waiting,desired,progress,wheel,selectGear,runReplay} from '../game/src/rules.js'
import {teamRun} from './ride.mjs'
import {airTime,canTrick} from '../game/src/rules.js'
import {JUMP,SPRINT,SPIN,FLIP,BRAKE,drag,readControls,validMask,pressure,taps} from '../game/src/controls.js'
const stunt=s=>!s.air&&waiting(s)<=5?SPIN:0
const sports=['ski','board','bike']
const guide=(s,hard=true)=>clamp(((s.next?.two?(hard?s.next.high:s.next.low):desired(s))-s.x-s.v*.075)*.65,-1,1)
const run=(cfg={},opts={})=>{
 const s=enter(cfg),events=[],gears=new Set(),safe=[]
 while(!s.done&&s.tick<11500){
  opts.before?.(s)
  const ax=opts.aim?opts.aim(s):guide(s,opts.hard??true)
  const action=opts.action?opts.action(s):stunt(s)
  step(s,ax,action)
  if(s.wing)safe.push(currentY(s)-terrain(centre(s.d)+s.x,s.d))
  gears.add(s.sport);events.push(...s.events)
  opts.check?.(s)
 }
 assert.ok(s.done,'finite course')
 return {s,gears:[...gears],events,safe}
}
test('the shipped configuration and independent simulation use the same defaults',()=>{
 const cfg=JSON.parse(readFileSync(new URL('../game/game_config.json',import.meta.url),'utf8'))
 assert.deepEqual(configure(cfg),cfg)
 assert.deepEqual(Object.keys(cfg).sort(),Object.keys(baseConfig).sort())
 assert.ok(sports.includes(cfg.sport))
 for(const data of [[],null,{speed:37},{gateWidth:5},{speed:21.3},{target:'12'},{scene:'test'},{course:'toString'},{sport:'wing'},{extra:2}])assert.throws(()=>configure(data))
 assert.equal(stampKey(cfg),stampKey({...cfg,scene:cfg.scene==='blue'?'sunset':'blue'}))
})
for(const sport of sports)test(sport+' — the five sectors, both forks, 8 jumps, 7 rings and the return to snow',()=>{
 const history=[]
 let before=0
 const {s,gears,events,safe}=run({sport},{check(s){
    assert.ok(s.d>before,'race always moves downhill');before=s.d
    if(history.at(-1)!==s.sport)history.push(s.sport)
 }})
 assert.deepEqual(gears,[sport,'wing'])
 assert.deepEqual(history,[sport,'wing',sport])
 assert.ok(s.win&&s.stars===3&&s.t>=65&&s.t<=75,'full route duration')
 assert.equal(s.passed,36);assert.equal(s.miss,0);assert.equal(s.penalty,0)
 assert.equal(s.rings,7);assert.equal(s.trickCount,8);assert.equal(s.cuts.length,5)
 assert.deepEqual(s.cuts.map(e=>e.zone),[0,1,2,3,4])
 assert.deepEqual(s.branches,[1,1]);assert.equal(s.high,6)
 assert.ok(events.find(e=>e.type==='jump')?.at<5)
 assert.ok(Math.min(...safe)>=-.0001&&Math.max(...safe)>60)
 assert.equal(s.d,END);assert.equal(progress(s),1);assert.equal(s.next,null)
 assert.ok(s.samples.every(row=>row.length===12&&row.every(Number.isSafeInteger)))
 const frozen=JSON.stringify([s.x,s.tick,s.passed,s.style,s.elapsed,s.log])
 step(s,1,true)
 assert.equal(JSON.stringify([s.x,s.tick,s.passed,s.style,s.elapsed,s.log]),frozen)
 const echo=runReplay(s.cfg,s.log)
 assert.equal(echo.elapsed,s.elapsed);assert.equal(echo.style,s.style);assert.deepEqual(echo.samples,s.samples)
})
test('lower and upper lines yield actual differences in trick height, boost and time',()=>{
 const go=hard=>{
   let rise=0
   const {s}=run({sport:'board'},{hard,check(r){if(r.air?.lip===895)rise=r.air.rise}})
   return {s,rise}
 }
 const a=go(true),b=go(false)
 assert.deepEqual(b.s.branches,[0,0])
 assert.equal(b.s.high,0);assert.ok(b.s.win&&a.s.win)
 assert.ok(a.s.style>b.s.style&&a.rise>b.rise+1.5)
 assert.ok(a.s.elapsed<b.s.elapsed)
})
test('short assault keeps four misses as the hard stop and offers immediate restart',()=>{
 const a=run({course:'dash'},{aim:()=>0}).s
 assert.equal(a.miss,4);assert.ok(!a.win&&a.d<a.c.end)
 const b=enter(a.cfg);assert.deepEqual([b.x,b.t,b.miss,b.penalty,b.passed,b.done],[0,0,0,0,0,false])
 for(const target of [4,9,12,20,24]){
   const c=courseFor(configure({course:'dash',target}))
   assert.equal(c.gates.length,target)
   assert.ok(c.gates.at(-1).d<=c.end-10)
   assert.equal(c.jumps.some(d=>d>=c.end),false)
 }
})
test('a neutral start gets the first park gate but coasting cannot win the stock timed events',()=>{
 for(const course of ['summit','glide','skyline','dash']){
   const {s}=run({course},{aim:()=>0,action:()=>false})
   assert.equal(s.win,false,course)
   if(course==='skyline'){
     const b=enter({course})
     while(!b.index)step(b)
     assert.equal(b.passed,1);assert.equal(b.penalty,0);assert.ok(b.t>=1.3)
   }
 }
})
test('holding the throttle cannot dive through the start lip, direct air finish stays airborne',()=>{
 for(const course of ['summit','skyline','glide']){
   const {s,safe}=run({course,sport:'bike'},{action:s=>s.d<TAKE+60||s.d>LAND-75?SPRINT:0})
   assert.ok(Math.min(...safe)>=0,course)
   assert.equal(s.wing,course!=='summit')
   assert.equal(s.c.flyingEnd,course!=='summit')
   assert.ok(s.rings>=4)
 }
})
test('edge scrape, reset and recovery have distinct signals and a bounded duration',()=>{
 const s=enter(),e=[]
 for(let i=0;i<120&&!s.reset;i++){step(s,1);e.push(...s.events)}
 assert.equal(s.skids,1);assert.equal(s.falls,1);assert.equal(s.penalty,1.25)
 const at=s.t
 while(s.reset&&s.t<at+2)step(s,0)
 assert.ok(s.t-at<.77&&Math.abs(s.x)<.2)
 assert.ok(e.some(x=>x.type==='scrape')&&e.some(x=>x.type==='fall'))
})
// Free rides can switch gear and start mid-course, so they cannot use ranked validation.
function checkFreeRide(run){
 const r=enter(run.cfg,run.c.drop)
 let cmd=0,change=0,axis=0,button=0
 while(!r.done&&r.tick<run.tick){
   const m=run.log[cmd]
   if(m&&m[0]===r.tick+1){axis=m[1]/100;button=m[2];cmd++}
   while(run.changes[change]?.[0]===r.tick)selectGear(r,run.changes[change++][1])
   step(r,axis,button,false)
 }
 assert.equal(r.done,true)
 assert.equal(r.sport,run.sport)
 assert.equal(r.stamps,run.stamps)
 assert.deepEqual(r.samples,run.samples)
 assert.deepEqual(r.changes,run.changes)
}
test('free ride swaps are ground-only and the replay preserves the actual equipment',()=>{
 const swaps=new Set([45,420,787])
 const {s}=run({course:'free'},{before(r){
   if(swaps.has(r.tick))assert.equal(wheel(r,['board','bike','ski'][r.changes.length]),true)
   if(r.air||r.wing)assert.equal(wheel(r,r.gear==='board'?'ski':'board'),false)
 }})
 assert.equal(s.changes.length,3);assert.ok(s.win)
 assert.throws(()=>runReplay(s.cfg,s.log))
 checkFreeRide(s)
})
test('ranked validation rejects incomplete inputs and reproduces the exact personal best',()=>{
 for(const course of ['summit','skyline','glide','dash']){
   const {s}=run({course})
   const before=JSON.stringify(s),verified=runReplay(s.cfg,s.log)
   assert.equal(JSON.stringify(s),before)
   assert.equal(verified.tick,s.tick)
   assert.equal(verified.elapsed,s.elapsed)
   assert.equal(verified.style,s.style)
   assert.deepEqual(verified.samples,s.samples)
   for(const log of [[],[[2,101,1]],[[1,0,0],[1,0,0]],[[1,0,128]],[[1,1.1,0]],s.log.concat([[s.tick+300,0,1]])])assert.throws(()=>runReplay(s.cfg,log))
 }
})

test('a requested switch waits for contact through both jumps and the ice gap',()=>{
 let jump=false,dive=false
 const {s}=run({course:'free'},{before(s){
   if(s.air&&!jump){
    assert.ok(selectGear(s,'board'));jump=true
    assert.equal(s.sport,'ski');assert.equal(s.swapTo,'board')
   }
   if(s.wing&&!dive){
    assert.equal(s.gear,'board');assert.ok(selectGear(s,'bike'));dive=true
    assert.equal(s.sport,'wing');assert.equal(s.swapTo,'bike')
   }
 }})
 assert.equal(s.sport,'bike');assert.equal(s.swapTo,null)
 assert.equal(s.changes.length,2);checkFreeRide(s)
 const r=enter({course:'free'})
 while(!r.air)step(r)
 for(const next of ['board','bike','ski'])assert.ok(selectGear(r,next))
 assert.equal(r.swapTo,null)
 assert.equal(selectGear(enter(),'bike'),false)
})

test('free-ride trailheads use the same five sections and award only actual skill stamps',()=>{
 for(const sport of sports)for(let from=0;from<5;from++){
  const s=enter({course:'free',sport},from),hits=[]
  assert.equal(s.stamps,0);assert.equal(s.d,sections[from])
  assert.equal(s.zone,from);assert.equal(s.wing,from===3)
  assert.ok(s.c.gates.every(g=>g.d>s.d))
  while(!s.done&&s.tick<9200){
    step(s,s.air&&s.zone===0?0:guide(s),stunt(s))
    for(const e of s.events)if(e.type==='stamp')hits.push(e.zone)
  }
  assert.equal(s.win,true)
  assert.deepEqual(hits,[0,1,2,3,4].slice(from))
  assert.equal(s.stamps,32-(1<<from))
  checkFreeRide(s)
  assert.throws(()=>runReplay(s.cfg,s.log))
 }
})
test('ranked races can never enter at a later trailhead or earn free-ride stamps',()=>{
 for(const course of ['summit','dash','glide','skyline']){
  assert.throws(()=>enter({course},1))
  assert.equal(run({course}).s.stamps,0)
 }
 for(const n of [-1,5,1.5,'1',null])assert.throws(()=>enter({course:'free'},n))
 const r=enter({course:'free'},3)
 while(!r.done&&r.tick<3500)step(r)
 assert.equal(r.stamps&8,0,'the ring challenge needs three consecutive passes')
})


for(const lead of sports)test('连续四项与单人重新出发 · '+lead,()=>{
 for(const scene of ['sunset','blue']){
   const r=teamRun({sport:lead,scene})
   assert.equal(r.sport,lead)
   assert.equal(r.team[0],lead)
   assert.deepEqual([...new Set(r.team)].sort(),lead==='bike'?['bike','board','ski','wing']:['board','mtb','ski','wing'])
   assert.equal(r.passed,36)
   assert(r.win&&r.t>=65&&r.t<=75&&r.marks===31)
   const replay=runReplay(r.cfg,r.log)
   assert.equal(replay.passed,36)
   assert.equal(replay.style,r.style)
   const idle=enter(r.cfg)
   while(!idle.done)step(idle)
   assert(!idle.win&&idle.passed===19)
   const fresh=enter(r.cfg)
   assert.equal(fresh.tick,0)
   assert.equal(fresh.style,0)
   assert.equal(fresh.sport,lead)
   assert.deepEqual(fresh.samples,[])
   assert.deepEqual(fresh.log,[])
 }
})

test('用自定赛制完赛和重开后，速度、光照、门宽、出发装备都不退回默认值',()=>{
 for(const sport of sports)for(const scene of ['sunset','blue'])for(const [speed,gateWidth] of [[12,6],[18,13],[28,7],[36,16]]){
   const input=configure({course:'tour',sport,speed,gateWidth,scene,target:9})
   const run=teamRun(input)
   assert.deepEqual(run.cfg,input)
   assert(run.win&&run.tick<12000)
   assert.deepEqual(enter(run.cfg).cfg,input)
   assert.deepEqual(runReplay(input,run.log).samples,run.samples)
 }
})

import {speedKmh} from '../game/src/rules.js'
import {surfaceAt,slopeAt} from '../game/src/course.js'
import {layers,feedback} from '../game/audio.js'

function atLip(){
 const s=enter({course:'tour'})
 while(waiting(s)>7)step(s)
 return s
}
function settle(s,mask=0){
 const start=s.tick
 while(s.air&&s.tick-start<105)step(s,0,mask)
 assert(!s.air)
}
test('no idle or pure jump award, even on a highlighted lip',()=>{
 for(const mask of [0,JUMP]){
   const s=atLip()
   while(!s.air)step(s,0,mask)
   assert.equal(s.air.big,!!mask)
   settle(s)
   assert.equal(s.lastLanding.result,'normal')
   assert.deepEqual([s.stomps,s.style,s.combo],[0,0,1])
 }
})
test('a tap launches this tick on flat ground, downhill and gravel; holding never repeats',()=>{
 for(const config of [{},{sport:'board'},{course:'free',sport:'mtb'}]){
   const s=enter(config)
   step(s,.2,JUMP)
   assert(s.air&&!s.air.big&&s.d<1&&currentY(s)>terrain(centre(s.d)+s.x,s.d))
   settle(s,JUMP)
   assert(Math.abs(s.t-.9)<.02)
   step(s,0,JUMP);assert(!s.air)
   step(s);step(s,0,JUMP);assert(s.air)
   settle(s);step(s,0,JUMP);assert(s.air)
 }
})
test('ground trick buttons instantly launch a full rotation, grab and automatic landing',()=>{
 for(const move of [SPIN,FLIP]){
   const s=enter()
   step(s,0,move)
   assert.equal(s.air.active,move)
   let peak=0,grab=false
   while(s.air){
     step(s,0,move)
     peak=Math.max(peak,s.air?.[move===SPIN?'spin':'flip']||0)
     if(s.events.some(e=>e.type==='grab'))grab=true
   }
   assert(grab&&peak>6.2&&s.style>0)
   assert.equal(s.lastLanding.result,'normal')
   step(s,0,move);assert(!s.air)
 }
})
test('a second tap 0.3 seconds into a small jump fits without stealing the last 0.2 seconds',()=>{
 const s=enter()
 step(s,0,JUMP)
 for(let i=1;i<18;i++)step(s)
 step(s,0,SPIN)
 assert.equal(s.air.active,SPIN)
 assert(s.air.until<=44)
 settle(s)
 assert.equal(s.style,220)
})
test('a short jump clears convex snow, carrying any remaining height into wingsuit deployment',()=>{
 for(const d of [70,1095]){
   const s=enter({course:'tour'})
   while(s.d<d)step(s)
   step(s,0,JUMP)
   while(s.air){
     const y=currentY(s)
     assert(y>terrain(centre(s.d)+s.x,s.d))
     step(s)
     if(s.wing)assert(Math.abs(y-currentY(s))<.4)
   }
 }
})
test('early ollie crossing a lip never retriggers it; late boost extends the existing flight once',()=>{
 const early=enter()
 while(waiting(early)>10)step(early)
 step(early,0,JUMP)
 assert(!early.air.big);settle(early);step(early)
 assert.equal(early.lip,1);assert(!early.air)
 for(const delay of [5,8]){
   const s=atLip()
   while(!s.air)step(s)
   const start=s.tick
   while(s.tick<start+delay-1)step(s)
   const y=currentY(s)
   step(s,0,JUMP)
   assert.equal(s.air.big,delay===5)
   assert(Math.abs(currentY(s)-y)<.3)
   const length=s.air.length
   step(s);step(s,0,JUMP);assert.equal(s.air.length,length)
   settle(s)
   assert(Math.abs((s.tick-start)/60-(delay===5?1.6:.9))<.03)
 }
})
test('two distinct moves on a big jump, STOMP x2 and exact +25% in addition to airborne refill',()=>{
 const s=atLip()
 step(s,0,SPIN);assert(s.air.big)
 step(s);step(s,0,SPIN);assert.equal(s.air.queued,0)
 step(s,0,FLIP);assert.equal(s.air.queued,FLIP)
 while(airTime(s)<.98)step(s)
 assert(!s.air.active&&!s.air.queued)
 s.energy=.12
 const tick=s.tick
 settle(s,SPRINT)
 assert(Math.abs(s.energy-(.12+.54*(s.tick-tick)/60+.25))<1e-9)
 assert.equal(s.lastLanding.result,'stomp')
 assert.equal(s.style,2*(220+250));assert.equal(s.combo,1.5)
 assert.equal(teamRun({sport:'ski'}).combo,3)
})
test('late inputs wobble without cancelling the first trick, only hard crashes bail',()=>{
 const s=atLip()
 step(s,0,JUMP);step(s,0,FLIP)
 while(airTime(s)<.81)step(s)
 assert(!canTrick(s,SPIN))
 step(s,0,SPIN);assert(s.air.guard>s.tick&&s.air.used===FLIP)
 settle(s)
 assert.equal(s.lastLanding.result,'stomp')
 assert.equal(s.style,500);assert(!s.falls)
 while(!s.reset)step(s,1)
 assert(s.bail>0&&s.falls===1)
 const at=s.t
 while(s.reset)step(s)
 assert(s.t-at>.70&&s.t-at<.8&&!s.bail)
})
test('wing buttons change posture only, never the ring trajectory',()=>{
 const a=enter({course:'glide'}),b=enter({course:'glide'})
 for(const mask of [JUMP,SPIN,FLIP])for(let i=0;i<48;i++){
   step(a,.02,SPRINT|(i?0:mask));step(b,.02,SPRINT)
   if(i===1)assert(a.aero)
   assert.deepEqual([a.d,a.x,currentY(a),a.speed,a.depth],[b.d,b.x,currentY(b),b.speed,b.depth])
 }
})
test('solo relay changes surface and gear at the same four gates without moving the rider',()=>{
 const s=enter({course:'tour'}),seen=[]
 assert.deepEqual(s.team,['ski','mtb','board','wing','ski'])
 while(!s.done){
   const speed=s.speed,x=s.x
   step(s,guide(s))
   if(s.events.some(e=>e.type==='swap')){
     assert(Math.abs(s.speed-speed)<.75&&Math.abs(s.x-x)<.6)
     seen.push([Math.floor(s.d),s.sport,s.surface])
   }
 }
 assert.deepEqual(seen,[[308,'mtb','gravel'],[704,'board','hardpack'],[1100,'wing','air'],[1496,'ski','hardpack']])
 assert.equal(run({course:'summit'}).events.filter(e=>e.type==='swap').length,2)
 for(const name of ['game','squad','chase'])assert.doesNotMatch(readFileSync(new URL('../game/'+name+'.js',import.meta.url),'utf8'),/competitor\(|racePose\(|电脑赛|local_bots|Rivals/)
 const free=enter({course:'free',sport:'mtb'})
 assert.equal(surfaceAt(free),'gravel')
 wheel(free,'ski');assert.equal(free.surface,'hardpack')
})
test('surface resistance, steering grip, braking, slope gravity and forward speed share the course line',()=>{
 const fresh=(x,d=0)=>Object.assign(enter(),{x,d})
 const slow=fresh(8),ice=fresh(0),brake=fresh(0)
 for(let i=0;i<36;i++){step(slow);step(ice);step(brake,0,BRAKE)}
 assert(slow.surface==='powder'&&slow.speed<ice.speed*.9&&brake.speed<slow.speed*.65)
 assert.equal(speedKmh({speed:22,v:24}),79)
 const steep=fresh(0,87),lip=fresh(0,82)
 steep.lip=1
 step(steep);step(lip)
 assert.equal(steep.slope,slopeAt(87,0))
 assert(steep.slope>lip.slope&&steep.speed>lip.speed)
 const dirt=enter({course:'free',sport:'mtb'})
 step(dirt);assert(dirt.grip<ice.grip)
})
test('sprint recharges immediately when released or airborne, exhausted holds restart automatically',()=>{
 const s=enter()
 step(s,0,SPRINT);const e=s.energy
 step(s);assert(s.energy>e)
 for(let i=0;i<48;i++)step(s,0,SPRINT)
 const low=s.energy
 step(s,0,JUMP|SPRINT)
 assert(!s.sprinting&&s.energy>low)
 settle(s,SPRINT);step(s,0,SPRINT);assert(s.sprinting)
 const r=enter({speed:12})
 while(!r.exhausted&&r.tick<300)step(r,0,SPRINT)
 assert(r.exhausted&&!r.sprinting&&r.energy===0)
 step(r,0,SPRINT);assert(r.energy>0)
 for(let i=0;i<50;i++)step(r,0,SPRINT)
 assert(r.sprinting&&!r.exhausted)
 const wing=enter({course:'glide'})
 for(let i=0;i<90;i++)step(wing,0,SPRINT)
 assert.equal(wing.energy,1);assert(wing.depth>4)
})
test('sprint held through each exchange carries without a second press',()=>{
 const s=enter({course:'tour'}),seen=[]
 while(!s.done){
   const dist=sections[s.zone+1]-s.d
   const old=s.sport
   step(s,guide(s),dist<12?SPRINT:0)
   if(old!==s.sport){
     assert(s.sprinting&&s.throttle>.98,s.sport)
     step(s,0,SPRINT)
     assert(s.sprinting)
     seen.push(s.sport)
   }
 }
 assert.deepEqual(seen,['mtb','board','wing','ski'])
 const mtb=enter({course:'free',sport:'mtb'})
 step(mtb);assert(mtb.pedal>0&&!mtb.sprinting)
})
test('floating drag has 5px dead zone, 44px full throw and brake hysteresis',()=>{
 assert.equal(drag(-5,0).axis,0);assert.equal(drag(44,0).axis,1)
 assert.equal(drag(-48,43).brake,0)
 const first=drag(0,41)
 assert(first.brake>0&&first.brake<1)
 assert.equal(drag(0,72).brake,1)
 assert(drag(0,28,first.brake).brake>0)
 assert.equal(drag(0,24,first.brake).brake,0)
 const hands=new Map([[1,{id:'world',...drag(-44,72)}],[2,{id:'sprint'}]])
 assert.deepEqual(readControls(new Set(),hands,SPIN),[-1,SPRINT|BRAKE|SPIN])
 for(const y of [41,52,62,80]){
   const [,mask]=readControls(new Set(),new Map([[1,{id:'world',...drag(0,y)}]]))
   assert(validMask(mask));assert.equal(pressure(mask),Math.round(4*drag(0,y).brake)/4)
 }
})
test('keyboard jump and sprint are independent and share tap IDs with pointer buttons',()=>{
 assert.deepEqual([taps.Space,taps.KeyJ,taps.KeyK],[JUMP,SPIN,FLIP])
 for(const key of ['KeyW','ArrowUp','ShiftLeft','ShiftRight'])
   assert.deepEqual(readControls(new Set([key]),new Map(),taps.Space),[0,SPRINT|JUMP])
 assert.deepEqual(readControls(new Set(['KeyA','KeyS']),new Map()),[-1,BRAKE])
 assert.equal(taps.jump,taps.Space);assert.equal(taps.spin,taps.KeyJ);assert.equal(taps.flip,taps.KeyK)
})
test('ground sound stops in flight, impact chooses one recording and ordinary sections are silent',()=>{
 const s=enter({course:'tour'})
 assert('ski_glide' in layers(s))
 while(!s.air)step(s)
 assert.deepEqual(Object.keys(layers(s)),['wind_low','wind_high'])
 for(const type of ['switch','split','mark','stamp'])assert.equal(feedback({type}),undefined)
 assert.equal(feedback({type:'swap'}),'swap')
 assert.equal(feedback({type:'landing',surface:'gravel'}),'land_dirt')
 assert.equal(feedback({type:'landing',surface:'gravel',result:'stomp'}),'stomp')
})
test('a6 replays jump, progressive brake, sprint and tricks and rejects invalid masks',()=>{
 const r=run({course:'tour'},{action:s=>s.tick===4?JUMP:s.tick===70?BRAKE|64:s.tick<51?SPRINT:stunt(s)}).s
 assert(r.win&&r.stomps>0&&r.route.startsWith('a6-'))
 const replay=runReplay(r.cfg,r.log)
 assert.deepEqual(replay.samples,r.samples)
 assert.equal(replay.style,r.style)
 for(const mask of [24,32,64,128,-1])assert(!validMask(mask))
})
