// One world, distances in horizontal metres. Cameras, gates, contact, terrain,
// replay and the navigation strip all use the same continuous downhill axis.
const {sin,cos,abs,max,min,PI} = Math
export const mix=(a,b,t)=>a+(b-a)*t
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x
export const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
export const fade=(x,a,b)=>smooth((x-a)/(b-a))
export const ridge=(d,a,b,c,e)=>fade(d,a,b)*(1-fade(d,c,e))
export const TAKE=1100, LAND=1496, END=1716
export const sections=[0,308,704,TAKE,LAND,END]
export const names=['雪顶出发','针叶林海','飞跃公园','蓝冰峡谷','山麓冲刺']
export const goals=['完美落地 1 次','穿过左侧加速门','由右侧高台起跳','连续穿过 3 环','通过 4 道旗门']
export const titles=['SUMMIT','PINE RUN','SNOWPARK','ICE FALL','BASE CAMP']
export const section=d=>d<308?0:d<704?1:d<TAKE?2:d<LAND?3:4
export const outfits={
  ski:{name:'双板',nameEn:'SKI',action:'跳',speed:1,turn:.65,grip:12.7,stop:11.9,air:.44},
  board:{name:'单板',nameEn:'BOARD',action:'跳',speed:.977,turn:.706,grip:8.5,stop:6.7,air:.48},
  bike:{name:'越野摩托',nameEn:'MOTO',action:'油门',speed:1.013,turn:.584,grip:8.8,stop:9,air:.33},
  mtb:{name:'山地自行车',nameEn:'MTB',action:'踩踏',speed:1.034,turn:.503,grip:8.05,stop:8.71,air:.223},
  wing:{name:'翼装',nameEn:'WINGSUIT',action:'俯冲',speed:1.50,turn:.558,grip:7,stop:5,air:.55}
}
export const raceGear=['ski','board','bike']
export const freeGear=[...raceGear,'mtb']
export const courses={
  tour:{name:'全山接力',code:'06',start:0,end:END,goal:.58,starts:0,scene:'五段自动换项，穿过 21 道检查点。'},
  summit:{name:'越峰联赛',code:'01',start:0,end:END,goal:.58,starts:0,scene:'从雪峰出发，飞越冰谷，再落雪冲线。'},
  dash:{name:'山脊闪降',code:'02',start:0,end:440,goal:.75,starts:0,scene:'短程抢秒，漏过第 4 道旗门即出局。'},
  skyline:{name:'凌空终点',code:'03',start:704,end:1450,goal:.62,starts:2,scene:'飞出台地，穿过冰谷的空中终点。'},
  glide:{name:'翼装穿峡',code:'04',start:1100,end:1450,goal:.72,starts:3,scene:'从崖顶跃下，贴近冰壁，穿越光环。'},
  free:{name:'自由滑行',code:'05',start:0,end:END,goal:0,starts:0,scene:'不计失误，随时换装备，探索整座山。'}
}
export const baseConfig={course:'summit',sport:'ski',speed:22,gateWidth:9,target:12,scene:'sunset'}
export function configure(src={},previous=baseConfig) {
  if(!src||typeof src!=='object'||Array.isArray(src))throw Error('配置格式无效')
  const out={...previous}
  for (const [k,v] of Object.entries(src)){
    if(k==='course'&&Object.hasOwn(courses,v)&&typeof v==='string'||k==='sport'&&freeGear.includes(v)||k==='scene'&&['sunset','blue'].includes(v))out[k]=v
    else if(Number.isInteger(v)&&(k==='speed'&&v>=12&&v<=36||k==='gateWidth'&&v>=6&&v<=16||k==='target'&&v>=4&&v<=24))out[k]=v
    else throw Error('无效参数 '+k)
  }
  // Do not let a four-sport free ride write a competitive rule key.
  // Switching back to a race from the map restores a valid race starter.
  if(out.sport==='mtb'&&out.course!=='free'){
    if(Object.hasOwn(src,'sport'))throw Error('山地自行车仅限自由滑行')
    out.sport='ski'
  }
  return out
}
export const centre=d=>5*sin(d*.019)+8*sin(.0107*d)+2.35*sin(d*.031)+10.6*sin(.0046*d)
export const baseY=d=>-.313*d+1.35*sin((d-22)*PI/55)+.32*sin(.072*d)-3.36*sin(.0142*d)
export const datum=baseY
export const gap=d=>ridge(d,TAKE,TAKE+47,LAND-73,LAND)
export const pilotY=d=>{
 const u=clamp((d-TAKE)/(LAND-TAKE))
 return mix(baseY(TAKE)+2.45,baseY(LAND),u)+12.3*sin(u*PI)+2.6*sin(4*PI*u)
}
export const jumps=[83,219,504,646,778,895,1018,1580]
export const jumpLift=[1.46,2.2,1.46,1.88,2.14,2.82,3.02,1.53]
export const lip=n=>jumps[n]??99999
export const splits=[{a:368,b:554,d:418,s:-1},{a:786,b:966,d:845,s:1}]
export function fork(d){
 return d>=368&&d<=554?0:d>=786&&d<=966?1:-1
}
export function narrows(side,d,originalBank=false){
 const w=(a,b,c,e)=>ridge(d,a,b,c,e)
 if(side<0)return max(originalBank?.71*w(-12,23,41,88):.25*w(-32,-8,4,21),.97*w(120,143,170,207),.65*w(281,328,345,376),.4*w(582,627,650,706),.58*w(720,760,792,834),.74*w(963,993,1024,1071),.89*w(1504,1538,1559,1623))
 return max(originalBank?.56*w(54,89,111,149):0,.83*w(198,235,258,303),.52*w(330,371,408,435),.5*w(539,582,596,647),.69*w(650,683,751,773),.56*w(922,952,980,1029),.78*w(1590,1618,1650,1686))
}
export function lift(x,d){
 const j=d<144?0:d<330?1:d<572?2:d<710?3:d<832?4:d<948?5:d<1061?6:d<1434?-1:7
 if(j<0)return d<TAKE+12?2.45*(d<=TAKE?clamp((d-1078)/22)**2:1-fade(d,TAKE,TAKE+12)):0
 const v=d-jumps[j]
 if(v < -18||v>9)return 0
 const boost=j===5?mix(.34,1.32,fade(x,-3.6,3.6)):1
 return jumpLift[j]*boost*(v<=0?((v+18)/18)**2:1-fade(v,0,9))
}
// Village survey. [chainage, lateral offset, plinth above datum, scale, yaw, type].
// All grading stops outside the 12 m racing envelope. The foundation and
// terrain mesh share these pads, including in the standalone player.
export const sites=[
 [32,-18.7,1.3,1,1.12,0],[26,-32,5.9,.91,.31,2],
 [44,-31,4.6,.72,.92,1],[74,-18.9,1.2,.93,.53,1],
 [83,-32,3.7,1.1,.78,2],[93,19.8,.15,1.04,-.47,0],
 [101,-20,1.25,.79,1.11,2],[108,32,-3.25,.91,-.53,1],
 [120,-30,4.75,.83,.57,3],[130,18.9,-.46,.88,-.77,1],
 [148,33,-6.4,1.03,-.19,2],[157,20,-.71,.76,-.41,2],
 [181,21.5,1.1,1.09,-.68,0],[192,35,2.23,.87,-.93,1]
]
const pads=sites.map(([d,u,v,k])=>[d,centre(d)+u,baseY(d)+v,6.4*k])
function villageBed(x,d,u,y){
 const a=abs(u)
 if(d<7||d>210||a<12.1||a>52)return y
 const shore=fade(a,12.1,15.9)
 if(u>0&&d>43&&d<84){
   const dx=x-centre(58),dz=58-d,cs=.97127
   const t=(dx-.245*dz)*cs,z=(dz+.245*dx)*cs
   const wt=(1-fade(abs(t-21.5),6.72,13))*(1-fade(abs(z),6.45,13.5))
   y=mix(y,-20.8,shore*wt)
 }
 for(const [q,c,height,r] of pads){
   if(abs(d-q)>r+4.2||abs(x-c)>r+4.2)continue
   const edge=1-fade(Math.hypot(x-c,d-q),r-.5,r+4.2)
   y=mix(y,height-.14+.095*sin(1.3*x+.7*d)+.056*cos(.93*d),shore*edge)
 }
 const windrow=fade(a,12.1,13.6)*(1-fade(a,13.6,15.2))
 return y+windrow*(.42+.21*sin(.56*d+u)+.13*sin(1.34*d))*ridge(d,7,21,185,210)
}
export function terrain(x,d){
 const u=x-centre(d),a=abs(u),side=u>0?1:-1
 const rim=fade(a,9,23),off=fade(a,12,35)
 const cliff=sin((d+23)*.016)*side
 const edge=clamp((cliff+.2)*1.72)
 const bump=.106*sin(d*.16+x*.22)+.053*cos(x*.6-d*.24)+.014*sin(x*.74+d*.6)
 const bank=(1-edge)*(.17+.107*cos(d*.044))*min(37,a)-edge*min(29,a-9)*.88-max(0,a-40)*.87
 // Preserve the original run-out and snowbank at the entire playable edge.
 const face=a<=11.55?0:a<=12.1?narrows(side,d,true):a>=14?narrows(side,d):mix(narrows(side,d,true),narrows(side,d),fade(a,12.1,14))
 const berm=a>11.55?face*fade(a,11.55,18)*(1.66+.38*sin(d*.33+u)+.4*cos(d*.68)+min(15,a-11.45)*.44+edge*min(29,a-9)*.71):0
 const mid=fork(d)
 const knoll=mid===-1?0:(1-fade(a,1,4.4))*ridge(d,splits[mid].d-20,splits[mid].d+22,splits[mid].b-48,splits[mid].b-6)*(mid?1.3:2.65)
 let canyon=0
 if(d>TAKE&&d<LAND){
   const deep=gap(d),throat=18+4.6*sin(d*.039)+2*sin(x*.17+d*.07)
   canyon=deep*mix(-72+4.28*sin(d*.08+x*.06),19+sin(d*.033+side*5)*14+sin(d*.14)*3,fade(a,throat,throat+13))
 }
 return villageBed(x,d,u,baseY(d)+bump+berm+rim*(sin(x*.38+d*.16)*.7+sin(d*.33)*.43+.75)+off*bank+
   lift(u,d)*(1-fade(a,8,13))-.0024*u*u*(1-off)+knoll+canyon)
}
const courseGates=[
 [22,1.4],[57,-2.8],[113,4.95],[156,-4.75],[193,.9],[252,-5.1],[289,3.6],
 [338,5],[384,-.5],[418,-5.2,'split'],[466,-5.1,'split'],[515,-5,'split'],[561,1.4],[608,-5.5],[679,5],
 [722,-5],[761,3.5],[808,.2],[845,5.35,'split'],[887,5.4,'split'],[937,5,'split'],[978,-3.8],[1004,-2.3],[1059,4.6],
 [1143,1.9,'ring'],[1192,-4,'ring'],[1244,-6.4,'ring'],[1298,3.9,'ring'],[1348,7.1,'ring'],[1398,.2,'ring'],[1440,-5.6,'ring'],
 [1528,-3],[1561,4.5],[1618,-4.2],[1664,3.6],[1695,.5]
]
const dashX=[1.4,-2.45,4.95,-5.1,1.7,-4.9,4.9,-2.3,5.4,-4.8,.95,-5.3]
export function courseFor(config,drop=0){
 if(!Number.isSafeInteger(drop)||drop<0||drop>=sections.length-1||drop>0&&config.course!=='free')throw Error('出发点只适用于自由滑行')
 const c={...courses[config.course],id:config.course,drop}
 if(drop){c.start=sections[drop];c.starts=drop}
 const dash=config.course==='dash'
 if(dash)c.end=config.target*38-10
 c.flyingEnd=c.end>TAKE&&c.end<LAND
 const src=dash?Array.from({length:config.target},(_,i)=>[16+i*38,dashX[i%12],fork(16+i*38)!==-1?'split':'gate']):courseGates
 c.gates=src.filter(([d])=>d>=c.start&&d<=c.end-10&&!(c.flyingEnd&&d>1410)).map(([d,x,k='gate'],i)=>{
   // The short air event starts inside the park. Move its opening pair
   // into the start lane so a new rider can orient before the first turn.
   if(c.id==='skyline'&&i===0){d=734;x=-1.4}
   const ring=k==='ring',two=k==='split',sign=Math.sign(x)
   const width=ring?config.gateWidth*1.24:two?min(7.25,config.gateWidth*.76):config.gateWidth
   return {i,d,k,x,ring,two,width,sign,low:two?-sign*5.1:x,high:x,y:ring?pilotY(d)+.86-(i%3===1?2.36:.26):0}
 })
 c.goal=dash?max(1,c.gates.length-3):Math.ceil(c.gates.length*c.goal)
 c.jumps=jumps.filter(d=>d>c.start&&d+34<c.end)
 c.flair=dash?Math.max(190,265*c.jumps.length):({tour:2700,summit:2700,skyline:1350,glide:540,free:0})[c.id]
 c.length=c.end-c.start
 c.time=((min(TAKE,c.end)-min(TAKE,c.start)+max(0,c.end-LAND))/config.speed+max(0,min(LAND,c.end)-TAKE)/(config.speed*1.5))
 return c
}
export function stampKey(c){return ['a6',c.course,c.course==='glide'?'w':c.sport,c.speed,c.gateWidth,c.course==='dash'?c.target:0].join('-')}
export const branchX=(g,x)=>g.two&&Math.abs(x-g.low)<Math.abs(x-g.high)?g.low:g.x
export const distanceTime=(start,d,speed)=>((min(d,TAKE)-min(start,TAKE)+max(0,d-LAND))+max(0,min(d,LAND)-TAKE)/1.5)/speed
export const clockText=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+(Math.max(0,s)%60).toFixed(2).padStart(5,'0')


// Grade measured along the selected line, including ramps and banked approaches.
export function slopeAt(d,x){
 return Math.atan2(terrain(centre(d-.65)+x,d-.65)-terrain(centre(d+.65)+x,d+.65),1.3)
}
export const trailMode=s=>s.free?(s.gear==='mtb'||s.gear==='bike'?2:0):s.team?.[1]==='mtb'?1:0
export function surfaceAt(s){
 if(s.wing)return 'air'
 const trail=trailMode(s)
 if(trail===2||trail===1&&s.d>=308&&s.d<704)return 'gravel'
 return Math.abs(s.x)>7.2?'powder':'hardpack'
}
