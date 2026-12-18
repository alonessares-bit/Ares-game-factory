import * as T from './three.module.min.js'
import {terrain} from './src/course.js'
const {abs,max,min,atan2,sin,cos,PI,exp,floor}=Math
const mix=(a,b,t)=>a+(b-a)*t
const clamp=(x,lo=0,hi=1)=>max(lo,min(hi,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
// A cross section of displaced powder rolls up from each outside edge.
// Samples are retained in world space, so a reversal leaves the previous
// plume on its own arc. The pooled geometry never joins two separate turns.
function wake(scene,low){
  const rows=low?14:24,cols=low?5:7,vertices=2*rows*cols
  const geo=new T.BufferGeometry(),faces=[]
  const xyz=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage)
  const tint=new T.BufferAttribute(new Float32Array(vertices*4),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',xyz);geo.setAttribute('color',tint)
  for(let i=0;i<rows-1;i++)for(let j=0;j<2;j++)for(let k=0;k<cols-1;k++){
    const a=(i*2+j)*cols+k,b=a+2*cols
    faces.push(a,b,a+1,b,b+1,a+1)
  }
  geo.setIndex(faces)
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false})
  mat.forceSinglePass=true
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 plume;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n plume=position;')
    shader.fragmentShader='varying vec3 plume;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float approach=smoothstep(.85,2.52,1./gl_FragCoord.w);
      float whorl=.61+.24*sin(plume.x*17.+plume.z*11.)+.16*cos(plume.y*29.+plume.z*7.+plume.x*18.);
      diffuseColor.a*=approach*whorl;
      #include <opaque_fragment>`)
  }
  const mesh=new T.Mesh(geo,mat)
  mesh.name='Snow · powder curl';mesh.frustumCulled=false;scene.add(mesh)
  const samples=Array.from({length:rows},()=>[{},{}])
  let count=0,head=0,time=0,previous=-1
  return (dt,contacts,slope,speed,edge,pressure,impact,touch)=>{
    time+=dt
    if(touch){
      if(time-previous>.13)count=0
      if(time-previous>=(low?.023:.013)){
        head=(head+1)%rows;count=min(count+1,rows);previous=time
      }
      for(let j=0;j<2;j++){
        const dot=samples[head][j],v=contacts[j],sign=j?1:-1,q=-v.z
        dot.x=v.x;dot.y=terrain(v.x,q);dot.d=q;dot.t=time
        dot.v=speed*.38;dot.pitch=slope[j];dot.turn=sign
        dot.energy=clamp(.06+pressure*(.58-.44*sign*edge)+impact*1.47,0,1.74)
        dot.fracture=.91+.11*sin(q*3.7)+.07*cos(q*8.3)
      }
    }
    if(time-previous>.38)count=0
    mesh.visible=count>1
    if(!mesh.visible)return
    for(let i=0;i<count;i++)for(let j=0;j<2;j++){
      const dot=samples[(head+rows-i)%rows][j],age=time-dot.t
      const f=clamp(age/.35),e=dot.energy,dx=(.42+e*6.8)*age
      const z=dot.d+dot.v*age,y=dot.y+dot.pitch*dot.v*age
      const alpha=clamp(e*1.15)*clamp(1-f*f)*clamp((count-i-1)*.5)
      const wave=(.06+e*(.18+1.04*sin(PI*f)))*dot.fracture
      for(let k=0;k<cols;k++){
        const u=k/(cols-1),id=(i*2+j)*cols+k
        const side=dot.turn*(.016+dx*(.31+u)+u*.093)
        const rise=sin(u*2.33)*wave*(1-.45*f)
        xyz.setXYZ(id,dot.x+side,y+rise-.019-f*f*.27,-z)
        const light=.36+.47*sin(PI*u)+.12*dot.fracture
        tint.setXYZW(id,light*.96,light*.91+.096,.83+light*.17,alpha*(1-smooth(u))*.56*(.22+.78*smooth(u*4)))
      }
    }
    geo.setDrawRange(0,(count-1)*2*(cols-1)*6)
    xyz.needsUpdate=tint.needsUpdate=true
  }
}

