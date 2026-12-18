import {JUMP,SPRINT,SPIN,FLIP,pressure,validMask} from './controls.js'
import {mix,clamp,smooth,fade,centre,terrain,surfaceAt,slopeAt,pilotY,outfits,section,splits,fork,branchX,TAKE,LAND,freeGear,courseFor,configure,stampKey,names} from './course.js'
const {sin,abs,min,max,exp,PI,sign,round,atan2}=Math
import {stageFlight,resetStage,tourTick} from './tour.js'
export const HZ=60,dt=1/HZ
export function enter(config={},drop=0){
 const cfg=configure(config),c=courseFor(cfg,drop),d=c.start,wing=d===TAKE
 const state={...(c.id==='tour'?{team:stageFlight(cfg.sport),marks:0,first:0,armed:0,lesson:0}:{}),cfg,c,d,t:0,tick:0,x:0,v:0,yaw:0,edge:0,force:0,grade:0,load:0,hit:0,shudder:0,
  sport:wing?'wing':cfg.sport,speed:cfg.speed*(wing?1.5:1),gear:cfg.sport,wing,depth:0,carry:0,throttle:0,boost:0,
  pedal:0,air:null,landing:0,depart:wing?1:0,penalty:0,grip:1,steer:0,lastMask:0,aero:null,
  energy:1,sprinting:false,exhausted:false,braking:0,bail:0,combo:1,lastGate:-1,gateMoves:0,style:0,chain:0,passed:0,stomps:0,perfect:0,rings:0,miss:0,index:0,
  stamps:0,zoneHits:0,lip:0,zone:section(d),warn:false,done:false,win:false,cuts:[],branches:[null,null],
  next:c.gates[0],event:null,stunt:null,meters:0,events:[],log:[],changes:[],swapTo:null,prevCmd:null,free:c.id==='free',
  cooldown:0,slow:0,reset:0,resetX:0,skids:0,falls:0,route:stampKey(cfg),samples:[],high:0,finishReason:'',trickCount:0}
 state.surface=surfaceAt(state)
 return state
}
export function selectGear(s,next){
 if(!s.free||s.done||!freeGear.includes(next))return false
 if(!s.air&&!s.wing)return wheel(s,next)
 s.swapTo=next===s.gear?null:next
 s.changes.push([s.tick,next,1])
 return true
}
export function wheel(s,next,log=true){
 if(s.free&&!s.air&&!s.wing&&!s.done&&freeGear.includes(next)&&next!==s.gear){
   if(log)s.changes.push([s.tick,next])
   s.gear=s.sport=next;s.swapTo=null;s.pedal=0;s.depart=.64
   s.surface=surfaceAt(s);note(s,'swap',outfits[next].name+'  ·  自由滑行',1);return true
 }
 return false
}
function note(s,type,label,life=.75,val=0){
 const e={type,label,at:s.t,until:s.t+life,val};s.events.push(e)
 if(s.event?.until>s.t&&['take','touch','fall','turn','split','landing','switch'].includes(s.event.type)&&!['fall','touch','take','landing','switch'].includes(type))return
 s.event=e
}
export function finish(s,ok,reason){
 s.done=true;s.win=ok;s.finishReason=reason;s.next=null;s.event=null
 s.elapsed=s.t+s.penalty;s.stars=ok&&!s.free?1+Number(!s.miss)+Number(s.style>=s.c.flair&&s.falls===0):0
 s.cuts.push({zone:s.zone,d:s.d,time:s.t,adjusted:s.elapsed})
}
export function currentY(s){
 const x=centre(s.d)+s.x
 if(s.wing){
    const y=pilotY(s.d)-s.depth
    if(s.d>TAKE+20&&s.d<LAND-17)return y
    const end=s.d>LAND-17,lipD=end?LAND:TAKE
    const f=1-smooth(abs(s.d-lipD)/(end?16:19))
    const join=terrain(centre(lipD)+s.x,lipD)-pilotY(lipD)
    return max(terrain(x,s.d),y+join*f)+s.carry*(1-fade(s.d,TAKE,TAKE+16))
 }
 const ground=terrain(x,s.d)
 if(!s.air)return ground
 const a=s.air,p=clamp((s.d-a.start)/a.length)
 const to=terrain(centre(a.start+a.length)+s.x,a.start+a.length)
 // A convex ramp can rise into a short ollie before it clears the lip.
 const arc=4*p*(1-p)
 return max(ground+.86*arc,mix(a.from,to,p)+a.rise*arc)
}
export function progress(s){return clamp((s.d-s.c.start)/s.c.length)}
export function airTime(s){return s.air?clamp((s.d-s.air.start)/s.air.length):0}
export function spread(s){return s.wing?fade(s.d,TAKE-1,TAKE+16)*(s.c.flyingEnd?1:1-fade(s.d,LAND-10,LAND+2)):0}
export function desired(s){
 const g=s.next
 return g?branchX(g,s.x):0
}
export function waiting(s){return (s.c.jumps[s.lip]??Infinity)-s.d}
// Stamps are local to free ride and never affect physics or race scores.
function stamp(s,id){
 if(!s.free||s.zone!==id||s.stamps&(1<<id))return
 s.stamps|=1<<id
 s.events.push({type:'stamp',zone:id,at:s.t})
}
export const speedKmh=s=>round(3.6*s.speed)
const tau=2*PI
const TURN=31,QUICK_TURN=21,SETTLE=12
const framesLeft=s=>Math.floor((s.air.start+s.air.length-s.d)/s.speed*HZ+.001)
function signal(s,type,more={}){
 s.events.push({type,at:s.t,...more})
}
// Fixed-duration arcs keep the available trick time independent of speed.
// An ollie over a lip consumes it on crossing, never on launch.
function launch(s,lip=0,big=false){
 const top=lip===895&&s.x>2.2,low=lip===895&&s.x<0
 if(top)stamp(s,2)
 const start=s.d
 s.air={start,from:currentY(s),lip,top,low,big,at:s.tick,
   length:s.speed*(big?1.6:.9),rise:big?(top?5.2:low?3.1:3.65):1.12,
   trick:4,sign:1,active:0,queued:0,used:0,until:0,guard:0,tuck:0,spin:0,flip:0,roll:0,
   pitch:-slopeAt(start,s.x)}
 s.braking=0;s.sprinting=false
 s.stunt={at:s.t,label:big?'大跳':'小跳'}
 if(big)signal(s,'spring')
 note(s,'jump',s.stunt.label,.6)
}
export const canBoost=s=>!!(s.air?.lip&&!s.air.big&&s.tick-s.air.at<=7)
export function canTrick(s,move){
 const a=s.air
 if(!a)return !s.reset
 if(canBoost(s))return true
 if(a.used&move||a.used&&!a.big||a.queued)return false
 return framesLeft(s)>=QUICK_TURN+SETTLE+max(0,a.until-s.tick)
}
function begin(s,move){
 const a=s.air
 // Shorten a late but viable rotation without consuming the landing margin.
 a.duration=min(TURN,framesLeft(s)-SETTLE)
 a.active=move;a.until=s.tick+a.duration
 a.trick=move===SPIN?3:2
 signal(s,'spin')
}
function airborne(s,pressed){
 const a=s.air,move=pressed&(SPIN|FLIP)
 if(pressed&&canBoost(s)){
   // Preserve height when a tap arrives just beyond the lip.
   const y=currentY(s)
   a.big=true;a.start=s.d;a.from=y
   a.length=s.speed*(1.6-(s.tick-a.at)*dt)
   a.rise=(a.top?5.2:a.low?3.1:3.65)-(y-terrain(centre(s.d)+s.x,s.d))*.5
   s.stunt={at:s.t,label:'大跳'}
   signal(s,'spring')
 }
 if(move){
   if(canTrick(s,move)){
     const name=move===SPIN?(s.sport==='mtb'?'转车':'转体'):(s.sport==='mtb'?'后空翻':'空翻')
     s.stunt={at:s.t,label:(a.used?s.stunt.label+' + ':'')+name}
     a.used|=move
     if(a.active)a.queued=move
     else begin(s,move)
   }else a.guard=s.tick+14
 }
 if(a.active&&s.tick>=a.until){
   a.active=0
   if(a.queued){begin(s,a.queued);a.queued=0}
 }
 // Complete the revolution with zero angular velocity at both endpoints.
 const u=a.active?1-(a.until-s.tick)/a.duration:0
 const phase=tau*smooth(u)
 a.spin=a.active===SPIN?phase:0
 a.flip=a.active===FLIP?phase:0
 a.tuck=sin(PI*u)
 if(a.active&&a.until-s.tick===a.duration-7)signal(s,'grab')
 a.roll=.2*a.tuck+(a.guard>s.tick?.11*sin(PI*(a.guard-s.tick)/14):0)
 const end=a.start+a.length
 const arc=atan2(terrain(centre(end)+s.x,end)-a.from+4*a.rise*(1-2*airTime(s)),a.length)
 a.pitch=mix(arc,-slopeAt(s.d,s.x),fade(airTime(s),.55,.93))
}
function touch(s){
 const a=s.air
 const angle=Math.hypot(a.pitch+slopeAt(s.d,s.x),a.roll)
 const trick=!!a.used
 const result=abs(s.x)>9.5&&trick?'sketchy':trick&&a.lip&&angle<.25?'stomp':'normal'
 const repeat=!a.lip&&s.lastGate===s.index&&(s.gateMoves&a.used)
 const base=!trick||repeat?0:round(((a.used&SPIN?220:0)+(a.used&FLIP?250:0)+(a.top?150:0))*s.combo)
 if(!a.lip&&trick){
   s.gateMoves=(s.lastGate===s.index?s.gateMoves:0)|a.used
   s.lastGate=s.index
 }
 const points=result==='stomp'?base*2:result==='sketchy'?round(base*.65):base
 s.style+=points;s.trickCount++;s.air=null;s.landing=1;s.hit=1
 if(result==='stomp'){
   stamp(s,0);s.stomps++;s.perfect++;s.shudder=.67
   s.energy=min(1,s.energy+.25);s.combo=min(3,s.combo+.5)
 }else if(result==='sketchy'){
   s.combo=1;s.boost=0;s.slow=.4
 }
 s.lastLanding={result,base,points,angle}
 const text={stomp:'STOMP ×2',normal:repeat?'重复动作':'稳稳落地',sketchy:'擦边落地'}[result]
 note(s,'landing',text+(points?'  +'+points:''),1.08,points)
 Object.assign(s.events.at(-1),{result,surface:s.surface})
}
function wingMove(s,pressed){
 if(pressed&&!s.aero){
   const move=pressed&SPIN?'桶滚':pressed&FLIP?'翻身':'展翼'
   s.aero={at:s.tick,move}
   note(s,'wingMove',move,.68)
   signal(s,move==='展翼'?'grab':'spin')
 }
 if(s.aero&&s.tick-s.aero.at>=42)s.aero=null
}
function tally(s,g){
 const tx=branchX(g,s.x),off=abs(s.x-tx),inHard=g.two&&tx===g.high
 const radius=g.width*(inHard?.407:.5)
 const close=g.ring?Math.hypot(off,(currentY(s)+.86-g.y)*1.08):off
 if(close<=radius&&!s.reset){
  s.passed++;s.chain++;s.rings+=Number(g.ring);s.zoneHits++
  if(inHard&&tx<0)stamp(s,1)
  if(g.ring&&s.zoneHits>=3)stamp(s,3)
  if(s.zoneHits>=4)stamp(s,4)
  if(g.ring){
    const added=(s.depth>2?160:75)+(close<radius*.33?80:0)
    s.style+=added
    if(close<radius*.33)s.perfect++
  }
  if(inHard){s.boost=1.65;s.high++;s.style+=85}
  else if(close<radius*.49)s.boost=max(s.boost,.38)
  const msg=g.ring?(s.depth>2?'俯冲穿环':close<radius*.33?'精准穿环':'穿环'):inHard?'内线提速':s.chain>=3?s.chain+' 连过':close<radius*.49?'干净过门':'通过'
  note(s,'pass',msg,.68,close)
 }else{
  if(g.ring)s.zoneHits=0
  s.miss++;s.chain=0;s.boost=0;s.slow=max(s.slow,.58)
  if(s.c.id!=='dash'&&!s.free)s.penalty+=.65
  note(s,'miss',s.free?'下一道继续':s.c.id==='dash'?'漏门  '+s.miss+' / 4':(g.ring?'漏环':'漏门')+'  +0.65 s',1.02)
 }
 s.index++;s.next=s.c.gates[s.index]||null
 if(s.c.id==='dash'&&s.miss>=4)finish(s,false,'漏过四道旗门')
}
export function step(s,axis=0,action=false,log=true){
 if(s.done)return
 s.tick++;s.t=s.tick/HZ
 const prev=s.d,oldX=centre(prev)+s.x
 const q=round(clamp(axis,-1,1)*100)
 const mask=Number(action)
 if(log&&s.prevCmd!==q*128+mask){s.log.push([s.tick,q,mask]);s.prevCmd=q*128+mask}
 s.steer=q*.01;s.events.length=0
 const kit=outfits[s.sport],base=s.cfg.speed*kit.speed
 s.slow=max(0,s.slow-dt);s.boost=max(0,s.boost-dt);s.cooldown=max(0,s.cooldown-dt)
 s.landing*=.847;s.hit*=.902;s.shudder*=.893;s.depart=max(0,s.depart-2.32*dt)
 s.bail=max(0,s.bail-dt)
 const pressed=mask&~s.lastMask&(JUMP|SPIN|FLIP)
 s.lastMask=mask
 if(s.wing)wingMove(s,pressed)
 else if(pressed&&!s.air&&!s.reset&&!s.bail){
   const big=waiting(s)<=8
   launch(s,big?s.c.jumps[s.lip]:0,big)
 }
 const ground=!s.air&&!s.wing&&!s.reset&&!s.bail
 s.surface=surfaceAt(s)
 s.slope=s.wing?0:slopeAt(s.d,s.x)
 s.grip=s.surface==='gravel'?.69:s.surface==='powder'?.85:1
 const brake=ground?pressure(mask):0
 if(brake&&!s.braking)signal(s,'brake')
 s.braking=brake
 const wants=!!(mask&SPRINT)
 // A held button resumes on its own after a short recovery. Releasing
 // always returns control, and flight refills even with sprint held.
 if(!wants||s.energy>=.24||s.air||s.wing)s.exhausted=false
 const sprint=wants&&!brake&&(s.wing||ground&&!s.exhausted&&s.energy>0)
 if(sprint&&!s.sprinting)signal(s,'sprint')
 s.sprinting=sprint
 if(sprint&&!s.wing){
   s.energy=max(0,s.energy-dt*.24)
   if(!s.energy){s.exhausted=true;s.sprinting=false}
 }else s.energy=min(1,s.energy+dt*(s.air?.54:.32))
 s.throttle=clamp(s.throttle+(s.sprinting?5.6:-6.4)*dt)
 if(s.sport==='mtb'){
    const cadence=clamp(4.5+s.speed*.23,6.7,10.9)
    if(ground&&!brake&&waiting(s)>s.speed*.16)s.pedal+=cadence*(.51+.72*s.throttle)*dt
    else s.pedal=mix(s.pedal,round(s.pedal/PI)*PI,1-exp(-dt*16))
 }
 const under=s.wing?0:clamp((abs(s.x)-9.6)/2)
 const drag=s.surface==='powder'?.184:s.surface==='gravel'?.037:0
 const turning=(s.surface==='gravel'?.086:.051)*s.edge*s.edge
 const target=base*(1+s.throttle*(s.wing?.212:.255)+.13*min(s.boost,1)-.32*min(s.slow*2,1)
   -.25*under-turning-drag-.33*Number(!!s.reset)-.61*Number(brake)-.24*Number(!!s.bail))
 // Cruise drag is calibrated for the mean fall line. Local gravity follows
 // the actual terrain under the rider. Carry takeoff velocity in flight.
 const gravity=s.wing?0:9.81*(sin(s.slope)-.29)
 if(!s.air)s.speed=max(4,mix(s.speed,max(base*.19,target),1-exp(-dt*(s.wing?6.4:brake?5.7:2.44)))+gravity*dt)
 else airborne(s,pressed)
 s.d=min(s.c.end,s.d+s.speed*dt)
 s.meters=s.d-s.c.start
 let steer=s.steer
 if(s.reset>0){
   s.reset=max(0,s.reset-dt)
   s.x=mix(s.resetX,0,1-smooth(s.reset/.72));s.v=0;steer=0
 }else{
   const rate=s.air?5.6:s.v*steer<0?kit.grip*1.23:steer?kit.grip:kit.stop
   const sway=steer*(s.air?kit.air:kit.turn)*s.speed
   s.v=mix(s.v,sway,1-exp(-dt*rate*s.grip))
   s.x=clamp(s.x+s.v*dt,-12,12)
   if(abs(s.x)>9.98&&s.cooldown<=0&&!s.air){
     s.slow=.79;s.cooldown=1.2;s.shudder=.94;s.skids++;s.boost=0
     note(s,'scrape',s.wing?'气流扰动':'擦边减速',.85)
   }
   if(abs(s.x)>11.66){
     s.resetX=s.x;s.reset=.72;s.combo=1;s.falls++;s.v=0;s.slow=1.19;s.air=null;s.bail=s.wing?0:.72;s.sprinting=false
     if(!s.free)s.penalty+=1.25
     note(s,'fall',s.free?'回到雪道':'回到赛道  +1.25 s',1.15)
   }
 }
 const edgeTarget=clamp(s.v/max(10,s.speed)*2.54,-1,1)
 s.force=mix(s.force,clamp((edgeTarget-s.edge)*1.91,-1,1),.24)
 s.edge=mix(s.edge,edgeTarget,1-exp(-dt*8.8))
 const heading=-atan2((centre(s.d)+s.x-oldX)/dt,s.speed)
 s.yaw=mix(s.yaw,brake?-.97*brake*sign(steer||s.edge||1):clamp(heading,-.78,.78),1-exp(-dt*10))
 const bank=clamp((centre(s.d+1.5)+centre(s.d-1.5)-2*centre(s.d))*s.speed*s.speed/22.07,-.72,.72)
 const load=clamp(s.edge*(1.38-.38*abs(s.edge))+bank*(1-abs(s.edge)),-1,1)
 s.load=mix(s.load,load,1-exp(-dt*(load*s.load<0?20:12)))
 s.grade=mix(s.grade,s.load,.107)
 const newZone=section(s.d)
 if(newZone!==s.zone){
  s.cuts.push({zone:s.zone,d:s.d,time:s.t,adjusted:s.t+s.penalty})
  s.zone=newZone;s.zoneHits=0
  const previousSport=s.sport
  if(s.team)resetStage(s,newZone)
  if(newZone===3){
    s.carry=s.air?currentY(s)-terrain(centre(s.d)+s.x,s.d):0
    s.air=null;s.wing=true;s.sport='wing';s.depart=1;s.depth=0;note(s,'take','翼装展开',1.5)}
  else if(newZone===4){s.wing=false;if(s.swapTo)wheel(s,s.swapTo,false);s.sport=s.gear;s.landing=1;s.hit=1;s.aero=null;s.depth=0;s.depart=1;note(s,'touch',outfits[s.gear].name+'  ·  落雪冲线',1.48)}
  else note(s,'switch',names[newZone],1.14)
  if(s.sport!==previousSport){
    if(!s.events.some(e=>e.type==='swap'))signal(s,'swap')
  }
 }
 s.surface=surfaceAt(s)
 if(s.wing){
   const ttl=fade(s.d,TAKE+5,TAKE+19)*(s.c.flyingEnd?1:1-fade(s.d,LAND-58,LAND-3))
   s.depth=mix(s.depth,6.65*s.throttle,.071)*ttl
 }else{
   if(s.d>=s.c.jumps[s.lip]){
     const lip=s.c.jumps[s.lip++]
     if(!s.reset&&!s.bail&&!s.air)launch(s,lip)
   }
   if(s.air&&s.d+1e-8>=s.air.start+s.air.length){touch(s);if(s.swapTo)wheel(s,s.swapTo,false)}
 }
 const forkId=fork(s.d)
 if(forkId>=0&&s.branches[forkId]===null&&s.d>=splits[forkId].d-3){
   const hard=s.x*splits[forkId].s>1.72
   s.branches[forkId]=hard?1:0
   note(s,'split',forkId===0?(hard?'窄道抢秒':'外弯稳行'):(hard?'高台花式':'低台竞速'),1.13)
 }
 if(s.next&&s.d>=s.next.d)tally(s,s.next)
 if(s.team)tourTick(s)
 if(s.done)return
 if(s.tick%6===0)s.samples.push([round(s.d*10),round(s.x*100),round(s.depth*100),round(currentY(s)*100),
    ['ski','board','bike','wing','mtb'].indexOf(s.sport),round(airTime(s)*1000),round(s.load*1000),round(s.yaw*1000),s.air?.trick||0,
    round((s.air?.spin||0)*1000),round((s.air?.flip||0)*1000),round((s.air?.roll||0)*1000)])
 if(s.d>=s.c.end){
   const ok=s.passed>=s.c.goal||s.free
   finish(s,ok,ok?s.c.flyingEnd?'凌空冲线':'成功完赛':'通过的检查点不足')
 }
}
export function runReplay(config,commands,limit=12000){
 if(!Array.isArray(commands)||commands[0]?.[0]!==1||!commands.length||commands.length>limit)throw Error('没有可复演的记录')
 const r=enter(config)
 if(r.free)throw Error('自由模式不计榜')
 let axis=0,act=false,i=0
 for(const a of commands){
   if(!Array.isArray(a)||a.length!==3||!a.every(Number.isSafeInteger)||a[0]<=i||a[0]>limit||abs(a[1])>100||!validMask(a[2]))throw Error('无效输入')
   i=a[0]
 }
 i=0
 while(!r.done&&r.tick<limit){
   if(i<commands.length&&commands[i][0]===r.tick+1){axis=commands[i][1]/100;act=commands[i][2];i++}
   step(r,axis,act,false)
 }
 if(!r.win||!r.done||i!==commands.length)throw Error('该记录未通过比赛')
 return r
}

