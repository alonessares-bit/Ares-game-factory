import * as T from './three.module.min.js'
import {world,mobile,mountainImage} from './alpine-world.js'
import {createForest} from './alpine-forest.js'
import {createSkier} from './alpine-rider.js'
import {spray,lens} from './effects.js'
import {patterns,print} from './venue.js'
import {centre,terrain,trailMode,narrows,pilotY,TAKE,LAND,fade,mix,clamp,smooth,gap} from './src/course.js'
import {currentY,airTime,waiting,spread,enter} from './src/rules.js'
import {festival} from './festival.js'
import {personalGhost} from './squad.js'
const {PI,atan2,min,max,sin,cos,exp,abs}=Math
const col=(hex)=>new T.Color(hex)
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
// Floating-point alpine environment, sampled by Three's PMREM generator.
// Match the solar direction, sky, valley notch and wind-packed snow albedo.
function gel(){
 const W=512,H=256,env=new Uint16Array(4*W*H),half=T.DataUtils.toHalfFloat
 for(let j=0,n=0;j<H;j++){
  const e=PI*((j+.5)/H-.5),y=sin(e),h=cos(e)
  for(let i=0;i<W;i++,n+=4){
    const a=((i+.5)/W-.5)*2*PI,v=h*cos(a),w=h*sin(a)
    const crest=.085+.052*sin(7*a)+.063*sin(15*a)+.019*sin(39*a)+.009*sin(78*a)
    const q=clamp((y-.07)*2.4),t=clamp(-y*3)
    const flash=exp(-840*max(0,1-(-.363*v+.113*y-.925*w)))*30
    const rise=exp(-38*max(0,1-(-.363*v+.113*y-.925*w)))
    const light=clamp(.26+.81*cos(4*a)+.19*sin(a*23)+.21*cos(77*a))
    const grove=y<crest&&y>-.21+.05*sin(73*a)
    const rock=(y>crest-.065?.1+light*.4:.034+light*.056)*(.67+.33*sin(31*a)**2)
    const r=(grove?rock:y<0?.39+t*.23:mix(1.04,.122,q))+flash+rise*.74
    const g=(grove?rock*1.27:y<0?.48+t*.21:mix(.77,.297,q))+flash*.53+rise*.42
    const b=(grove?rock*1.71:y<0?.65+t*.15:mix(.64,.72,q))+flash*.18+rise*.17
    env[n]=half(r);env[n+1]=half(g);env[n+2]=half(b);env[n+3]=half(1)
  }
 }
 const map=new T.DataTexture(env,W,H,T.RGBAFormat,T.HalfFloatType)
 map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
 map.mapping=T.EquirectangularReflectionMapping;return map
}