// Each particle retains its own take-off velocity in world space. Two pairs
// of dark and bright ribbons follow the same snow contact points as the skis.
export function spray(scene,rand,low,pixelScale){
  const curl=wake(scene,low)
  const count=low?430:1792,particles=Array.from({length:count},()=>({age:1}))
  let cursor=0,budget=0,previous=null,slot=0
  const geometry=new T.BufferGeometry()
  const coords=new T.BufferAttribute(new Float32Array(count*3),3),size=new T.BufferAttribute(new Float32Array(count*2),2)
  coords.setUsage(T.DynamicDrawUsage);size.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',coords);geometry.setAttribute('params',size)
  const points=new T.Points(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{pixelScale,silt:{value:0}},
    vertexShader:`attribute vec2 params; uniform float pixelScale; varying float a;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
      gl_PointSize=pixelScale*min(153.,params.x/max(.4,-p.z));
      a=params.y*smoothstep(.42,1.26,-p.z);}`,
    fragmentShader:`uniform float silt;varying float a;void main(){
      vec2 q=(gl_PointCoord-.5)*2.;
      // A wind-sheared fan of snow dust with a soft broken edge.
      q.y+=.23*q.x;
      q.x*=.84+.12*q.y;
      float t=dot(q,q);
      if(t>1.)discard;
      float snow=clamp(a*1.6,0.,1.);
      float textureNoise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      vec3 light=mix(vec3(.73,.835,.99),vec3(1.14,.96,.741),clamp(.58-.5*q.y-.23*q.x,0.,1.));
      light=mix(light,vec3(.32,.226,.16),silt);gl_FragColor=vec4(light*(1.05+snow),a*(.41+1.47*textureNoise)*pow(1.-t,mix(2.1,.83,snow)));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
  }))
  points.frustumCulled=false;scene.add(points)
  // A narrow cobalt trough and its raised sunward lip share one draw call.
  // Distances follow the actual articulated tail contact on each side.
  const buffer=new T.BufferGeometry(),samples=low?91:194,per=24
  const v=new T.BufferAttribute(new Float32Array(samples*per*3),3).setUsage(T.DynamicDrawUsage)
  const ink=new T.BufferAttribute(new Float32Array(samples*per*4),4).setUsage(T.DynamicDrawUsage)
  const shade=new T.Color(0x536e93),crest=new T.Color(0xfafcff)
  for(let i=0;i<v.count;i++){
    const color=i%12<6?shade:crest
    ink.setXYZW(i,color.r,color.g,color.b,0)
  }
  buffer.setAttribute('position',v);buffer.setAttribute('color',ink);buffer.setDrawRange(0,0)
  const lines=new T.Mesh(buffer,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
  lines.frustumCulled=false;scene.add(lines)
  let written=0
  const contacts=[new T.Vector3(),new T.Vector3()]
  const slopeAt=[0,0]
  const samplesAt=[new Float32Array(20),new Float32Array(20)]
  let frame=0
  const advance=(dt,skier,edge,impact,air,speed,transfer,cycle=false,trailDust=0,brake=0)=>{
    points.material.uniforms.silt.value+=clamp(dt*17)*((cycle?trailDust:0)-points.material.uniforms.silt.value)
    const leaving=air&&previous!==null
    const pressure=(abs(edge)*clamp((speed-3)*.067,.38,1.17)+.25*abs(transfer))*(cycle?.32:.93)+brake*1.35
    if(!air||leaving){
      if(!leaving)skier.contacts(contacts,edge)
      if(leaving)impact=.88
      if(leaving||impact>.99)budget+=low?23:61
      const pair=samplesAt[frame++%2]
      for(let j=0;j<2;j++){
        const a=contacts[j],q=-a.z
        slopeAt[j]=clamp((terrain(a.x,q+.34)-terrain(a.x,q-.34))/.68,-1,.72)
        const side=j?1:-1,load=clamp(pressure*(.69-.41*side*edge)+impact*.58)
        const crust=.94+.09*sin(8.7*q+j)+.06*sin(17.2*q-j)
        pair[18+j]=(cycle?.185+.071*load:.129+.273*load)*crust*(1.-.957*points.material.uniforms.silt.value)
        const cut=(cycle?.029:.021+.035*load)*crust
        for(let k=0;k<3;k++){
          const x=a.x+side*(k===0?-cut:k===1?cut:cut+.011+.028*load)
          const off=j*9+k*3
          pair[off]=x;pair[off+1]=terrain(x,q)+.018;pair[off+2]=-q
        }
      }
      if(previous&&Math.abs(previous[2]-pair[2])>4)previous=null
      if(previous){
        for(const base of [0,9])for(const k of [base,base+3]){
          const push=(p,i)=>{
            ink.setW(slot,p[base===0?18:19]*(k===base?1:.78))
            v.setXYZ(slot++,p[i],p[i+1],p[i+2])
          }
          push(previous,k);push(previous,k+3);push(pair,k)
          push(pair,k);push(previous,k+3);push(pair,k+3)
        }
        written=min(v.count,written+per)
        buffer.setDrawRange(0,written);slot%=v.count;v.needsUpdate=ink.needsUpdate=true
      }
      previous=leaving?null:pair
      budget+=dt*(low?.47:1)*((cycle?129:312)+(cycle?2490:4430)*pressure+impact*(cycle?1110:3220))
      while(budget>=1){
        budget--
        const side=abs(edge)>.2&&rand()<.79?-Math.sign(edge):rand()<.5?-1:1
        const ski=contacts[cycle?0:side<0?0:1],a=ski.x+side*rand()*.083,d=-ski.z-rand()*.22
        const small=rand()<(cycle?.873:.909),energy=.18+pressure+impact*1.23
        const p=particles[cursor++%count]
        const momentum=speed*(.31+rand()*.524)
        // Carry the downhill component of the ski's velocity into the spray.
        const slope=slopeAt[cycle?0:side<0?0:1]
        Object.assign(p,{x:a,y:pair[(cycle?0:side<0?0:9)+4]+.041+slope*(d+ski.z),d,age:0,ttl:.21+rand()*.38,
          vx:side*(.81+rand()*6.52*energy),vy:.52+rand()*(cycle?3.73:5.44)*energy+momentum*slope,vz:momentum,
          r:small?2.62+rand()*9.6:75+rand()*174,opacity:small?.854:.157})
      }
    }else previous=null
    curl(dt,contacts,slopeAt,speed,edge,pressure,impact,!cycle&&(!air||leaving))
    particles.forEach((p,i)=>{
      if(p.age>=1)return
      p.age=min(1,p.age+dt/p.ttl)
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy-=9.81*dt;p.d+=dt*p.vz
      coords.setXYZ(i,p.x,p.y,-p.d)
      size.setXY(i,p.r*(.55+1.45*p.age),p.opacity*(1-p.age))
    })
    size.needsUpdate=coords.needsUpdate=true
  }
  advance.clear=()=>{
    previous=null;written=slot=frame=cursor=budget=0;buffer.setDrawRange(0,0)
    for(const p of particles)p.age=1
    size.array.fill(0);size.needsUpdate=true
    curl(.51,contacts,slopeAt,0,0,0,0,false)
  }
  return advance
}
// Preserve scene-referred luminance until the final display transform. A
// single depth-aware pass replaces the radial blur that smeared near facades.
export function lens(renderer,low){
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  if(low||!hdr)return null
  const target=new T.WebGLRenderTarget(1280,720,{samples:4,type:T.HalfFloatType,
    depthTexture:new T.DepthTexture(1280,720,T.UnsignedIntType)})
  const screen=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,1)
  // Downsampled radiance around sunlit metal and lamps. The threshold is
  // applied in linear light, before the film curve, keeping snow whites clean.
  const scatter=new T.WebGLRenderTarget(320,180,{type:T.HalfFloatType,depthBuffer:false})
  const pass=new T.ShaderMaterial({
    uniforms:{image:{value:target.texture},cell:{value:new T.Vector2()}},depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;uniform sampler2D image;uniform vec2 cell;
      void main(){
       vec3 total=vec3(0.);
       for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
        vec3 p=texture2D(image,v+vec2(float(i),float(j))*cell).rgb;
        float energy=max(max(p.r*.88,p.g),p.b*.81);
        total+=p*smoothstep(.80,2.45,energy);
       }
       gl_FragColor=vec4(total/9.,1.);
      }`
  })
  const mat=new T.ShaderMaterial({
    uniforms:{soft:{value:scatter.texture},frame:{value:target.texture},zMap:{value:target.depthTexture},pixel:{value:new T.Vector2()},frustum:{value:new T.Vector4()},amount:{value:0},spanRig:{value:1},prevClip:{value:new T.Matrix4()},hold:{value:new T.Vector4()}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
    uniform sampler2D frame,zMap,soft;uniform mat4 prevClip;uniform vec4 hold;
    uniform vec2 pixel;uniform vec4 frustum;uniform float amount,spanRig;varying vec2 vUv;
    vec3 positionAt(vec2 uv){
      float z=frustum.z/(frustum.w-textureLod(zMap,uv,0.).r);
      return vec3((uv*2.-1.)*frustum.xy,-1.)*z;
    }
    // Sample a small hemisphere in metres. Reject depth jumps behind thin
    // objects and use the nearer of the two neighbouring tangents at edges.
    float contact(float noise){
      vec3 p=positionAt(vUv);
      if(-p.z>74.)return 1.;
      vec3 q=positionAt(vUv+vec2(pixel.x,0))-p;
      vec3 r=p-positionAt(vUv-vec2(pixel.x,0));
      vec3 a=positionAt(vUv+vec2(0,pixel.y))-p;
      vec3 b=p-positionAt(vUv-vec2(0,pixel.y));
      vec3 normal=normalize(cross(abs(q.z)<abs(r.z)?q:r,abs(a.z)<abs(b.z)?a:b));
      float radius=clamp(-p.z*.065,.16,1.35);
      float span=min(.064,radius/(-2.*p.z*frustum.y));
      float phase=noise*6.283185;
      vec2 dir=vec2(cos(phase),sin(phase));
      vec2 spread=span*vec2(pixel.x/pixel.y,1.);
      float occlusion=0.;
      for(int i=0;i<16;i++){
        float t=(float(i)+.9)/16.;
        vec3 v=positionAt(vUv+dir*spread*(.048+t*t))-p;
        float d=max(.00001,length(v));
        float h=dot(normal,v)/d;
        occlusion+=max(h-.13,0.)*(1.-smoothstep(.2,1.,d/radius))*smoothstep(.003,.022,d);
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
      return max(.45,1.-occlusion*(1.52/16.)*(1.-smoothstep(38.,74.,-p.z)));
    }
    // Rigid-scene velocity from depth and the actual two camera poses.
    // Use the player's projected location to leave the moving rig sharp.
    // Do not integrate background taps through the silhouette of a gate.
    vec3 shutter(vec3 center,float noise){
      if(amount<=0.)return center;
      float raw=textureLod(zMap,vUv,0.).r;
      float z=frustum.z/(frustum.w-raw);
      vec4 reproject=prevClip*vec4(vUv*2.-1.,raw*2.-1.,1.);
      vec2 velocity=0.5*(reproject.xy/max(.2,reproject.w)+1.)-vUv;
      // Camera-space envelope around the athlete. Spokes and poles need
      // vertical travel as well as shoulder width. Reject occluded samples.
      vec2 d=(vUv-hold.xy)*vec2(frustum.x/frustum.y,1.)/hold.w;
      float zone=length(vec2(d.x/(.62*spanRig),max(0.,abs(d.y)-.39)*1.47));
      float nearBody=1.-smoothstep(.53,1.53,abs(z-hold.z)/spanRig);
      float athlete=(1.-smoothstep(.71,1.24,zone))*nearBody;
      float side=smoothstep(.051,.51,abs(vUv.x-.5)+.125*abs(vUv.y-.49));
      float nearSnow=1.-smoothstep(.03,.38,vUv.y);
      float outer=max(side,nearSnow);
      float weight=(.14+outer*1.085)*(1.-athlete)*(1.-.963*smoothstep(12.,85.,z));
      vec2 flow=velocity*amount*weight;
      float lengthPx=length(flow/pixel);
      if(lengthPx<.52)return center;
      float maxLen=mix(5.,49.,outer)*min(1.24,.00104/pixel.y);
      flow*=min(1.,maxLen/max(.1,lengthPx));
      float taps=lengthPx>13.?15.:7.;
      vec3 sum=center*.91;float total=.91;
      for(int i=0;i<15;i++){
        if(float(i)>=taps)break;
        float t=(float(i)+.165+.67*noise)/taps-.38;
        vec2 pos=vUv+flow*t;
        float other=frustum.z/(frustum.w-textureLod(zMap,pos,0.).r);
        float occluded=smoothstep(.056,.29,abs(z-other)/max(.48,z));
        float w=(1.-occluded)*(1.-(t-.12)*(t-.12)*1.27);
        sum+=textureLod(frame,pos,0.).rgb*w;total+=w;
      }
      return mix(center,sum/total,smoothstep(.36,2.,lengthPx));
    }

    void main(){
      vec2 ray=vUv-vec2(.5,.535);
      float ring=smoothstep(.19,.68,length(ray*vec2(1.15,.87)));
      float n=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      vec3 rgb=texture2D(frame,vUv).rgb;
      vec3 neighbours=.25*(texture2D(frame,vUv+pixel.xy).rgb+texture2D(frame,vUv-pixel.xy).rgb+
                      texture2D(frame,vUv+vec2(-pixel.x,pixel.y)).rgb+texture2D(frame,vUv+vec2(pixel.x,-pixel.y)).rgb);
      rgb+=clamp((rgb-neighbours)*.18,-rgb*.24,vec3(.045));
      rgb=shutter(rgb,n);
      float l=dot(rgb,vec3(.2126,.7152,.0722));
      rgb=mix(vec3(l),rgb,1.019);
      rgb=max(vec3(0.),rgb)*contact(n)*(1.018-ring*.155);
      vec3 haze=texture2D(soft,vUv).rgb*.18;
      vec2 tap=vec2(.24,.71);
      for(int i=0;i<18;i++){
        float t=(.5+float(i))/18.;
        haze+=texture2D(soft,vUv+tap*pixel*vec2(38.,38.)*t).rgb*.04555;
        tap=mat2(-.73737,.67549,-.67549,-.73737)*tap;
      }
      rgb+=haze*vec3(.192,.144,.103);
      gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(n-.5)*.009;
    }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  screen.add(quad)
  const last=new T.Matrix4(),hold=new T.Vector3()
  let valid=false
  return {
    resize(w,h){target.setSize(w,h);scatter.setSize(Math.ceil(w/5),Math.ceil(h/5));pass.uniforms.cell.value.set(1.48/w,1.48/h);mat.uniforms.pixel.value.set(1/w,1/h)},
    render(scene,camera,amount,dt=0,subject=null,spanRig=1){
      const far=camera.far,near=camera.near,m=camera.projectionMatrix.elements
      mat.uniforms.frustum.value.set(1/m[0],1/m[5],far*near/(far-near),far/(far-near))
      camera.updateMatrixWorld()
      // Use a fixed shutter time, independent of the display refresh rate.
      // Seed the first frame after a camera cut and on a still inspection.
      const live=amount>0&&dt>0&&dt<.079&&subject
      mat.uniforms.spanRig.value=spanRig
      mat.uniforms.amount.value=valid&&live?Math.min(1.68,amount/dt):0
      mat.uniforms.prevClip.value.copy(last).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
      last.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      valid=!!live
      if(live){
        hold.copy(subject).applyMatrix4(camera.matrixWorldInverse)
        const z=Math.max(.3,-hold.z)
        hold.applyMatrix4(camera.projectionMatrix)
        mat.uniforms.hold.value.set(hold.x*.5+.5,hold.y*.5+.5,z,.64*m[5]/z)
      }
      renderer.setRenderTarget(target);renderer.render(scene,camera)
      quad.material=pass;renderer.setRenderTarget(scatter);renderer.render(screen,cam)
      quad.material=mat;renderer.setRenderTarget(null);renderer.render(screen,cam)
    },
    dispose(){target.dispose();scatter.dispose();pass.dispose();mat.dispose();quad.geometry.dispose()}
  }
}

