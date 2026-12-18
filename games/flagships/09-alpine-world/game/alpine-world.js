import {valley} from './valley06.js'
import {hamlet} from './village.js'
import {chairlift} from './lift.js'
import {icefall} from './icefall.js'
import {frostMap,mountainSurface,glacierShader} from './geology.js'
import {width,rows,heights} from './alpine-massif.js'

import {datum,centre,terrain,narrows,lip,TAKE,smooth as blend} from './src/course.js'
const {sin,cos,abs,PI,max,min,floor}=Math
export const mobile=typeof matchMedia==='function'&&matchMedia('(pointer:coarse) and (max-width:1100px)').matches
export async function mountainImage(){
  const baked=new Image()
  baked.src=(mobile?'./alpine-crags-lite.jpg':'./alpine-crags.jpg')
  await baked.decode()
  return baked
}
export function world(T,scene,baked){
  const makeMap=(size,paint)=>{
    const c=document.createElement('canvas');c.width=c.height=size
    const g=c.getContext('2d');paint(g,size)
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4
    return tex
  }
  let seed=51
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const noise=makeMap(256,(g,n)=>{
    const px=g.createImageData(n,n)
    for(let i=0;i<px.data.length;i+=4){
      const a=rnd()*256;px.data.set([a,a,a,255],i)
    }
    g.putImageData(px,0,0)
  })
  noise.colorSpace=T.NoColorSpace
  const sky=new T.Mesh(new T.SphereGeometry(3400,48,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{grain:{value:noise},dusk:{value:0}},
    vertexShader:`varying vec3 vRay;
      void main(){ vRay=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec3 vRay;uniform sampler2D grain;uniform float dusk;
      float n(vec2 p){return texture2D(grain,p/256.,-8.).r;}
      void main(){
        vec3 d=normalize(vRay);
        vec3 sunDir=normalize(vec3(-.387,.148,-.89));
        float e=max(0.,d.y);
        float s=length(d-sunDir);
        float light=exp(-s*4.35);
        vec3 blue=mix(vec3(.52,.652,.815),vec3(.034,.176,.448),smoothstep(-.103,.153,e));
        blue=mix(blue,vec3(.029,.126,.355),smoothstep(.17,.7,e));
        vec2 p=d.xz/max(.104,e+.081)*vec2(1.65,3.62);
        p.y+=.64*n(p*.7)+.39*p.x+.28*n(p*1.86);
        float f=.48*n(p)+.235*n(p*2.3)+.15*n(p*4.5)+.081*n(p*9.)+.054*n(p*19.);
        float clouds=smoothstep(.562,.741,f)*smoothstep(.083,.202,e);
        blue=mix(blue,mix(vec3(1.35,.76,.49),vec3(.91,.8,.69),smoothstep(.08,.4,e)),clouds*.381);
        blue+=vec3(1.,.513,.093)*(.329*light+3.49*exp(-s*24.));
        float az=atan(d.y-sunDir.y,d.x-sunDir.x);
        float gleam=pow(abs(cos(az*6.)),27.)*.2+pow(abs(cos(az*4.)),61.)*.27;
        blue+=vec3(1.,.391,.061)*((.018+gleam*.115)/max(.001,s)-.006)*smoothstep(.0,.04,e);
        blue+=vec3(9.,7.8,4.65)*(1.-smoothstep(.008,.011,s));
        float star=smoothstep(.997,1.,n(floor(d.xz*963.+d.y*130.)))*smoothstep(.1,.42,e);
        vec3 polar=mix(vec3(.92,.42,.34),vec3(.108,.255,.534),smoothstep(.0,.143,e));
        polar=mix(polar,vec3(.029,.041,.166),smoothstep(.128,.523,e))+.76*star+vec3(.28,.047,.01)*light;
        polar+=vec3(.07,.57,.5)*sin(3.14*clamp((e-.13-sin(d.x*9.)*.052)*3.15,0.,1.))*smoothstep(.16,.61,f)*.68;
        polar+=vec3(.28,.73,.9)*(.5*exp(-s*12.)+.48*(1.-smoothstep(.013,.016,s)));
        gl_FragColor=vec4(mix(blue,polar,dusk),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      }`
  }))
  sky.renderOrder=-100
  scene.add(sky)
  // Same polar grid and UVs as EveningCirque.blend. Follow only part of the
  // descent so that mountain silhouettes shift behind the much faster treeline.
  const packed=Uint8Array.from(atob(heights),ch=>ch.charCodeAt(0))
  const y=new DataView(packed.buffer), pos=[],uv=[],indices=[]
  // Concentrate additional survey samples in the central basin and col.
  // Single index list on both sides of an LOD boundary avoids cracks.
  const step=mobile?4:2
  const grid=(n,l,r)=>{
    const a=[]
    for(let i=0;i<n;i+=!mobile&&i>=l&&i<r?1:step)a.push(i)
    return a
  }
  const azimuths=grid(width,416,690),radii=grid(rows,134,202),span=azimuths.length
  for(const j of radii)for(const i of azimuths){

    const k=i+j*width,u=i/(width-1),v=j/(rows-1),a=u*4.8-2.4,r=65+2665*v
    pos.push(sin(a)*r,y.getInt16(2*k,true)/32,-cos(a)*r)
    uv.push((u*(baked.width-1)+.5)/baked.width,(v*(baked.height-1)+.5)/baked.height)
    const b=pos.length/3-1
    if(i&&j)indices.push(b-span-1,b-span,b,b-span-1,b,b-1)
  }
  const massif=new T.BufferGeometry()
  massif.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  massif.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  massif.setIndex(indices)
  const rockTex=new T.Texture(baked);rockTex.needsUpdate=true
  rockTex.colorSpace=T.SRGBColorSpace;rockTex.anisotropy=8
  const crags=new T.Mesh(massif,new T.MeshBasicMaterial({map:rockTex,fog:false,side:T.DoubleSide}))
  crags.scale.y=.826
  const mineral=frostMap(T,mobile)
  mountainSurface(crags.material,mineral,sky.material.uniforms.dusk,mobile)
  scene.add(crags)
  // Seed treelines directly on the triangular polar DEM, in discontinuous
  // drifts. Each spruce keeps the same mountain-space root as the ski run
  // descends. The nearest grove is hundreds of metres from the skier.
  valley(T,crags,mobile,sky,y,width,rows,step)
  const shards=icefall(scene,mobile,mineral)
  const pisteMap=makeMap(1024,(g,n)=>{
    g.fillStyle='#eff6ff';g.fillRect(0,0,n,n)
    for(let i=0;i<4400;i++){
      const x=rnd()*n,y=rnd()*n
      g.fillStyle=i%2?'#9bb4da19':'#ffffff7a'
      g.beginPath();g.ellipse(x,y,rnd()*1.9,rnd()*13,.05,0,2*PI);g.fill()
    }
    g.save();g.beginPath();g.rect(.14*n,0,n*.72,n);g.clip()
    for(let i=0;i<8;i++){
      const x=rnd()*n,p=rnd()*PI*2,r=40+rnd()*135
      for(const add of [-9,9])for(const diff of [0,2.8]){
        for(let wrap=-1;wrap<=1;wrap++){
          g.beginPath()
          for(let y=0;y<=n;y+=2)g.lineTo(x+n*wrap+add+diff+r*sin(y/n*2*PI+p),y)
          g.strokeStyle=diff?'#ffffff73':'#82a1c831';g.lineWidth=diff?2:3;g.stroke()
        }
      }
    }
    g.restore()
  })
  // A 3.2 m repeat of fractured shale and sand. RG are relief and tone,
  // B marks exposed faces, A retains ambient occlusion under each chip.
  const takeoff={value:0},trail={value:0},gravel={value:noise}
  function scree(){
    const n=mobile?256:512,buf=new Uint8Array(n*n*4),unit=n/512
    let seed=994761
    const draw=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const byte=x=>max(0,min(255,x|0))
    for(let k=0;k<buf.length;k+=4){
      const grit=draw()-.5
      buf[k]=byte(72+grit*51);buf[k+1]=byte(112+(draw()-.5)*74+grit*49)
      buf[k+2]=0;buf[k+3]=255
    }
    const chips=mobile?4400:13600
    for(let t=0;t<chips;t++){
      const x=draw()*n,y=draw()*n,r=(1.12+draw()**5*5.3)*unit
      const phi=draw()*PI,cs=cos(phi),sn=sin(phi),thin=.43+draw()*.52
      const brightness=62+draw()*138,cut=.79+.52*draw(),extent=Math.ceil(r*1.42)
      for(let j=-extent;j<=extent;j++)for(let i=-extent;i<=extent;i++){
        const a=(i*cs-j*sn)/r,b=(i*sn+j*cs)/(r*thin)
        const f=max(abs(a),abs(b),abs(a*.77+b*.59)/cut,abs(b-.46*a)*.87)
        if(f>1.31)continue
        const k=4*((floor(x+i)&(n-1))+n*(floor(y+j)&(n-1)))
        if(f>1.02){buf[k+3]=min(buf[k+3],byte(104+(f-1.02)*504));continue}
        const h=byte(68+min(1,r/(4.3*unit))*(102*(1.-f*f)+48+23*a+23*b))
        if(h<buf[k])continue
        buf[k]=h;buf[k+1]=byte(brightness+32*(draw()-.5));buf[k+2]=209
        buf[k+3]=byte(255-126*max(0,(f-.61)*2.52))
      }
    }
    const map=new T.DataTexture(buf,n,n,T.RGBAFormat)
    map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;map.generateMipmaps=true;map.needsUpdate=true
    return map
  }

  const snow=new T.MeshStandardMaterial({map:pisteMap,color:0xe9efff,roughnessMap:pisteMap,bumpMap:pisteMap,bumpScale:mobile?.008:.013,roughness:.93})
  snow.onBeforeCompile=shader=>{
    shader.uniforms.takeoff=takeoff;shader.uniforms.trailOpen=trail;shader.uniforms.gravelMap=gravel
    shader.uniforms.snowNoise={value:noise};shader.uniforms.erosion={value:mineral}
    shader.vertexShader='varying vec3 ws;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nws=position;')
    shader.fragmentShader='uniform sampler2D gravelMap;uniform float trailOpen,takeoff;varying vec3 ws;uniform sampler2D snowNoise;uniform sampler2D erosion;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float exposed=0.,roughTrail=.91,reliefTrail=0.,tyreCut=0.,apron=0.;
      if(trailOpen>1.5||(trailOpen>.5&&ws.z<=-308.&&ws.z>-704.)){
        float d=-ws.z;
        float x=ws.x-5.*sin(d*.019)-8.*sin(d*.0107)-2.35*sin(d*.031)-10.6*sin(d*.0046);
        // A continuous gravel corridor across both branches and the lips.
        float thaw=1.;
        vec2 uv=ws.xz;
        vec4 silts=texture2D(erosion,uv*vec2(.086,.041));
        vec4 scree=texture2D(erosion,uv*vec2(.267,.171));
        vec4 grit=texture2D(gravelMap,uv*.313);
        vec4 chips=texture2D(gravelMap,mat2(.094,.105,-.105,.094)*uv);
        float center=1.01*sin(d*.061)+.54*sin(d*.116+.34)+.169*sin(d*.274);
        float side=x-center;
        float scuff=.032*(scree.g-.54)+.014*(grit.r-.42);
        float r0=abs(side-.67*sin(d*.133)-.24*sin(d*.281)+scuff);
        float r1=abs(side+1.06+.97*sin(d*.147)+.26*sin(d*.261)-scuff);
        float r2=abs(side-1.41+.71*sin(d*.092+1.68)-.28*sin(d*.244)-scuff);
        float reach=min(r0,min(r1,r2));
        float smear=(1.-smoothstep(.03,.11,reach))*(.62+.58*scree.r);
        float ridge=smoothstep(.049,.109,reach)*(1.-smoothstep(.103,.148,reach));
        float rubber=1.-smoothstep(.078,.469,reach);
        float mudNoise=sin(d*1.34+.17+side*.52)+sin(d*.237+side*1.87);
        float rake=1.-smoothstep(.05,.452,abs(fract(d*7.6+.84*side+.078*scree.r)-.47));
        tyreCut=.55*ridge-smear*(.78+.21*rake)-.382*rubber;
        tyreCut*=.78+.057*mudNoise+.28*silts.r;
        float cut=clamp(.45*silts.g+.55*scree.r+.26*(grit.r-.4),0.,1.);
        float shoulder=abs(side)+.48*sin(d*.077)+.26*sin(d*.125-x*.27)+2.77*(silts.r-.5)+.751*(cut-.46);
        float width=12.7;
        float boundary=width-shoulder-.52*(grit.g-.461)-.46*(chips.b-.47);
        float shoulderMask=smoothstep(-.35,.32,boundary);
        apron=(1.-smoothstep(-.06,.94,abs(boundary+.2)))*smoothstep(.043,.48,thaw);
        float bank=smoothstep(1.03,3.58,abs(side)+.59*(silts.g-.52));
        float ice=smoothstep(.698,.837,cut+.125*silts.r+.213*(chips.g-.48)+.117*bank-.12*rubber);
        exposed=shoulderMask*(1.-(.02+.13*bank)*ice)*smoothstep(.02,.39,thaw);
        float slush=clamp(.69*apron+.47*bank*ice,0.,1.);
        vec4 damp=texture2D(erosion,vec2(.27*side+.077*sin(d*.14),d*.033));
        float runnel=smoothstep(.251,.653,damp.g*.51+.49*damp.r+.22*rubber);
        tyreCut*=(.59+.45*runnel)*max(thaw,.6*(1.-smoothstep(55.,65.,d)));
        apron*=.37+.84*chips.r;
        float pebble=clamp(.38*grit.b+.66*chips.b,0.,1.);
        float coarse=(grit.g-.47)*1.18+(chips.g-.47)*1.29;
        float stain=clamp(.68*silts.r+.46*scree.r+coarse*.38-.27*smear,0.,1.);
        vec3 earth=mix(vec3(.024,.019,.015),vec3(.356,.189,.081),stain);
        vec3 aggregate=mix(earth,vec3(.232,.214,.201),pebble*.37);
        aggregate*=1.29-.51*runnel;
        aggregate=mix(aggregate,vec3(.206,.184,.157),slush*.577);
        aggregate*=1.-.22*apron;
        float vo=grit.a*(.27+.73*chips.a);
        aggregate*=max(.18,.957+.54*coarse+.56*tyreCut+.637*(scree.g-.51)+.591*(silts.r-.49)+.377*(damp.r-.49))*vo;
        diffuseColor.rgb*=1.+.122*tyreCut-apron*.244;
        diffuseColor.rgb+=apron*vec3(.036,.018,.009);
        diffuseColor.rgb=mix(diffuseColor.rgb,aggregate,exposed);
        roughTrail=mix(.726,.968,clamp(.67+.54*stain+.35*pebble-.31*runnel-.16*smear,0.,1.));
        reliefTrail=(.053*(grit.r-.37)+.086*(chips.r-.37)+.044*(scree.g-.46)-.085)*exposed+.015*tyreCut+.042*apron;
      }

      `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,roughTrail,exposed);
      `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      if(trailOpen>.5){
        normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(reliefTrail),dFdy(reliefTrail)),faceDirection);
      }
      `).replace('#include <opaque_fragment>',`
      vec3 roadLight=outgoingLight;
      vec2 p=ws.xz;
      vec3 ray=normalize(ws-cameraPosition);
      float flake=texture2D(snowNoise,p*.293,-.48).r;
      float dune=texture2D(snowNoise,p*.0029).r;
      float fine=texture2D(snowNoise,p*vec2(.04,.014)).r;
      vec4 wind=texture2D(erosion,p*vec2(.135,.091));
      float u=p.x-5.*sin(-p.y*.019)-8.*sin(-p.y*.0107)-2.35*sin(-p.y*.031)-10.6*sin(-p.y*.0046);
      float track=1.-smoothstep(7.8,11.7,abs(u)+.34*wind.g);
      float nearField=1.-smoothstep(6.,26.,distance(ws,cameraPosition));
      // The tiller follows a single lane at a time, with a shallow overlap.
      // Dirt and worn sections break the ridges. The slope-facing edge of
      // each snow flute is brighter than the sheltered side in low sun.
      float lane=floor((u+2.15)/4.3);
      float scallop=abs(u-4.3*lane);
      float groom=smoothstep(0.,.24,2.15-scallop);
      float phase=(u+.013*sin(p.y*.59)+dune*.045+wind.g*.014+lane*.127)*87.;
      float wear=clamp(.31+.83*wind.g+.57*(flake-.46),.28,1.04);
      float rib=(.149*sin(phase)+.046*cos(phase*2.))*track*nearField*mix(.4,1.,groom)*wear*(1.-smoothstep(1.74,3.44,fwidth(phase)));
      float lip=smoothstep(.22,.82,dune)*smoothstep(.47,.8,fine);
      float shade=smoothstep(-.28,.42,sin(p.y*.119+p.x*.161+dune*1.8)+.47*cos(p.y*.212-p.x*.126));
      float key=smoothstep(.11,.57,reflectedLight.directDiffuse.r-reflectedLight.directDiffuse.b*.39);
      float sheen=pow(max(0.,dot(normalize(ray.xz),normalize(vec2(-.434,-.89)))),17.);
      float chip=wind.b*.5+wind.a*.27+flake*.23;
      float scrub=(1.-track)*(.58*(wind.g-.53)+.48*(chip-.5)+.28*(wind.r-.5));
      // Two ruts with soft lips from earlier downhill traverses. Use world
      // position to retain the phase during camera movement and shadow sweeps.
      float line=abs(abs(u-3.4*sin(.194*p.y+1.7)-1.9+.016*wind.b)-.154);
      float furrow=(.138*smoothstep(.038,.062,line)*(1.-smoothstep(.062,.098,line))-.14*(1.-smoothstep(.012,.061,line)))*nearField;
      float braid=abs(abs(u+2.75*sin(.118*p.y-.6)+.95+.018*wind.r)-.167);
      float oldCut=nearField*smoothstep(.27,.71,wind.r)*(.186*smoothstep(.04,.058,braid)*(1.-smoothstep(.058,.104,braid))-.19*(1.-smoothstep(.018,.062,braid)));
      float crystal=pow(clamp((chip-.37)*2.56,0.,1.),4.)*nearField;
      // Snow displaced by earlier edges reveals granular, polished snow.
      float cutFace=1.-smoothstep(.055,.117,min(line,braid));
      float comb=(.64+.62*wind.r+.17*wind.g)*rib*(1.-cutFace*.65)+furrow+oldCut-.047*nearField*(1.-groom)*track;
      float agate=smoothstep(.39,.79,flake+.13*(wind.r-.53));
      float grain=(agate-.5)*(.077+.151*cutFace)*nearField;
      float coldDust=(.53*chip+.47*wind.r-.46)*nearField;
      float sparkle=smoothstep(.76,.946,flake+.28*(wind.b-.51))*(.59+.41*sheen);
      outgoingLight*=mix(vec3(.972,.978,.984),vec3(1.205,1.073,.912),key);
      outgoingLight*=mix(vec3(.81,.86,.92),vec3(1.03,1.005,1.),shade);
      outgoingLight*=.639+.146*flake+.154*dune+.109*fine+comb*1.23+.249*(chip-.48)+scrub+grain+coldDust*.11;
      outgoingLight+=vec3(.042,.047,.062)*lip+vec3(.22,.195,.135)*crystal*(.11+key);
      outgoingLight+=vec3(1.,.58,.211)*sheen*(.056+.272*dune+.77*chip*chip)*(.11+.89*key);
      outgoingLight+=vec3(1.,.86,.62)*sparkle*smoothstep(.39,.73,wind.g)*1.72*(.26+key);
      outgoingLight=mix(outgoingLight,roadLight,exposed);
      // Eight metres of luminous chevrons, projected onto the actual surface.
      float runway=takeoff+p.y;
      if(runway>=0.&&runway<=8.&&abs(u)<10.){
        float chevron=abs(fract((runway-abs(mod(u+2.,4.)-2.)*.52)*.42)-.5);
        float ink=max(1.-smoothstep(.08,.14,chevron),step(9.55,abs(u)));
        outgoingLight=mix(outgoingLight,vec3(.82,1.08,.032),.22+.66*ink);
      }
      float gorge=smoothstep(1104.,1152.,-p.y)*(1.-smoothstep(1423.,1493.,-p.y));
      ${glacierShader}
      #include <opaque_fragment>`)
  }

  const columns=[]
  for(let i=-40;i<=40;i++){
    const a=abs(i)
    columns.push(Math.sign(i)*(a<26?a*.5:13+(a-26)*1.12+Math.pow((a-26)/14,4)*99))
  }
  const segLen=24, rowsPer=mobile?28:42,cols=columns.length, faces=[]
  for(let j=0;j<rowsPer;j++)for(let i=0;i<cols-1;i++){
    const k=j*cols+i
    faces.push(k,k+1,k+cols,k+1,k+1+cols,k+cols)
  }
  function segment(){
    const geom=new T.BufferGeometry(),n=cols*(rowsPer+1)
    geom.setIndex(faces)
    geom.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3))
    geom.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2))
    const mesh=new T.Mesh(geom,snow)
    mesh.receiveShadow=true;scene.add(mesh)
    return (idx)=>{
      if(mesh.userData.idx===idx)return
      mesh.userData.idx=idx
      const attr=geom.attributes
      for(let j=0;j<=rowsPer;j++){
        const d=idx*segLen+j*segLen/rowsPer
        for(let i=0;i<cols;i++){
          const u=columns[i],x=centre(d)+u,k=j*cols+i
          attr.position.setXYZ(k,x,terrain(x,d),-d)
          attr.uv.setXY(k,Math.sign(u)*min(10.3,abs(u))/24+.5,d/26)
        }
      }
      attr.position.needsUpdate=attr.uv.needsUpdate=true
      geom.computeVertexNormals();geom.computeBoundingSphere()
    }
  }
  const segments=Array.from({length:mobile?11:16},segment)
  const lift=chairlift(T,scene,mobile,rockTex),village=hamlet(scene,mobile)
  village.snow?.(snow)
  // Wisps of spindrift slide across the lip, with their own world-space
  // depth and parallax. They gather at the edges and never cover a gate.
  const fieldCount=mobile?44:128,windGeo=new T.BufferGeometry()
  const xyz=new T.BufferAttribute(new Float32Array(fieldCount*3),3).setUsage(T.DynamicDrawUsage)
  const sp=new T.BufferAttribute(new Float32Array(fieldCount*2),2).setUsage(T.DynamicDrawUsage)
  windGeo.setAttribute('position',xyz);windGeo.setAttribute('sizeAlpha',sp)
  const spindrift=new T.Points(windGeo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'attribute vec2 sizeAlpha;varying float alpha;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(67.,sizeAlpha.x/max(.6,-p.z));alpha=sizeAlpha.y*smoothstep(2.,5.,-p.z);}',
    fragmentShader:'varying float alpha;void main(){vec2 uv=gl_PointCoord-.5;uv.y=(uv.y-.12*uv.x)*2.9;float fall=max(0.,1.-dot(uv,uv)*4.);gl_FragColor=vec4(1.,.966,.91,alpha*fall*fall);}'
  }))
  spindrift.frustumCulled=false;scene.add(spindrift)
  function gusts(d,t){
    let idx=0;while(lip(idx)<d-5)idx++
    const horizon=(d>1023&&d<1104)?TAKE:lip(idx)
    const fade=1-blend((horizon-d-30)/47)
    spindrift.visible=fade>.001
    if(!spindrift.visible)return
    for(let i=0;i<fieldCount;i++){
      const f=(i*.61803+t*(.34+.16*(i%3)))%1,side=i%2?1:-1
      const dest=horizon-2.1+sin(i*.31)*2.6
      const x=centre(dest)+side*(4+4.2*sin(i*41)**2)+5.5*(f-.5)
      const h=terrain(x,dest)+.13+sin(PI*f)*(.29+.91*abs(cos(i*44)))
      xyz.setXYZ(i,x,h,-dest)
      sp.setXY(i,i%4?158:1190,fade*sin(PI*f)*(i%4?.68:.25))
    }
    xyz.needsUpdate=sp.needsUpdate=true
  }
  return {
    update(d,t,camera,blue=0,dirt=false,nextLip=-1){
      takeoff.value=nextLip
      trail.value=dirt
      if(dirt&&gravel.value===noise)gravel.value=scree()
      sky.material.uniforms.dusk.value=blue;crags.material.color.setRGB(1-.33*blue,1-.22*blue,1-.12*blue)
      sky.position.copy(camera.position)
      lift(d,t,blue);village.update(d,blue);gusts(d,t);shards(d,blue)
      crags.position.set(0,datum(d)+min(23,d*.019)-16,-d+min(105,.095*d))
      const base=floor(d/segLen)-(mobile?2:4)
      for(let i=0;i<segments.length;i++)segments[(base+i+segments.length)%segments.length](base+i)
    },
    dispose(){if(gravel.value!==noise)gravel.value.dispose();noise.dispose();mineral.dispose();village.dispose()}
  }
}