function signature(scene,low){
 const a=new T.BufferGeometry(),n=low?16:25,meshV=new T.BufferAttribute(new Float32Array(n*12),3),tint=new T.BufferAttribute(new Float32Array(n*16),4)
 const faces=[]
 for(let i=0;i<n-1;i++)for(const o of [0,2]){let j=4*i+o;faces.push(j,j+1,j+4,j+1,j+5,j+4)}
 a.setIndex(faces);a.setAttribute('position',meshV);a.setAttribute('color',tint)
 const strip=new T.Mesh(a,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false}))
 const points=[],v=new T.Vector3();strip.material.forceSinglePass=true;strip.frustumCulled=false;scene.add(strip)
 return (dt,s,root)=>{
   strip.visible=s.wing
   if(!s.wing){points.length=0;return}
   const row=[]
   for(const sign of [-1,1]){v.set(sign*(.36+.409*spread(s)),-.019,.014);root.localToWorld(v);row.push(v.clone())}
   if(!points[0]||points[0][0].distanceToSquared(row[0])>.146)points.unshift(row);else points[0]=row
   if(points.length>n)points.pop()
   for(let i=0;i<points.length;i++)for(let j=0;j<4;j++){
    const u=i/(n-1),p=points[i][j>>1],off=(j%2-.5)*(.014+.132*u)*(.76+s.throttle*.58)
    meshV.setXYZ(i*4+j,p.x+off,p.y+sin(u*5.9)*u*.075+u*.18,p.z)
    tint.setXYZW(i*4+j,1,.968,.839,.53*(1-u)**2*spread(s))
   }
   a.setDrawRange(0,max(0,(points.length-1)*12));meshV.needsUpdate=tint.needsUpdate=true
 }
}
export async function createView(canvas){
 const baked=await mountainImage()
 const low=mobile,renderer=new T.WebGLRenderer({canvas,antialias:low,alpha:false,powerPreference:'high-performance',stencil:false})
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.00
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,16/9,.075,3850)
 scene.fog=new T.FogExp2(0xb3c7e7,.006)
 const head=new T.HemisphereLight(0xc2defa,0xacbee6,1.61)
 const sun=new T.DirectionalLight(0xffcc94,3.1)
 const kicker=new T.DirectionalLight(0xffeddb,.75)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-25,right:25,top:24,bottom:-24,near:1,far:146})
 sun.shadow.mapSize.setScalar(low?1280:3072);sun.shadow.bias=-.000095;sun.shadow.normalBias=.021;sun.shadow.radius=2.09
 scene.add(head,sun,sun.target,kicker,kicker.target)
 scene.environment=gel();scene.environmentIntensity=.37
 const fx=lens(renderer,low)
 const range=world(T,scene,baked),trees=createForest(T,scene,terrain,centre,47,low,narrows)
 const skier=createSkier(T),pivot=new T.Group()
 pivot.add(skier.root);skier.root.position.y=-.86;scene.add(pivot)
 const venue=patterns(scene,low),marks=festival(scene,low),ghost=personalGhost(scene,low)
 const streak=signature(scene,low)
 const shadowTex=print(96,96,g=>{
   const c=g.createRadialGradient(48,48,1,48,48,48);c.addColorStop(0,'#fff');c.addColorStop(.43,'#ffffff89');c.addColorStop(1,'#fff0')
   g.fillStyle=c;g.fillRect(0,0,96,96)
 })
 const shadow=new T.Mesh(new T.PlaneGeometry(1.94,3.53),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,color:0x1c3162,opacity:.67}))
 scene.add(shadow)
 const rendezvous={position:new T.Vector3(),rotation:new T.Quaternion(),blend:0}
 const inverse=new T.Quaternion(),wheelPose=new T.Euler()
 const temp=new T.Vector3(),up=new T.Vector3(0,.86,0),pixelScale={value:1}
 const snow=spray(scene,Math.random,low,pixelScale)
 let w,h,portrait=false,quality=1,alive=true,reduceTime=0,stableTime=0
 let sampled=0,mean=.017,lastPose=null,scaleDirty=false
 const setDimensions=()=>{
  if(!alive)return
  const b=canvas.getBoundingClientRect()
  w=max(2,Math.round(b.width));h=max(2,Math.round(b.height))
  portrait=w/h<.95
  const scale=min(window.devicePixelRatio||1,low?1.75:1.48,Math.sqrt((low?1070000:3100000)/(w*h)))*quality
  const bw=Math.round(w*scale),bh=Math.round(h*scale)
  const changed=canvas.width!==bw||canvas.height!==bh
  if(changed){renderer.setSize(bw,bh,false);fx?.resize(bw,bh)}
  camera.aspect=w/h;camera.updateProjectionMatrix()
  pixelScale.value=bh/720
  scaleDirty=false
  return changed
 }
 const resize=()=>{
   // Changing the WebGL drawing buffer clears it. Redraw even in paused
   // menus, where the main loop intentionally skips renders.
   if(setDimensions()&&lastPose)frame(lastPose.s,0,lastPose.mode,lastPose.perspective)
 }
 const ro=new ResizeObserver(resize);resize();ro.observe(canvas)
 const focusHead=new T.Vector3(),tailL=new T.Vector3(),tailR=new T.Vector3()
 let headBias=0,tailLimit=0,terrainLag=0,shiftLag=0,bodyDrive=0,motionPulse=0
 let directionLag=0, torsoLag=0, travelHeight=0, bankLag=0, gaze=0, lean=0, rollLag=0, shoulder=0
 let rush=0, lensKick=0, lastLens='',motion=!reduced
 let cx=0,cy=0,camPitch=0,camYaw=0,camZ=0,init=false,time=0,fall=0,priorD=-100,light=1,fog=0,blue=0,lastMode='',lastCut=-9
 const day=col('#849dbe'),ice=col('#9ccbdf'),dark=col('#505e92'),key=col('#ffca83'),cold=col('#afceff'),boreal=col('#83bcff'),sky=col('#b6d4fc'),floor=col('#d9c2ad'),night=col('#655ca7')
 const target=new T.Vector3()
 const stats={calls:0,triangles:0,quality:1,frames:0,renderMs:0,geometry:0,textures:0}
 function frame(s,dt,mode='play',perspective='near'){
  if(!alive)return
  if(scaleDirty)setDimensions()
  if(!lastPose)lastPose={}
  lastPose.s=s;lastPose.mode=mode;lastPose.perspective=perspective
  time+=dt;const t=time,menu=mode==='lobby',finish=mode==='won'||mode==='lost'
  const passed=s.d,sitting=menu||finish
  const d=menu?s.c.start+(s.c.start===TAKE?69:s.c.start===704?37:8.3):passed
  const delta=d-priorD;priorD=d
  if(lastMode!==mode){if(menu||mode==='play')snow.clear();lastMode=mode;lastCut=t}
  const cut=fade(t,lastCut,lastCut+.62)
  if(Math.abs(delta)>10||s.tick<2){init=false;lastLens=''}
  const flight=airTime(s),trick=s.air?.trick||0,wing=s.wing
  const mtb=s.sport==='mtb',car=mtb||s.sport==='bike',board=s.sport==='board'
  const exit=wing&&!s.c.flyingEnd&&d>LAND-16
  const unfold=!wing?0:menu?1:exit?clamp((LAND-d)/16):s.c.start===TAKE?1:clamp((d-TAKE)/19)
  const glide=smooth(unfold),targetGear=wing?(exit&&s.swapTo?s.swapTo:s.gear):s.sport
  const lift=sin(PI*flight),x=centre(d)+(menu?0:s.x),ground=terrain(x,d)
  const lipD=exit?LAND:TAKE,lipX=x-centre(d)+centre(lipD)
  const y=menu?wing?pilotY(d):ground:currentY(s)
  const continuous=motion&&!sitting&&dt>0&&dt<.079&&abs(delta)<5&&s.tick>2&&mode==='play'
  const followMode=perspective==='wide'?'wide':'near'
  const gliding=continuous&&lastLens===followMode
  lastLens=continuous?followMode:''
  // Stagger compression and recovery: skis land before lens tone settles.
  const pulse=s.hit>.0001?-Math.log(s.hit)*.159:1
  const strike=pulse<.45?sin(26.5*pulse)*exp(-9.3*pulse):0
  // A fast road race reads through the slip of the shoulders of the trail.
  // The field of view and shutter settle independently after an acceleration.
  const speedRamp=smooth((s.speed-(car?10.6:11.8))/(wing?22:17.3))
  const push=speedRamp+.09*s.throttle+.18*clamp(s.boost||0)+.072*abs(s.load)
  rush=gliding?mix(rush,push,1-exp(-dt*(rush<push?6.6:3.85))):0
  lensKick=gliding?mix(lensKick,strike,1-exp(-dt*38)):0
  const k=s.cfg.scene==='blue'?1:0
  blue=menu?k:mix(blue,k,1-exp(-dt*3))
  const f=sin(d*2.04)*.53+sin(d*3.89+.7)*.32+sin(d*.94)*.15
  const yaw=menu?(car?.22:board?.29:-.23)+sin(t*.37)*.024:s.yaw
  const edge=menu?(wing?.26:-.19)+.11*sin(t*.52):s.load
  const mag=abs(edge),throttle=menu?0:s.throttle
  // A changing ski edge leads pelvis rotation. The chest follows, eyes
  // continue looking towards the exit instead of copying the hip bank.
  const skiRun=!wing&&!car&&!menu
  const lagStep=!init||dt>.11?1:dt
  const damping=(v,u,f)=>mix(v,u,1-exp(-lagStep*f))
  bankLag=damping(bankLag,edge,8.2)
  lean=damping(lean,edge,18)
  // The hips take the new edge before the chest. Store the upper-body
  // response separately so switching edges does not snap the head around.
  const inRun=!wing&&!menu
  torsoLag=damping(torsoLag,edge,7.85)
  const loadChange=inRun?clamp(lean-bankLag,-.49,.49):0
  const transfer=inRun?clamp(.42*s.force+.85*loadChange+.31*(edge-torsoLag),-.72,.72):s.force
  // Move foot pressure first, with the outside hip following. A new
  // edge can take load before the upper body stops moving on the old edge.
  shiftLag=damping(shiftLag,transfer,10.4)
  const reversal=inRun?clamp((edge-torsoLag)*2.55,-1,1):0
  const drive=skiRun?clamp(.68*edge+.32*lean+.107*loadChange,-1,1):edge
  const braceNow=abs(reversal)*(1.-mag)*(1.-lift)
  bodyDrive=damping(bodyDrive,braceNow,braceNow>bodyDrive?16:7.2)
  const spacing=clamp(s.speed*.094,1.2,3.3)
  const frontX=x+centre(d+spacing)-centre(d),backX=x+centre(d-spacing)-centre(d)
  const roadBend=wing||s.air||!inRun?0:clamp((terrain(frontX,d+spacing)+terrain(backX,d-spacing)-2*ground)*2.3,-1,1)
  terrainLag=damping(terrainLag,roadBend,14.6)
  motionPulse=damping(motionPulse,abs(s.force)*.56+abs(edge)*.44,8.8)
  const intoAir=s.c.end>TAKE&&!exit&&(s.d<TAKE+11&&s.c.start<TAKE)
  const coil=intoAir?.48*fade(s.d,TAKE-7,TAKE)*(1-fade(s.d,TAKE+3,TAKE+11)):0
  const hit=menu?0:s.hit,preload=menu?.04:s.bail?.95:s.braking?.61*s.braking:s.air?(mtb?.48:trick===4?.51:.78)*(1-smooth(flight*6.3)):max(smooth((10-waiting(s))/9)*.24,car?0:throttle*.62,coil)
  const rz=cos(yaw),rx=sin(yaw)
  const pitchAt=q=>atan2(terrain(x-rx*.49,q+rz*.49)-terrain(x+rx*.49,q-rz*.49),.98)
  const flat=groundD=>atan2(terrain(lipX-rx*.49,groundD+rz*.49)-terrain(lipX+rx*.49,groundD-rz*.49),.98)
  const natural=wing?mix(flat(exit?LAND+.55:TAKE-.62),atan2(pilotY(d+.6)-pilotY(d-.6),1.2),glide):pitchAt(d)
  const cant=wing?0:atan2((terrain(x+rz*.47,d+rx*.47)-terrain(x-rz*.47,d-rx*.47))*cos(natural),.94)
  let pitch=natural,roll=cant,rot=0
  if(wing){pitch=natural+glide*(-.164*throttle+.037*sin(t*1.48));roll=glide*(-edge*.78+.052*sin(t*2.4))
   if(s.aero){
     const u=clamp((s.tick-s.aero.at)/42)
     if(s.aero.move==='桶滚')roll+=2*PI*smooth(u)
     else if(s.aero.move==='翻身')pitch+=2*PI*smooth(u)
     else pitch+=.29*sin(PI*u)
   }
  }
  else if(s.air){
   roll=cant*(1-lift)
   pitch=s.air.pitch+s.air.flip
   rot=s.air.spin
   roll+=s.air.roll
  }else if(s.bail){
   const fallen=smooth(s.bail/.56)
   roll+=1.44*fallen
   rot=.57*fallen
   pitch-=.39*fallen
  }
  pivot.rotation.set(pitch,yaw+rot,roll,'YXZ')
  const fit=(u,v)=>{
   const p=temp.set(u,0,v).applyQuaternion(pivot.quaternion)
   return clamp((terrain(x+p.x,d-p.z)-ground-p.y)*cos(natural),-.129,.129)
  }
  pivot.position.set(x,y,-d).add(temp.copy(up).applyQuaternion(pivot.quaternion).lerp(up,wing?glide:s.bail?smooth(s.bail/.56)*.5:smooth(lift*2.3)))
  const joining=exit&&(targetGear==='mtb'||targetGear==='bike')&&unfold<1
  if(joining){
    // A solid motorcycle runs up the snow ramp from below the flyer. It
    // converges to the same local pivot and contact pitch on the last metre.
    const travel=d-1.35*glide,bx=centre(travel)+s.x
    const front=terrain(bx-.68*rx,travel+.68*rz),rear=terrain(bx+.68*rx,travel-.68*rz)
    const angle=atan2(front-rear,1.36)
    const bank=atan2((terrain(bx+.47*rz,travel+.47*rx)-terrain(bx-.47*rz,travel-.47*rx))*cos(angle),.94)
    inverse.copy(pivot.quaternion).invert()
    rendezvous.position.set(bx,(front+rear)*.5+.012,-travel).sub(pivot.position).applyQuaternion(inverse).add(up)
    rendezvous.rotation.setFromEuler(wheelPose.set(angle,yaw,bank,'YXZ')).premultiply(inverse)
    rendezvous.blend=fade(unfold,.025,.21)
  }
  skier.pose({sport:s.sport,gear:targetGear,unfold,exit,approach:joining?rendezvous:null,distance:d,time:t,pedal:s.pedal,speed:menu?car?1:4:s.speed,turn:-yaw*1.41,edge:drive,preload,flight,impact:hit,trick,tuck:s.air?.tuck,transfer:.51*transfer+.49*shiftLag,change:reversal,unweight:bodyDrive*(1-lift),bend:terrainLag,flutter:menu?0:f,snow:wing||s.air?null:fit,wing:menu?1:spread(s),throttle,dive:throttle})
  shadow.position.set(x,ground+.039,-d)
  shadow.rotation.set(natural,yaw,cant,'YXZ');shadow.rotateX(-PI/2)
  shadow.visible=!wing||joining;shadow.material.opacity=joining?.54:.72/(1+abs(y-ground));shadow.scale.x=board?1.23:1
  if(joining){
   const q=d-1.35*glide,bx=centre(q)+s.x
   shadow.position.set(bx,terrain(bx,q)+.043,-q)
   shadow.rotation.set(wheelPose.x,yaw,wheelPose.z,'YXZ');shadow.rotateX(-PI/2)
  }
  snow(menu||finish?.12:dt,skier,edge,hit+s.shudder*.44,menu||finish||s.air||wing,s.speed,s.force,car,s.surface==='gravel'?.98:0,s.braking|| (s.surface==='powder'?.32:0))
  if(!menu)streak(dt,s,pivot);else streak(dt,{wing:false},pivot)
  camera.clearViewOffset()
  if(menu){
   const arc=wing?.098+.14*sin(t*.19):(board?-.96:car?-1.07:-.72)+.19*sin(t*.19)
   const radius=portrait?(car?3.95:wing?3.74:board?3.72:3.6):(car?3.15:wing?2.93:board?2.76:2.77)
   const ox=x+radius*sin(arc),oz=-d+radius*cos(arc)
   const oy=wing?y+3.16:max(y+1.23+.105*sin(t*.41),terrain(ox,-oz)+.71)
   camera.position.set(ox,oy,oz);camera.fov=portrait?62:47
   camera.lookAt(target.set(x,y+(wing?.95:car?.95:.81),-d-(wing?.46:0)))
   camera.setViewOffset(w,h,-w*(portrait?.05:.175),h*(portrait?.051:-.018),w,h)
   init=false
  }else{
   const as=s.grade,press=abs(as),sway=motion?1:.19,wide=perspective==='wide'
   const motor=(targetGear==='mtb'?.69:Number(targetGear==='bike'))*(1-glide)
   const followExtra=(wide?1.88:0)+motor*.44+(portrait?.19+.15*motor:0)
   // One predictive chase rig. Retain view of the run-out; the rider
   // rotates about the pelvis and the lens does not orbit the trick.
   const handover=s.team&&!reduced?Math.pow(1-clamp(Math.min(abs(d-308),abs(d-704))/19),2):0
   const offAxis=portrait?.58:1, airLift=lift*lift
   const side=mtb?.217:board?.129:0
   // Outside trailing shoulder. Low frequency framing uses the course,
   // while steering only contributes the residual at the edge of a turn.
   const toss=s.air?.sign||1, shove=clamp((mtb?.178:.19)*as-.047*transfer,-.282,.282)
   const sidelong=(mtb?.273:toss*(trick===2?.125:trick===4?.055:.165))*airLift
   shoulder=damping(shoulder,(shove*(1-lift)+sidelong)*offAxis,6.17)
   const arc=sway*shoulder*(mtb?.93:.82)+side*(1-airLift*.78)
   const extra=followExtra+handover*.57
   const tight=!wide&&!portrait?(skiRun?1:mtb?.71:0):0
   const approach=1.-fade(d,15,51)
   const radius=mix(3.72-(mtb?.836:.722)*tight,4.22,glide)+extra+.025*press+.31*lift+.066*hit
   const follow=(radius-.079*rush+.038*lensKick)*cos(arc)
   const courseYaw=-atan2(centre(d+15)-centre(d+1),14)
   directionLag=damping(directionLag,yaw,6.45)
   const lookYaw=mix(courseYaw,directionLag,.245)
   // Follow the direction of travel, not the axis of a spinning board.
   // Approach the village on the fall line. Cancel only the part of
   // tracking lag driven by crossing the slope, then gradually free the
   // camera once the cabin and the lower station pass to either side.
   const villageLine=(1-fade(d,14,38))*tight*(1.-airLift)
   const pace=clamp(s.v/11.6,-1,1)
   const gateOffset=radius*(.182+.122*pace-.051*as)
   const tx=x+sin(lookYaw)*radius*.63+sin(arc)*radius+.07*transfer*sway
     +villageLine*gateOffset+.112*pace*(1.-lift)
   const landingTap=sway*strike
   const below=max(0,y-ground)
   const peek=clamp(below*.217)
   // Absorb takeoff without losing the landing zone behind the character.
   travelHeight=damping(travelHeight,below,10.7)
   let ty=y+1.978-(mtb?.297:.337)*tight+.19*lift+.041*preload-.053*hit-.061*press+.352*extra
   ty+=clamp(travelHeight-below,-.13,.08)*.59
   ty-=.086*rush*(1.-lift)+.114*lensKick
   ty+=sway*(f*.006*(1-lift)-.044*landingTap)
   if(wing)ty=mix(ty,y+3.14+.206*press+.223*extra,glide)
   cx=damping(cx,tx,wing?10.6:15.75)
   cy=damping(cy,ty,wing?14.7:lift>.2?10.75:15.45)
   camZ=damping(camZ,follow,10.91)
   cy=max(cy,terrain(cx,d-camZ)+.58)
   camera.position.set(cx+(finish?.26*cut:0),cy,-d+camZ)
   const norm=Math.hypot(cx-x,camZ)
   // Track the helmet separately from the body pivot. Keep the horizon
   // free from trick rotation, following the exit of the turn instead.
   skier.markers(focusHead,tailL,tailR)
   const centreAim=atan2(cx-x,camZ)
   const faceAim=atan2(cx-focusHead.x,-d+camZ-focusHead.z)
   const correction=clamp(faceAim-centreAim,-.235,.235)
   headBias=damping(headBias,wing?0:correction*(car?.335:board?.265:.485)*(1-airLift),8.8)
   const aim=centreAim*(.899+.098*lift)+lookYaw*.1+headBias
   const lead=(mtb?.028*clamp(rush):wing?.016:board?.009:0)+.024*villageLine
   const a=atan2(cy-y-(.761+.128*motor),norm)-(portrait?.096:.126+.012*tight)-lead+.102*peek+.015*mag+.015*smooth((9-waiting(s))/9)
   // Measure both projected tails, allowing room for the more extended
   // leg in a crossed turn. Release the framing constraint progressively.
   const need=p=>atan2(cy-p.y,Math.hypot(cx-p.x,-d+camZ-p.z))
   const safe=!portrait&&!wide&&!car&&!board&&!wing?1-airLift:0
   const edgeAngle=Math.atan(.77*Math.tan((53.2+gaze-3.35*approach)*PI/360))
   const clip=safe*clamp(max(need(tailL),need(tailR))-a-edgeAngle,0,.116)
   tailLimit=damping(tailLimit,clip,clip>tailLimit?24:8.58)
   camPitch=damping(camPitch,a+tailLimit+.006*terrainLag*sway,portrait?14:13.5)
   camYaw=damping(camYaw,aim,portrait?20:14.6+villageLine*4.9)
   rollLag=damping(rollLag,-as*(wing?.133:mtb?.059:.067)*(1.-.83*lift)+toss*lift*.021-.009*transfer,8.71)
   const rattle=sway*(s.landing*.003*sin(t*44)-.017*lensKick+s.shudder*.016*cos(t*55))
   camera.rotation.set(-camPitch+rattle,camYaw,sway*rollLag+rattle,'YXZ')
   gaze=damping(gaze,clamp(s.speed*.116,.2,6.2)+glide*5.2+sway*(lift*1.29+abs(transfer)*.83+press*.95+throttle*5.2+(mtb?5.94:4.73)*rush),7.94)
   camera.fov=(portrait?71.7:53.2)+gaze+1.1*lensKick-approach*(mtb?2.4:3.35)*tight*(1.-lift)
   init=true
  }
  camera.updateProjectionMatrix()
  const shade=max(smooth((narrows(-1,d+10)-.44)*2.6),.65*fade(d,303,432)*(1-fade(d,515,680)))
  light=mix(light,menu?1:1-.43*shade,1-exp(-dt*5))
  sun.color.copy(key).lerp(cold,blue);sun.intensity=(5.74-2.99*blue)*light
  head.color.copy(sky).lerp(boreal,blue);head.groundColor.copy(floor).lerp(night,blue)
  head.intensity=(.303+.075*light)*(1-.26*blue)
  const airKey=lift*blue*.74
  kicker.intensity=(menu?1.27:.754)+.531*blue+airKey
  kicker.color.copy(cold).lerp(key,menu?.5:.28+.32*blue)
  sun.position.set(x-24.8,y+11.7,-d-61.8);sun.target.position.set(x,y,-d-8)
  kicker.position.set(x+11,y+9,-d+9);kicker.target.position.set(x,y,-d)
  fog=gap(d)
  scene.fog.color.copy(day).lerp(ice,fog).lerp(dark,blue);scene.fog.density=(low?.00584:.00365)-fog*.0019
  scene.environmentIntensity=.437-.249*blue
  range.update(d,t,camera,blue,trailMode(s),s.c.jumps[s.lip]);trees.update(d);venue.update(menu?{...s,d}:s,t);marks.update(d,t,s,blue);ghost.update(s,t,menu)
  renderer.info.autoReset=false;renderer.info.reset()
  const open=wing?.0167:mtb?.0214:car?.0182:board?.0124:.0103
  const shutter=gliding?(.0009+open*clamp(rush,0,1.12)+.0028*motionPulse+.0013*s.landing)*(1-(mtb?.39:.58)*lift)*(1-.52*(1-fade(d,17,38))):0
  if(fx)fx.render(scene,camera,shutter,dt,pivot.position,wing?1.42:mtb?1.28:car?1.19:1)
  else renderer.render(scene,camera)
  stats.calls=renderer.info.render.calls;stats.triangles=renderer.info.render.triangles;stats.quality=quality
  stats.frames++;stats.renderMs=dt*1000;stats.geometry=renderer.info.memory.geometries;stats.textures=renderer.info.memory.textures
  if(dt>0&&dt<.2&&mode==='play'){
   mean=mix(mean,dt,.035);sampled++
   if(sampled>85){
    reduceTime=mean>.032?reduceTime+dt:0;stableTime=mean<.019?stableTime+dt:0
    if(reduceTime>1.7&&quality>.7){quality=max(.67,quality-.16);scaleDirty=true;reduceTime=0}
    else if(stableTime>8&&quality<1){quality=min(1,quality+.1);scaleDirty=true;stableTime=0}
   }
  }
  return stats
 }
 function dispose(){
   if(!alive)return
   alive=false;lastPose=null;ro.disconnect();fx?.dispose();skier.dispose();trees.dispose();range.dispose();venue.dispose();marks.dispose();ghost.dispose()
   const used=new Set([scene.environment,sun.shadow])
   scene.traverse(o=>{
     if(o.isInstancedMesh)used.add(o)
     if(o.geometry)used.add(o.geometry)
     for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){
       used.add(m)
       for(const v of Object.values(m))if(v?.isTexture)used.add(v)
     }
   })
   used.forEach(o=>o?.dispose());scene.clear();renderer.dispose();renderer.forceContextLoss()
 }
 // Submit the materials used only while riding, below the loading overlay.
 // The first time the suit opens must not be the first frame compiling it.
 const rehearsal=enter({course:'glide'})
 Object.assign(rehearsal,{d:1184,t:2.52,tick:151})
 frame(rehearsal,1/60,'play')
 // Include the relay arch and its textured panel in the preflight.
 // Otherwise its first shader compilation stalls the first landing at d=113.
 const ride=enter({course:'tour',sport:'bike'})
 Object.assign(ride,{d:171,t:7.5,tick:450,load:.71,edge:.64})
 frame(ride,1/60,'play')
 ride.d+=.39;frame(ride,1/60,'play')
 const exchange=enter({course:'tour',sport:'ski'})
 Object.assign(exchange,{d:305.5,t:13.89,tick:833})
 frame(exchange,1/60,'play')
 const settle=enter()
 snow.clear();frame(settle,1/60,'play');scene.userData.bakeVillage?.(renderer,pivot,shadow);frame(settle,1/60,'lobby')
 lastMode='';init=false;time=0;sampled=0;light=1
 const toggleMotion=()=>{motion=!motion;lastLens='';return motion}
 return {frame,resize,stats,dispose,toggleMotion}
}

