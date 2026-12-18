// Seven Pass / downhill bike. Local Y up, -Z downhill, right drive side.
// Mixed 29 / 27.5 wheels, 1.266 m wheelbase, 165 mm cranks.
export function mountainBike({T,V,clamp,group,part,gear,rubber,rod,boot,rider,limbs,head,seat,trunk,leg,arm,point,fit}){
  const {sin,cos,abs,sqrt,max,min,PI,sign}=Math,TAU=PI*2
  const root=group(),frame=group(root),steer=group(frame),pedals=group(frame)
  root.name='ALPINE / 07 · downhill'
  frame.name='Glacier · hydroformed frame';steer.name='Glacier · steering'
  const dark=0x121c24,black=0x0b111a,stone=0x435261,iron=0x7c878c,alu=0xcad4d2,gold=0xe3a044
  const enamel=0x0be0c8,aqua=0x069e96,ice=0xecfaff,coral=0xff581d,clay=0xbc7843
  const wheelbase=1.266,bb=V(0,.345,.198),rearZ=.638,frontZ=rearZ-wheelbase
  const stem=V(0,.986,-.338),low=V(0,.857,-.402),axis=stem.clone().sub(low).normalize()
  const post=V(0,.695,.282)
  const left=V(1,0,0)
  const grips=[],feet=[],forks=[],wheels=[]
  const helmet=group(head)
  const visor=part('Glacier · ventilated peak and chin bar',helmet,gear)
  visor.hull([[-.286,.002,.151,.001],[-.282,.087,.153,.004],[-.261,.126,.158,.005],[-.18,.142,.167,.008],[-.13,.129,.173,.005],[-.055,.107,.191,.004]],
    (u,j,t)=>cos(t)<0?dark:j===1?enamel:ice,.52,20)
  for(const s of [-1,1]){
    visor.line([[s*.145,.12,-.04],[s*.151,.139,-.101],[s*.134,.153,-.212]],.011,ice,7)
    visor.egg(s*.15,.118,-.042,.009,.019,.018,black,9,6)
    visor.egg(s*.157,.118,-.042,.004,.009,.009,alu,8,5)
    visor.line([[s*.136,.006,-.018],[s*.135,-.02,-.112],[s*.105,-.051,-.197],[s*.063,-.054,-.232]],.025,dark,8)
    visor.line([[s*.13,-.022,-.078],[s*.111,-.057,-.177],[s*.067,-.064,-.22]],.009,enamel)
    visor.line([[s*.132,.02,-.073],[s*.126,-.011,-.151],[s*.081,-.025,-.219]],.012,ice)
    visor.line([[s*.106,.211,.031],[s*.103,.219,-.033],[s*.09,.194,-.116]],.012,stone)
    visor.line([[s*.032,.236,.031],[s*.031,.239,-.033],[s*.038,.216,-.086]],.008,dark)
  }
  visor.egg(0,-.048,-.228,.091,.036,.026,ice,12,6,.59)
  visor.egg(0,-.046,-.244,.059,.026,.014,black,12,6,.61)
  for(let i=-2;i<=2;i++)visor.tube(V(.016*i,-.067,-.257),V(.021*i,-.026,-.257),.003,stone,.003,5)
  visor.finish()
  const rim=(b,x,r,hw,hr,col,n=40)=>{
    const p=[[-hw,-hr],[-hw,hr],[hw,hr],[hw,-hr],[-hw,-hr]]
    b.surface(n,p.length,(u,j,t)=>V(x+p[j][0],(r+p[j][1])*cos(t),(r+p[j][1])*sin(t)),col)
  }
  const hex=(b,x,y,z,w,r,col,n=10)=>b.tube(V(x-w,y,z),V(x+w,y,z),r,col,r,n)
  for(const front of [false,true]){
    const hub=group(root),spindle=group(hub),r=front?.372:.356
    const tire=part(front?'29 · stud tire':'27.5 · stud tire',spindle,rubber)
    const p=[[-.016,-.063],[-.029,-.051],[-.034,-.034],[-.032,-.023],[-.026,-.014],[-.013,-.009],
      [.013,-.009],[.026,-.014],[.032,-.023],[.034,-.034],[.029,-.051],[.016,-.063],[-.016,-.063]]
    tire.surface(56,p.length,(u,j,t)=>V(p[j][0],(r+p[j][1])*cos(t),(r+p[j][1])*sin(t)),
      (u,j,t)=>j===2||j===9?(cos(2*t+.13)>.756?0xd4cba7:0x25292b):j===1||j===10?clay:0x12191e)
    for(let i=0;i<50;i++){
      for(let j=-1;j<=1;j++){
        const t=(i+(j?.48:0))*TAU/50,s=sin(t),c=cos(t)
        const rad=V(0,c,s),dir=V(0,-s,c)
        const pos=rad.clone().multiplyScalar(r-(j?.013:.006)).addScaledVector(left,j*.025)
        tire.lug(pos,V(j?.009:.014,0,0).addScaledVector(dir,.004*(j||1)),rad.multiplyScalar(.006).addScaledVector(left,j*.004),dir.multiplyScalar(j?.009:.01),i%9===1?0x444d53:0x192029)
      }
    }
    tire.finish()
    const m=part(front?'29 · rotor & spokes':'27.5 · rotor & cassette',spindle,rod)
    rim(m,0,r-.067,.018,.011,dark,52)
    for(const s of [-1,1]){
      rim(m,s*.018,r-.07,.0016,.002,(u,j,t)=>sin(t*3)>.58?enamel:stone,52)
      hex(m,s*.033,0,0,.004,.031,stone,16)
      for(let j=0;j<14;j++){
        const t=TAU*(j+.22*s)/14,b=t+s*(j%2?.52:-.52)
        m.tube(V(s*.033,.026*cos(t),.026*sin(t)),V(s*.012,(r-.06)*cos(b),(r-.06)*sin(b)),.00148,j%3===1?iron:stone,.0011,4)
        m.tube(V(s*.012,(r-.086)*cos(b),(r-.086)*sin(b)),V(s*.012,(r-.071)*cos(b),(r-.071)*sin(b)),.0028,iron,.0021,5)
      }
    }
    hex(m,0,0,0,.081,.011,iron);hex(m,0,0,0,.032,.022,coral)
    hex(m,-.045,0,0,.003,.044,iron)
    rim(m,-.047,.094,.002,.009,(u,j,t)=>sin(25*t)>.6?0x596368:alu)
    for(let k=0;k<7;k++){
      const t=TAU*k/7
      m.tube(V(-.045,.026*cos(t),.026*sin(t)),V(-.047,.091*cos(t+.45),.091*sin(t+.45)),.012,stone,.005,5)
    }
    if(!front){
      for(let i=0;i<7;i++)rim(m,.035+i*.005,.1-i*.0106,.0016,.005,i<4?stone:iron,26)
      for(let i=0;i<6;i++){
        const t=TAU*i/6
        m.tube(V(.067,.017*cos(t),.017*sin(t)),V(.034,.098*cos(t+.19),.098*sin(t+.19)),.007,iron,.004,5)
      }
    }
    m.finish()
    wheels.push({hub,spindle,r,front,contact:V()})
  }
  const b=part('Glacier · top tube, bottom bracket and rocker',frame,gear)
  b.tube(low,stem,.039,aqua,.034,14)
  b.tube(V(0,.877,-.393),V(0,.964,-.35),.04,enamel,.037,14)
  b.tube(V(0,.946,-.351),V(0,.728,.108),.032,enamel,.022,12)
  b.tube(V(0,.731,.094),post,.022,enamel,.018,10)
  b.tube(V(0,.72,.11),V(0,.564,.25),.017,aqua,.015,9)
  b.tube(post,bb,.021,aqua,.028,12)
  b.tube(V(0,.901,-.376),V(0,.794,-.346),.036,aqua,.042,14)
  const d0=V(0,.796,-.347),d1=V(0,.377,.038)
  b.tube(d0,d1,.042,enamel,.037,12)
  b.tube(d1,bb,.037,enamel,.043,12)
  b.tube(V(0,.362,.021),V(0,.324,.184),.031,black,.031,9)
  for(let i=0;i<5;i++){
    const t=.26+i*.069
    b.tube(d0.clone().lerp(d1,t),d0.clone().lerp(d1,t+(i===0?.052:.029)),.043,i===0?ice:dark,.042,12)
  }
  hex(b,0,bb.y,bb.z,.053,.043,black,14)
  hex(b,0,.436,.218,.052,.029,stone,12)
  hex(b,0,.603,.266,.048,.025,dark,12)
  // Compact shock mount and low dropper post leave room to move rearward.
  b.tube(V(0,.674,.277),V(0,.773,.303),.025,black,.023,12)
  b.tube(V(0,.73,.293),V(0,.812,.314),.015,iron,.015,10)
  b.line([[0,.8,.226],[0,.789,.306],[0,.811,.401]],.009,stone)
  b.hull([[.152,.004,.806,.002],[.17,.019,.81,.014],[.248,.024,.812,.017],[.33,.053,.82,.023],[.389,.066,.827,.024],[.422,.056,.832,.017],[.429,.003,.831,.002]],(u,j,a)=>cos(a)<0?stone:dark,.71)
  b.tube(V(-.034,.83,.429),V(.034,.83,.429),.005,coral)
  b.finish()
  const bars=part('Glacier · riser bar & hydraulic lines',steer,rod)
  bars.tube(stem,V(0,1.039,-.314),.025,stone,.021,12)
  bars.tube(V(0,1.026,-.32),V(0,1.029,-.38),.022,black,.019,9)
  bars.tube(V(-.088,1.029,-.379),V(.088,1.029,-.379),.019,stone,.019,10)
  for(const s of [-1,1]){
    const handle=V(.348*s,1.076,-.307)
    grips.push(handle)
    bars.line([[s*.065,1.03,-.38],[s*.122,1.046,-.374],[s*.179,1.063,-.353],[s*.391,1.079,-.294]],.014,dark,8)
    bars.tube(V(s*.284,1.07,-.326),V(s*.394,1.079,-.292),.019,black,.019,10)
    bars.tube(V(s*.392,1.079,-.292),V(s*.399,1.079,-.29),.019,coral,.018,8)
    bars.line([[.269*s,1.064,-.332],[.267*s,1.033,-.378],[.322*s,1.03,-.366]],.006,stone,5)
    bars.egg(.268*s,1.055,-.342,.016,.023,.029,dark,8,5)
    bars.line([[.262*s,1.045,-.35],[.235*s,1.034,-.432],[.124*s,.989,-.497],[-.047*s,.909,-.469],[-.06*s,.814,-.357],[-.032*s,.805,-.305]],.0037,black,5)
  }
  for(const [z,y] of [[-.414,.836],[-.343,.983]]){
    bars.tube(V(-.078,y,z),V(.078,y,z),.022,black,.022,10)
  }
  // Double bridge above the front tread and a short mud flap.
  bars.line([[-.072,.674,-.478],[-.074,.738,-.474],[-.05,.775,-.462],[0,.784,-.46],[.05,.775,-.462],[.074,.738,-.474],[.072,.674,-.478]],.015,dark,7)
  bars.hull([[-.543,.05,.771,.004],[-.473,.06,.769,.006],[-.397,.058,.738,.005],[-.322,.045,.684,.004]],black,.52,9)
  bars.finish()
  const crank=part('Glacier · chainring & cranks',pedals,rod)
  pedals.position.copy(bb)
  hex(crank,0,0,0,.094,.019,iron)
  rim(crank,.06,.065,.004,.008,stone,32)
  for(let i=0;i<4;i++){
    const t=TAU*(i+.16)/4
    crank.tube(V(.06,0,0),V(.06,.061*sin(t),.061*cos(t)),.012,black,.006,6)
  }
  for(const s of [-1,1]){
    crank.tube(V(.084*s,0,0),V(.098*s,0,-s*.165),.017,dark,.012,9)
    hex(crank,s*.112,0,-s*.165,.022,.008,alu,8)
    const foot=group(frame),shoe=boot(foot,s,'mtb')
    shoe.scale.set(.89,.79,.909)
    shoe.position.set(0,.009,.071)
    feet.push({foot,shoe})
    const pedal=part('Glacier · pinned flat pedal',foot,rod)
    for(const q of [-1,1]){
      pedal.tube(V(q*.049,0,-.059),V(q*.049,0,.059),.008,coral)
      pedal.tube(V(-.052,0,q*.054),V(.052,0,q*.054),.008,coral)
    }
    pedal.tube(V(-.05,0,0),V(.05,0,0),.009,stone)
    pedal.finish()
    // Axle and crown constrain the fork. Slider length varies, not the
    // distance between the steering tube, riser bar and stems.
    const f=part('Glacier · telescopic fork',root,rod)
    f.loft([[0,.017,.017],[.044,.025,.025],[.222,.022,.022],[.285,.023,.023],[.302,.024,.024],
      [.311,.025,.025],[.32,.021,.021],[.322,.017,.017],[.641,.017,.017],[.689,.018,.018],[.697,.014,.014]],
      (u,j)=>j===3?enamel:j===4?ice:j===7||j===8?gold:j===10?coral:dark,12)
    f.tube(V(-.013,0,0),V(.013,0,0),.022,black)
    f.tube(V(0,0,0),V(.02*s,0,0),.011,iron,.011,6)
    const rail=part('Glacier · rear triangle',root,gear)
    rail.tube(V(0,0,0),V(0,.433,0),.012,aqua,.019,9)
    rail.tube(V(0,.047,0),V(0,.252,0),.015,dark,.017,9)
    rail.tube(V(0,0,0),V(.03*s,0,0),.018,stone,.016,9)
    const stay=part('Glacier · rear seatstay',root,gear)
    stay.tube(V(0,0,0),V(0,.462,0),.011,enamel,.015,9)
    stay.tube(V(0,.395,0),V(0,.454,0),.016,dark,.021,8)
    forks.push({s,slider:f.finish(),rail:rail.finish(),stay:stay.finish()})
  }
  crank.finish()
  const brake=part('Glacier · caliper',wheels[0].hub,gear)
  brake.egg(-.048,.087,-.034,.018,.022,.036,coral,9,5,.61)
  brake.egg(.074,-.025,.011,.012,.028,.034,stone,8,5,.6)
  brake.tube(V(.074,-.026,.01),V(.058,-.121,-.049),.007,stone)
  hex(brake,.06,-.122,-.049,.008,.021,black)
  brake.finish()
  const belt=part('Glacier · tension side',root,rod)
  belt.tube(V(),V(0,.441,0),.004,stone,.004,6)
  const chain=part('Glacier · return side',root,rod)
  chain.tube(V(),V(0,.382,0),.004,dark,.004,6)
  const upper=belt.finish(),lower=chain.finish()
  const damper=part('Glacier · piggyback shock',root,rod)
  damper.tube(V(),V(0,.274,0),.013,alu,.013,9)
  damper.tube(V(),V(0,.106,0),.024,stone,.02,9)
  damper.surface(5,61,(u,j,t)=>{
    const a=TAU*j/10,r=.031+.006*cos(t)
    return V(r*sin(a),.042+.167*j/60+.006*sin(t),r*cos(a))
  },coral,true,true)
  for(const y of [.042,.213])damper.tube(V(0,y-.006,0),V(0,y+.006,0),.033,dark,.033,10)
  const shock=damper.finish()
  const transform=(p,obj)=>p.applyQuaternion(obj.quaternion).add(obj.position)
  function ride({run,cut,bank,load,air,turn,throttle,distance,snow,shift,cross,rib,pedal=0,grab,pulse,bend=0,change=0,unweight=0}){
    const spin=clamp(throttle)*(1-air)
    const buzz=run*(1-air)*(.003*sin(distance*2.27)+.0015*sin(distance*5.11)+.003*rib)
    const drop=.064*load+.014*bank-.019*air+.019*bend+buzz
    const pitch=.056*air+.021*grab-.035*load
    const roll=-.637*cut+.091*air*turn-.181*cross-.088*spin*cos(pedal)
    const frontY=snow?snow(0,frontZ):0,rearY=snow?snow(0,rearZ):0
    frame.rotation.set(pitch+Math.atan2(frontY-rearY,wheelbase),0,roll,'ZXY')
    frame.position.set(0,-drop+rearY*cos(roll)+rearZ*sin(frame.rotation.x),0)
    rider.position.copy(frame.position);rider.quaternion.copy(frame.quaternion)
    const angle=-.073*turn-.058*cut-.225*cross+.072*grab+.036*change
    steer.quaternion.setFromAxisAngle(axis,angle)
    steer.position.copy(stem).applyQuaternion(steer.quaternion).negate().add(stem)
    for(const w of wheels){
      const {hub,spindle,r,front}=w
      hub.quaternion.copy(frame.quaternion)
      if(front)hub.quaternion.multiply(steer.quaternion)
      const p=V(0,r+drop,front?frontZ:rearZ)
      if(front)transform(p,steer)
      hub.position.copy(transform(p,frame))
      // Project tread blocks and shoulder onto the contact plane.
      const normal=V(1,0,0).applyQuaternion(hub.quaternion)
      const side=normal.y, radial=sqrt(max(.001,1-side*side))
      const useEdge=(r-.007)*radial+abs(side)*.034>r*radial+abs(side)*.014
      const off=sign(side)*min(1,abs(side)*28)*(useEdge?.034:.014)
      const extent=(useEdge?r-.007:r)/radial
      const delta=V(0,-1,0).addScaledVector(normal,side).multiplyScalar(extent).addScaledVector(normal,-off)
      w.contact.copy(hub.position).add(delta)
      w.contact.y=(snow?snow(w.contact.x,w.contact.z):0)+(front?air*.082:0)
      hub.position.y=w.contact.y-delta.y
      spindle.rotation.x=-distance/r
    }
    const rear=wheels[0].hub,front=wheels[1].hub
    fit(shock,point(frame,0,.523,-.091),rear.position.clone().lerp(point(frame,0,.598,.263),.942),.274)
    fit(upper,point(rear,.063,.063,0),point(frame,.059,bb.y+.067,bb.z),.441)
    fit(lower,point(rear,.061,-.141,-.049),point(frame,.059,bb.y-.069,bb.z),.382)
    for(const {s,slider,rail,stay} of forks){
      const f=point(front,.072*s,0,0),r=point(rear,.072*s,0,0)
      const crown=transform(point(steer,.072*s,.997,-.339),frame)
      fit(slider,f,crown,.697)
      fit(rail,r,point(frame,.05*s,.436,.218),.433)
      fit(stay,r,point(frame,.039*s,.603,.266),.462)
    }
    pedals.rotation.x=-pedal
    const drive=sin(pedal*2)*spin
    // Stay light on the saddle. Keep the body more upright than the bike,
    // weight the outboard pedal and counter-steer with independent arms.
    // The outside hip and arms resist the frame as it tips underneath.
    // Drop the chest into a fast straight and lift it as the rider brakes.
    const tuck=run*run*(1-bank*.84)*(1-spin*.61)*(1-air)
    const center=V(-.153*cut-.068*shift+.082*spin*cos(pedal)+.058*cross-.029*change,
      1.044+.033*run-.111*load-.049*bank-.102*air+.09*spin+.036*drive+.41*pulse+buzz-.035*tuck+.025*unweight,
      .227-.068*spin+.103*load+.061*air-.043*run+.058*tuck+.033*bend)
    seat.position.copy(center);seat.rotation.set(-.24,.06*cut-.053*spin*sin(pedal),.109*cut)
    trunk.position.copy(center)
    trunk.rotation.set(-.508-.204*run-.077*spin-.182*load-.115*air-.051*cross-.154*tuck,
       -.142*turn+.142*cut+.115*shift-.048*spin*cos(pedal),.308*cut-.09*shift+.129*cross+.085*drive-.054*change,'ZXY')
    head.rotation.set(-trunk.rotation.x*.801,-.255*turn-.157*cut-.165*shift-.064*change,.239*cut,'YXZ')
    for(let i=0;i<2;i++){
      const l=limbs[i],s=l.s,{foot,shoe}=feet[i]
      foot.position.copy(point(pedals,.152*s,0,-.165*s))
      foot.rotation.set(.088+.11*spin*cos(pedal)*s-.137*load-.138*air,-.061*s,0)
      const ankle=transform(point(shoe,0,.103,0),foot)
      leg(l,ankle,point(seat,s*.106,-.022,.002),V(.191*s+.186*max(0,s*cut)*s,.157,-1),-.05*s)
      const grip=transform(grips[i].clone(),steer)
      arm(l,point(trunk,s*.214,.461,-.018),grip,V((.96+.183*max(s*cut,0))*s,.024+.261*load+.116*bank,1))
    }
  }
  const contact=(v,i)=>root.localToWorld(v.copy(wheels[i].contact))
  const shoeOrientation=i=>frame.quaternion.clone().multiply(feet[i].foot.quaternion)
  return {root,ride,contact,shoeOrientation,helmet}
}
