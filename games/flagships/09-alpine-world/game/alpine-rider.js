/**
 * ALPINE / 07 • multi-discipline expedition rig, metre scale.  Local -Z is downhill.
 * One indexed, vertex-coloured surface per articulated part, plus a visor.
 * Root motion belongs to the course. Nothing here owns the render loop.
 */
import {mountainBike} from './mtb07.js'
export function createSkier(T) {
  const {sin,cos,abs,sqrt,max,min,PI,pow} = Math
  const TAU=2*PI, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
  const clamp=(x,a=0,b=1)=>max(a,min(b,x))
  const root=new T.Group(), meshes=[], materials=[], swatches=new Map()
  root.name='ALPINE / 07'
  const c=(hex)=>{
    if(!swatches.has(hex))swatches.set(hex,new T.Color(hex))
    return swatches.get(hex)
  }
  const coal=0x111d2c, night=0x142a3c, dark=0x081421, blue=0x254359, denim=0x325269
  const shell=0xf85e26, fire=0xd74719, rust=0x8b2e20, sun=0xffb429, lime=0x75f2dd
  const cream=0xfff3d4, white=0xf4f8ed, tin=0xb7c6c9, gun=0x526070, teal=0x67ddd4, acid=0xdbff35
  const pack=0x282d39, canvas=0x404553, pants=0x3b4250, seam=0x262939
  const tape=0xe2501b, ivory=0xfff3df, graphite=0x242530, gold=0xf9bd55
  // Shared tileable ripstop and scuffed hard-shell finish. Colour is sRGB.
  // Height (red) + roughness (green) stay linear even in the offline build.
  let seed=613
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const maps=[]
  function finishMaps(n,textile){
    const dye=new Uint8Array(n*n*4),relief=new Uint8Array(n*n*4)
    const layer=(data,color)=>{
      const map=new T.DataTexture(data,n,n,T.RGBAFormat)
      map.wrapS=map.wrapT=T.RepeatWrapping
      map.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace
      map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter
      map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true
      maps.push(map);return map
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const k=4*(y*n+x),a=TAU*x/n,b=TAU*y/n
      const fibre=(rand()-.5)*1.3+.32*sin((x+y)*PI*.5)+.18*cos((x-y)*PI)
      const grid=((x&31)<2||(y&31)<2)?1:0
      const ridge=sin(6*a+4*b+1.5*sin(7*b-a))*.45+cos(3*a-7*b+sin(4*a))*.29+sin(23*a+11*b)*.26
      const wear=textile?ridge*.81+fibre*.56+grid*.38:ridge*.46+fibre*.38
      const tint=clamp(239+wear*17,0,255)
      dye[k]=dye[k+1]=dye[k+2]=tint;dye[k+3]=255
      relief[k]=clamp(124+wear*76,0,255)
      relief[k+1]=clamp((textile?217:104)-wear*29,0,255);relief[k+3]=255
    }
    const bumpMap=layer(relief,false)
    return {map:layer(dye,true),roughnessMap:bumpMap,bumpMap}
  }
  const fabric=finishMaps(512,true),satin=finishMaps(256,false)
  const material=(opts)=>{
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.65,...opts})
    materials.push(m);return m
  }
  const cloth=material({...fabric,roughness:.924,bumpScale:.00118,envMapIntensity:.52})
  // Grazing skylight on the woven shell, separate from hard helmet reflections.
  cloth.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float fibre=1.-max(0.,dot(normal,normalize(vViewPosition)));
      // A restrained fabric sheen follows the light. Avoid a screen-space
      // blue outline that would stay bright when riding through tree shade.
      float bounce=pow(max(0.,dot(normal,normalize(vec3(-.59,.721,-.38)))),2.);
      // Keep warm bounce on the rucksack side of the jacket.
      float hem=smoothstep(.28,.94,fibre)*smoothstep(.0,.79,bounce);
      // Lit yarns catch the warm uphill reflection at grazing angles.
      float dye=clamp((diffuseColor.r-diffuseColor.g)*2.2,0.,1.);
      outgoingLight*=1.12;
      outgoingLight+=vec3(.071,.033,.009)*dye*(.42+fibre);
      outgoingLight+=vec3(.034,.044,.059)*pow(fibre,3.0);
      outgoingLight+=vec3(.198,.101,.047)*hem;
      outgoingLight+=diffuseColor.rgb*(vec3(.248,.171,.106)*(.56+bounce));
      outgoingLight+=fibre*fibre*(.19*outgoingLight+vec3(.012,.019,.032)+bounce*vec3(.424,.191,.058));
      #include <opaque_fragment>`)
  }
  const gear=material({...satin,roughness:1,metalness:.15,bumpScale:.00016,envMapIntensity:.63})
  const rubber=material({...fabric,roughness:1,bumpScale:.0008,envMapIntensity:.23})
  const lens=material({metalness:.59,roughness:.12,emissive:0x04122b,envMapIntensity:1.28})
  const rod=material({...satin,metalness:.46,roughness:.9,bumpScale:.00012})
  // Parametric sections. Weld each ring across the seam and keep normals
  // continuous along the loft. Orthogonal construction creases use close rings.
  function part(name,parent=root,mat=cloth){
    const positions=[],indices=[],colors=[],uv=[]
    function vert(p,color,shade=1){
      positions.push(p.x,p.y,p.z)
      const rgb=c(color);colors.push(rgb.r*shade,rgb.g*shade,rgb.b*shade)
      uv.push((p.x+.47*p.z)*5,(p.y+.34*p.z)*5)
    }
    function surface(n,h,point,color,wrap=true,reverse=false){
      const stride=n+(wrap?0:1),base=positions.length/3
      for(let j=0;j<h;j++)for(let i=0;i<stride;i++){
        const u=i/n, a=TAU*u, p=point(u,j,a)
        const col=typeof color==='function'?color(u,j,a,p):color
        vert(p,col,p.shade??1)
        if(j>0&&i<n){
          const lo=base+(j-1)*stride, k=lo+i,l=lo+(i+1)%stride
          if(reverse)indices.push(k,l+stride,l,k,k+stride,l+stride)
          else indices.push(k,l,l+stride,k,l+stride,k+stride)
        }
      }
    }
    function loft(rings,col,facets=16,shape=1,crinkle=0,phase=0){
      surface(facets,rings.length,(u,j,a)=>{
        const [y,rx,rz,x=0,z=0,fold=0]=rings[j]
        const sp=v=>Math.sign(v)*pow(abs(v),shape)
        const wave=sin(3*a+phase+13*y)*.65+sin(5*a-phase-35*y)*.35
        const pinch=sin(2*a+phase+67*y+1.31*sin(a-phase))
        const offset=fold*(wave+.57*pinch)+crinkle*(sin(5*a+29*y)+.6*cos(4*a-41*y))
        const p=V(x+(rx+offset)*sp(sin(a)),y+fold*sin(2*a+phase),z+(rz+offset)*sp(cos(a)))
        const crease=sin(2*a+phase+48*y+1.63*sin(a-phase))*.6+.4*sin(4*a+78*y)
        p.shade=clamp(1+wave*crinkle*23+offset*9+fold*(pinch*15+14*crease),.49,1.24)
        return p
      },col)
    }
    function egg(x,y,z,w,h,d,col,n=12,m=8,shape=1){
      const rings=[]
      for(let i=0;i<=m;i++){
        const q=PI*(i/m-.5),r=pow(max(0,cos(q)),shape)
        rings.push([y+h*Math.sign(q)*pow(abs(sin(q)),shape),w*r,d*r,x,z])
      }
      loft(rings,col,n,shape)
    }
    function tube(a,b,rad,col,rb=rad,n=7){
      const axis=b.clone().sub(a).normalize()
      const x=V().crossVectors(axis,abs(axis.z)>.95?V(1,0,0):V(0,0,1)).normalize()
      const z=V().crossVectors(x,axis)
      surface(n,4,(u,j,t)=>{
        const r=j===1?rad:j===2?rb:0
        return (j<2?a:b).clone().addScaledVector(x,sin(t)*r).addScaledVector(z,cos(t)*r)
      },col)
    }
    function line(points,r,col,n=6){
      for(let i=1;i<points.length;i++){
        const a=V(...points[i-1]),b=V(...points[i]),d=b.clone().sub(a).normalize()
        // The rims of neighbouring tubes overlap at mitered bends.
        if(i>1)a.addScaledVector(d,-r*.48)
        if(i+1<points.length)b.addScaledVector(d,r*.48)
        tube(a,b,r,col,r,n)
      }
    }
    // A stamped rectangular lug. Axes are half extents, expressed in local space.
    function lug(o,x,y,z,col){
      const a=[1,1,-1,-1],b=[1,-1,-1,1]
      surface(4,4,(u,j)=>{
        const i=Math.round(4*u),v=j===0||j===3?.001:1
        return o.clone().addScaledVector(x,v*a[i]).addScaledVector(z,v*b[i]).addScaledVector(y,j<2?-1:1)
      },col)
    }
    function hull(rows,col,smooth=.52,segments=12){
      surface(segments,rows.length,(u,j,a)=>{
        const [z,w,y,h,x=0]=rows[j],p=v=>Math.sign(v)*pow(abs(v),smooth)
        return V(x+w*p(sin(a)),y+h*p(cos(a)),z)
      },col,true,true)
    }
    function finish(){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices)
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals()
      const mesh=new T.Mesh(g,mat);mesh.name=name;mesh.castShadow=true
      mesh.receiveShadow=true;parent.add(mesh);meshes.push(mesh)
      return mesh
    }
    return {loft,egg,tube,line,surface,lug,hull,finish}
  }
  const group=(parent=root)=>{const n=new T.Group();parent.add(n);return n}
  const rider=group(), trunk=group(rider), head=group(trunk)
  head.position.set(0,.641,-.049)
  head.scale.setScalar(.88)
  let bendWaist
  // Shell: articulated waist, offset hood, high-vis yoke, cut-and-sew panels.
  {
    const b=part('Storm shell',trunk)
    b.loft([[-.067,.121,.089,0,.012],[-.068,.205,.153,0,.009],[-.054,.21,.156,0,.009],
      [-.051,.21,.156,0,.009],[-.031,.214,.157,0,.008,.004],[-.012,.218,.157,0,.009,.009],
      [.01,.215,.153,0,.009,.009],[.025,.213,.155,0,.009,.007],[.052,.205,.145,0,.011,.007],
      [.071,.195,.135,0,.01,.009],[.105,.192,.133,0,.006],
      [.143,.197,.144,0,.005,.006],[.179,.2,.138,0,-.002,.009],[.216,.199,.144,0,-.006,.004],
      [.277,.211,.138,0,-.012],[.334,.224,.145,0,-.017],[.373,.232,.149,0,-.014],
      [.412,.235,.147,0,-.011],[.416,.235,.146,0,-.011],[.441,.233,.143,0,-.011],
      [.47,.229,.132],[.49,.228,.129],[.525,.212,.116],[.55,.172,.105,0,-.013],
      [.565,.105,.084,0,-.025],[.575,0,0]],(u,j,a)=>{
      if(j<=1)return seam
      if(j===2||j===9)return rust
      if(j===5||j===8)return 0xc52d13
      if(j>=18)return abs(sin(a))<.54?rust:ivory
      if(abs(sin(a))>.88&&j<15)return 0xb82a19
      return j<11?0xe13614:0xef3b13
    },32,.83,.0034,.35)
    // Folded hood and high zip-through collar, trimmed in dark binding.
    b.loft([[.408,.106,.084,0,.086],[.445,.164,.133,0,.081,.004],[.481,.18,.144,0,.072,.006],
      [.517,.178,.153,0,.065,.008],[.541,.173,.143,0,.065,.009],[.578,.173,.127,0,.044,.003],
      [.589,.172,.126,0,.042],[.594,.163,.122,0,.041],[.586,.152,.118,0,.04],
      [.557,.086,.092,0,.02]],(u,j)=>j>=8?rust:j===6?0xb72b1c:fire,24,.84,.003)
    b.loft([[.516,.105,.103,0,-.051],[.6,.113,.119,0,-.051],[.638,.115,.119,0,-.051],
      [.653,.086,.088,0,-.056],[.662,0,0,0,-.056]],pack,18,.84)
    b.loft([[.498,.123,.119,0,-.058],[.562,.132,.127,0,-.056,.006],
      [.587,.13,.133,0,-.056,.005],[.626,.132,.132,0,-.059,.003],[.635,.132,.131,0,-.059],
      [.641,.124,.123,0,-.059],[.631,.108,.118,0,-.057]],(u,j)=>j>=5?seam:fire,24,.78,.002)
    // A compact navy pack with a real raised front pocket. Zipper tape and
    // the slanted race number follow the contour, so they read in reverse.
    b.egg(0,.27,.147,.153,.219,.078,seam,20,12,.56)
    b.egg(0,.268,.184,.141,.211,.064,pack,24,12,.49)
    b.egg(0,.26,.222,.122,.159,.035,canvas,20,10,.44)
    b.egg(0,.224,.239,.121,.107,.022,pack,20,10,.45)
    b.egg(0,.105,.208,.126,.041,.032,0x161a23,14,6,.57)
    // Raised shoulder panel, webbing guides, side compression straps and
    // elastic retainer. Their silhouettes read in the main tracking view.
    for(const s of [-1,1]){
     b.line([[s*.101,.109,.236],[s*.105,.191,.263],[s*.104,.272,.263],[s*.094,.303,.258]],.007,0x465364)
     b.line([[s*.137,.304,.216],[s*.129,.298,.238],[s*.087,.29,.26],[s*.042,.283,.264]],.006,0x0e151e)
     b.line([[s*.125,.163,.22],[s*.099,.175,.256],[s*.02,.178,.265]],.006,0x5e6976)
     b.line([[s*.103,.34,.25],[s*.077,.384,.255],[s*.024,.373,.259]],.006,0x566274)
     for(const yy of [.174,.294]){
       b.egg(s*.098,yy,.263,.014,.012,.004,0x141924,8,5,.48)
       b.tube(V(s*.092,yy-.007,.267),V(s*.092,yy+.007,.267),.0027,tin)
     }
    }
    b.line([[-.06,.433,.232],[-.054,.477,.213],[.054,.477,.213],[.06,.433,.232]],.008,seam)
    b.line([[-.091,.204,.265],[-.069,.212,.267],[-.048,.204,.267]],.005,tape)
    const number=(x,y)=>[x+.23*(y-.004)+.052,.195+y,.262]
    b.line([[-.03,-.02],[-.03,.019],[-.027,.024],[-.01,.024],[-.007,.02],[-.007,-.021],[-.011,-.024],[-.027,-.024],[-.03,-.02]].map(p=>number(...p)),.0045,ivory)
    b.line([[.003,.024],[.027,.024],[.014,-.024]].map(p=>number(...p)),.0048,ivory)
    b.line([[-.118,.327,.249],[0,.327,.261],[.118,.327,.249]],.0034,tape)
    b.line([[-.107,.132,.244],[0,.131,.251],[.107,.132,.244]],.004,seam)
    b.line([[-.021,.387,.256],[0,.38,.257],[.021,.387,.256]],.003,tin)
    for(const d of [-1,1]){
      b.line([[d*.137,.269,.224],[d*.131,.36,.232],[d*.116,.397,.236],
        [d*.098,.421,.236],[d*.067,.428,.237],[0,.428,.239]],.005,tape)
      b.line([[d*.126,.133,.231],[d*.127,.238,.24],[d*.124,.338,.234],[d*.115,.387,.231],
        [d*.089,.413,.234],[0,.414,.239]],.0035,0x455063)
      b.egg(d*.121,.327,.25,.008,.012,.007,tin,8,4,.55)
      b.line([[d*.121,.323,.251],[d*.116,.294,.258]],.004,tape)
      b.egg(d*.141,.233,.191,.01,.052,.025,seam,10,5,.68)
      b.line([[d*.145,.244,.207],[d*.15,.213,.211]],.004,tape)
      b.line([[d*.117,.41,.177],[d*.129,.491,.103],[d*.144,.536,.024],[d*.146,.515,-.101],
        [d*.147,.453,-.136],[d*.134,.334,-.144],[d*.141,.263,-.135],[d*.16,.206,-.099],[d*.188,.11,-.017]],.024,pack,9)
      b.line([[d*.1,.108,.192],[d*.165,.101,.113],[d*.201,.1,.04],[d*.196,.1,-.055],
        [d*.151,.099,-.111],[d*.074,.099,-.136],[0,.099,-.141]],.021,seam)
      b.egg(d*.181,.099,.088,.02,.027,.028,gun,8,5,.45)
      b.egg(d*.185,.099,.09,.021,.018,.021,pack,8,5,.47)
      b.line([[d*.056,.214,-.152],[d*.057,.297,-.155],[d*.057,.393,-.161]],.0065,pack)
      b.line([[d*.056,.379,-.17],[d*.056,.361,-.172]],.004,tape)
      b.line([[d*.145,.023,-.115],[d*.137,.069,-.111]],.004,rust)
    }
    b.egg(0,.101,-.158,.035,.026,.009,gun,10,6,.45)
    b.egg(0,.101,-.166,.025,.018,.006,pack,8,5,.43)
    b.line([[0,.032,-.146],[0,.103,-.135],[0,.193,-.152],[0,.329,-.168],[0,.416,-.166],[0,.499,-.14],[0,.551,-.191],[0,.629,-.2]],.005,pack)
    b.line([[-.135,.41,-.159],[0,.41,-.171],[.136,.41,-.159]],.011,seam)
    b.egg(0,.41,-.181,.023,.014,.007,tin,10,6,.45)
    const {position,normal}=b.finish().geometry.attributes
    // The shell hem wraps the pelvis even in a deep tuck. Blend out the
    // hip rotation at the waist strap. Keep a rest copy for replay seeks.
    const weights=[.9,.9,.875,.853,.741,.64,.514,.311,.11]
    const count=32*weights.length,restP=position.array.slice(0,count*3),restN=normal.array.slice(0,count*3)
    const delta=new T.Quaternion(),q=new T.Quaternion(),pt=V()
    position.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage)
    bendWaist=()=>{
      delta.copy(trunk.quaternion).invert().multiply(seat.quaternion)
      for(let ring=0;ring<weights.length;ring++){
        q.identity().slerp(delta,weights[ring])
        for(let j=ring*96;j<(ring+1)*96;j+=3){
          pt.fromArray(restP,j).applyQuaternion(q).toArray(position.array,j)
          pt.fromArray(restN,j).applyQuaternion(q).toArray(normal.array,j)
        }
      }
      for(const attr of [position,normal]){
        attr.clearUpdateRanges();attr.addUpdateRange(0,count*3);attr.needsUpdate=true
      }
    }
  }
  // Helmet and tinted cylindrical goggle lens.
  {
    const b=part('Helmet + snow goggles',head,gear)
    b.egg(0,.052,-.014,.113,.149,.123,dark,18,12,.82)
    b.loft([[-.026,.107,.123,0,-.018],[-.014,.134,.135,0,-.014],[.028,.143,.149,0,-.014],
      [.046,.148,.158,0,-.014],[.066,.151,.163,0,-.015],[.092,.151,.164,0,-.017],
      [.102,.153,.166,0,-.017],[.114,.151,.165,0,-.016],[.14,.147,.158,0,-.014],
      [.167,.138,.149,0,-.01],[.198,.118,.125,0,-.008],[.22,.086,.099,0,-.007],
      [.232,.056,.062],[.239,.011,.012],[.239,0,0]],(u,j,a)=>{
      if(j===0)return seam
      if(j>2&&j<7)return graphite
      return ivory
    },28,.97)
    b.egg(0,.068,-.117,.15,.075,.082,coal,24,12,.76)
    // The rubber gasket and visor share the same wrap. The former lens
    // intersected the flatter goggle body at the temples.
    function visor(u,j,bezel){
      const a=(u-.5)*(bezel?2.66:2.52),k=(j-5)/5
      const v=1-.193*abs(sin(a))
      const bridge=.032*(1-clamp(j/4))*Math.exp(-a*a*25)
      const ridge=.005*sin(12*a)+.0026*sin(27*a)+.0019*sin(19*a)
      return V((bezel?.158:.155)*sin(a),.066+(bezel?.067:.057)*k*v+bridge+(j===4||j===5?ridge:0),
        -(bezel?.12:.126)-.106*pow(max(.01,cos(a)),.84)+.01*k*k)
    }
    b.surface(40,11,(u,j)=>visor(u,j,true),coal,false,true)
    for(const s of [-1,1]){
      // Seal the rolled gasket back to the helmet at the crown and temples.
      b.surface(40,4,(u,j)=>{
        const p=visor(u,s>0?10:0,true)
        p.z+=.023*j;p.y-=s*.003*j;return p
      },(u,j)=>j===0?gun:coal,false,s>0)
      b.surface(10,4,(u,j)=>{
        const p=visor(s>0?1:0,u*10,true)
        p.z+=.023*j;p.x*=1-.014*j;return p
      },(u,j)=>j===2?blue:coal,false,s<0)
      b.egg(s*.149,.064,-.106,.009,.029,.034,night,10,6,.68)
      b.line([[s*.158,.074,-.131],[s*.159,.056,-.117],[s*.156,.074,-.105]],.003,cream)
    }
    b.egg(0,.123,-.111,.144,.014,.096,ivory,18,8,.76)
    b.egg(0,.072,.152,.028,.04,.009,0x12151b,12,6,.58)
    b.egg(0,.072,.163,.008,.032,.004,gun,8,6,.54)
    b.egg(.015,.072,.163,.003,.029,.004,tape,8,6,.54)
    for(const s of [-1,1]){
      b.egg(s*.129,.026,-.011,.028,.068,.055,night,12,8,.81)
      b.egg(s*.147,.01,.003,.012,.046,.031,gun,12,8,.78)
      b.egg(s*.151,.065,-.044,.009,.029,.03,graphite,12,8,.75)
      b.line([[s*.156,.047,-.055],[s*.156,.086,-.055],[s*.157,.086,-.04],[s*.157,.047,-.04],[s*.156,.047,-.055]],.0028,tape)
      b.line([[s*.055,.223,.039],[s*.076,.208,.075],[s*.078,.197,.093]],.006,night)
      b.line([[s*.114,.144,.086],[s*.132,.139,.041]],.007,coal)
      b.line([[s*.048,.218,-.082],[s*.073,.207,-.086]],.007,graphite)
      b.line([[s*.065,.156,-.146],[s*.088,.153,-.133]],.006,graphite)
    }
    b.finish()
    const l=part('Prismatic lens',head,lens)
    l.surface(40,11,(u,j)=>visor(u,j,false),(u,j)=>{
      if(u<.036||u>.964)return 0x322159
      if(j===5&&u>.57&&u<.625)return 0xffdf9a
      return [0x242045,0x383597,0x1c51b6,0x142d55,0x193655,0x53beff,0x3195ec,0x1a6cdb,0x174caf,0x153172,0x162750][j]
    },false,true)
    l.finish()
  }
  const pelvis=part('Stretch seat',rider)
  // Shaped back yoke and reinforced, folded panels continue into the thighs.
  // The hem overlaps the upper section even with maximum hip angulation.
  const seatRings=[[-.153,0,0],[-.141,.107,.069],[-.119,.151,.108],
    [-.102,.181,.129],[-.088,.184,.121],[-.079,.19,.136],[-.048,.201,.145],
    [-.03,.205,.142],[-.024,.204,.145],[.009,.199,.144],[.04,.193,.132],
    [.071,.168,.113],[.093,.112,.08],[.099,0,0]]
  pelvis.surface(24,seatRings.length,(u,j,a)=>{
    const [y,w,d]=seatRings[j],rear=w?max(0,cos(a)):0,side=w?abs(sin(a)):0
    const seam=rear*(1-side)**9
    const fold=j>1&&j<7?.007*sin(4*a+72*y):0
    const p=V(w*sin(a),y-.021*rear*rear+.007*side, .006+(d+fold)*cos(a)-.014*seam)
    p.shade=1-.28*seam+fold*13
    return p
  },(u,j,a)=>j===4||j===7?seam:pants)
  const seat=pelvis.finish(),limbs=[]
  function inlay(b,rows,z,w,depth,width,col,face=1){
    // Transfer the print onto the curved laminate. Never thicken the lower
    // contact face just to draw stripes visible during a flip.
    b.surface(2,2,(u,j)=>{
      const along=z+depth*(1-abs(2*u-1))+j*width
      let idx=1
      while(rows[idx][0]<along)idx++
      const [za,,a]=rows[idx-1],[zb,,b]=rows[idx]
      return V(w*(2*u-1),a+(b-a)*(along-za)/(zb-za)+face*.0106,along)
    },col,false,face>0)
  }
  function boardWear(b,rows,count){
    // Frost concentrated along the edge, with fine scratches following travel.
    for(let i=0;i<count;i++){
      const idx=5+Math.floor(rand()*(rows.length-10))
      const [z,w,y]=rows[idx],[next,,h]=rows[idx+1]
      const x=w*(rand()<.5?-1:1)*(.24+.63*sqrt(rand()))
      const size=.0008+rand()*.0029,offset=rand()
      b.surface(1,2,(u,j)=>{
        const t=clamp(offset+(.5-j)*min(.59,size*(i%6?2:13)/(next-z)))
        return V(x+(u-.5)*size*2+(j-.5)*size,y+(h-y)*t+.0103,z+(next-z)*t)
      },i%5?0x7b8390:0xd7e1ed,false)
    }
  }
  for(const s of [-1,1]){
    const label=s===1?'R':'L'
    const skiPart=part('Carbon freeride twin tip '+label,root,gear)
    // Local camber, sidecut, edge, rocker, and reverse side graphics.
    const sections=[[-1.038,.002,.126],[-1.032,.035,.119],[-1.013,.059,.1],
      [-.973,.07,.074],[-.925,.074,.044],[-.86,.075,.018],[-.812,.075,.01],
      [-.75,.073,.009],[-.735,.073,.009],[-.679,.07,.009],[-.673,.07,.009],
      [-.595,.068,.009],[-.579,.068,.009],[-.37,.062,.011],[-.266,.06,.014],
      [-.26,.06,.014],[0,.055,.017],[.249,.058,.015],[.289,.06,.014],
      [.33,.061,.011],[.334,.061,.011],[.386,.062,.01],[.394,.062,.01],
      [.468,.064,.009],[.474,.064,.009],[.682,.068,.009],[.692,.068,.009],
      [.752,.069,.011],[.808,.067,.026],[.85,.061,.051],[.864,.047,.064],[.869,.002,.069]]
    skiPart.surface(12,sections.length,(u,j,a)=>{
      const [z,w,h]=sections[j],edge=t=>Math.sign(t)*pow(abs(t),.42)
      return V(edge(sin(a))*w,h+edge(cos(a))*.0089,z)
    },(u,j,a)=>{
      if(abs(cos(a))<.18)return gun
      if(j<8||j>25)return 0x77dace
      return cos(a)<0?graphite:0x252a38
    },true,true)
    for(const side of [-1,1]){
      for(const dz of [0,.037]){
        inlay(skiPart,sections,side*.42+dz,.05,-side*.056,.016,dz?rust:fire)
        inlay(skiPart,sections,side*.32+dz,.05,-.05,.021,dz?rust:fire,-1)
      }
      const y=side>0?.026:.028
      skiPart.egg(0,y,side>0?.77:-.86,.008,.002,.01,graphite,6,4)
    }
    // Interlocking toe, boot, cuff and heel assembly.
    const b=skiPart
    boardWear(b,sections,56)
    b.egg(0,.046,-.043,.059,.023,.214,night,14,7,.47)
    b.egg(0,.063,-.03,.062,.023,.171,gun,14,7,.51)
    b.egg(0,.097,-.058,.067,.044,.146,dark,16,8,.61)
    b.egg(0,.118,-.105,.061,.042,.095,graphite,14,7,.73)
    b.line([[-.048,.124,-.169],[-.034,.15,-.151],[.034,.15,-.151],[.048,.124,-.169]],.006,tin)
    b.loft([[.069,.054,.065,0,.003],[.097,.067,.087,0,.004],
      [.125,.069,.095,0,-.014],[.16,.069,.081,0,-.003],
      [.187,.07,.082,0,-.009],[.202,.074,.081,0,-.016],
      [.212,.076,.083,0,-.02],[.25,.077,.08,0,-.031],[.269,.071,.077,0,-.037]],
      (u,j)=>j>6?seam:j===6?tape:j<3?graphite:coal,14,.76)
    b.egg(0,.079,.113,.059,.051,.054,graphite,12,6,.63)
    b.egg(0,.103,.136,.05,.027,.029,coal,12,6,.62)
    b.line([[-.042,.104,.16],[0,.104,.167],[.042,.104,.16]],.004,tape)
    b.line([[-.047,.084,.144],[-.057,.052,.174],[.056,.052,.174],[.047,.084,.144]],.005,tin)
    b.egg(0,.076,-.218,.056,.034,.036,gun,10,6,.58)
    b.egg(0,.098,-.228,.05,.014,.03,graphite,10,5,.55)
    b.egg(s*.069,.149,.004,.011,.023,.025,tape,10,5)
    b.egg(s*.078,.149,.004,.005,.014,.015,coal,8,4)
    for(let k=0;k<3;k++){
      const y=.149+k*.043,z=-.13+k*.014
      b.tube(V(-.05,y,z+.019),V(.05,y,z+.019),.008,k===1?tape:tin,.008,6)
      b.egg(.062*s,y,z+.043,.013,.011,.024,tin,8,5,.61)
      b.line([[s*.07,y,z+.042],[s*.073,y-.007,z+.073]],.005,graphite)
    }
    const ski=b.finish()
    const leg=part('Articulated softshell knee '+label,rider)
    leg.loft([[.052,.068,.08],[.063,.094,.099],[.073,.095,.099],
      [.078,.093,.097],[.094,.092,.096,0,.002,.008],[.11,.087,.091,0,.006,.009],
      [.133,.093,.092,0,.011,.009],[.153,.081,.084,0,.015,.008],
      [.181,.088,.096,0,.021,.005],[.237,.082,.091,0,.02],
      [.326,.074,.087,0,.008,.005],[.349,.077,.084,0,.005,.009],
      [.374,.084,.09,0,.004,.008],[.382,.084,.09,0,.003,.005],
      [.413,.086,.091,0,0,.006],[.446,.086,.092],[.483,.074,.08],[.514,.042,.044],[.52,0,0]],
      (u,j,a)=>j<=2?seam:j===3?canvas:j===4?pack:j===13?seam:
        (j>10&&cos(a)<-.15)?0x272d40:(s*sin(a)>.79?canvas:pants),18,.83,.0038,s)
    leg.egg(0,.437,-.047,.082,.087,.057,0x282f43,14,9,.77)
    const shin=leg.finish()
    const t=part('Stretch thigh '+label,rider)
    t.loft([[-.056,0,0],[-.047,.065,.067],[-.012,.084,.091],[.022,.086,.091],
      [.042,.084,.083,0,0,.01],[.062,.089,.09,0,0,.007],[.094,.084,.09,0,0,.007],
      [.131,.092,.098,0,0,.004],[.192,.103,.109],[.263,.107,.114,0,.003],
      [.315,.109,.114,0,.004,.005],[.357,.111,.112,0,.008,.006],
      [.402,.111,.119,0,.013,.007],[.46,.107,.117,0,.016],[.483,.071,.074],[.503,0,0]],
      (u,j,a)=>j<4?0x282f43:j===4?seam:sin(a)*s>.89?canvas:pants,18,.84,.0039,s)
    t.egg(.095*s,.247,-.009,.024,.104,.074,canvas,14,9,.48)
    t.egg(.109*s,.319,-.009,.014,.024,.077,seam,10,5,.48)
    t.line([[.12*s,.298,.039],[.122*s,.169,.039]],.003,dark)
    t.line([[.124*s,.297,.04],[.125*s,.266,.043]],.0037,tape)
    const thigh=t.finish()
    const up=part('Storm sleeve '+label,rider)
    up.loft([[-.074,0,0],[-.059,.051,.051],[-.03,.074,.078],
      [0,.079,.082],[.028,.081,.084,0,0,.009],[.042,.075,.077,0,0,.008],
      [.064,.086,.085,0,0,.009],[.08,.085,.088],[.091,.085,.088],
      [.135,.087,.09],[.141,.087,.091],[.191,.092,.091],[.195,.093,.094],
      [.238,.096,.097,0,0,.005],[.264,.099,.102],[.271,.1,.102],
      [.349,.085,.083],[.376,.059,.058],[.392,0,0]],
      (u,j,a)=>j>14?ivory:s>0&&(j===10||j===11)?gold:j<4&&cos(a)>.48?rust:fire,20,.9,.0037,s)
    const sleeve=up.finish()
    const fore=part('Gauntlet '+label,rider)
    fore.loft([[-.015,.065,.064],[0,.069,.067],[.039,.07,.07],[.045,.075,.074],
      [.054,.075,.074],[.059,.079,.08],[.076,.078,.079,0,0,.006],
      [.109,.079,.08,0,0,.01],[.132,.075,.077,0,0,.008],
      [.151,.082,.083,0,0,.008],[.193,.081,.083],[.225,.087,.085,0,0,.01],
      [.249,.083,.084,0,0,.008],[.268,.081,.083],[.293,.079,.081],[.33,.057,.06],[.346,0,0]],
      (u,j,a)=>j<2?graphite:j===2?rust:j===3?fire:j===4?rust:j>10&&cos(a)>.38?0xbc2e18:fire,18,.9,.004,s)
    fore.egg(0,-.043,0,.052,.066,.059,0x14161e,14,8,.73)
    fore.egg(s*.043,-.045,0,.018,.042,.054,graphite,12,6,.69)
    fore.egg(-s*.04,-.044,-.036,.024,.044,.021,dark,10,6,.85)
    for(let k=0;k<4;k++){
      const z=-.039+k*.026
      fore.egg(.018*s,-.084,z,.035,.034-(k===3?.008:0),.012,graphite,8,5,.66)
      fore.egg(.05*s,-.067,z,.012,.018,.011,0x38363a,8,4,.72)
    }
    fore.egg(.062*s,.009,0,.009,.016,.037,graphite,8,4,.6)
    for(let k=0;k<3;k++){
      const z=.012*k
      fore.line([[.071*s,.015,z],[.071*s,.009,z-.006],[.071*s,.003,z]],.0017,ivory)
    }
    const glove=fore.finish()
    const p=part('Carbon pole '+label,root,rod)
    p.loft([[-.092,0,0],[-.089,.028,.028],[-.077,.028,.028],[-.071,.024,.024],
      [.076,.019,.019],[.097,.019,.019],[.104,.012,.012],
      [.236,.012,.012],[.24,.012,.012],[.327,.011,.011],[.331,.011,.011],[.411,.011,.011],
      [.416,.011,.011],[1.042,.0075,.0075],[1.063,.012,.012],
      [1.075,.012,.012],[1.143,.005,.005],[1.16,0,0]],
      (u,j)=>j<6?graphite:j<8?tape:j<10?graphite:j<12?gun:j>14?tin:coal,8)
    p.egg(0,1.066,0,.056,.008,.056,coal,10,4,.65)
    p.egg(0,1.069,0,.031,.015,.031,graphite,10,5)
    const pole=p.finish()
    limbs.push({s,ski,shin,thigh,sleeve,glove,pole})
  }
  // Shared winter boot last. Variable cuffs and a separate highback keep
  // the snowboard, flight and enduro footwear distinct in the chase camera.
  function boot(parent,s,kind){
    const b=part(kind+' boot '+(s<0?'L':'R'),parent,gear)
    const moto=kind==='bike',flight=kind==='wing',shellCol=moto?cream:flight?blue:graphite
    b.hull([[-.22,.003,.036,.006],[-.211,.046,.042,.026],[-.17,.065,.045,.041],
      [-.116,.067,.052,.045],[-.045,.07,.061,.054],[.045,.067,.072,.063],[.082,.054,.068,.058],[.091,.006,.065,.005]],
      (u,j,a)=>cos(a)<-.34?dark:j<3?night:shellCol,.5)
    b.egg(0,.017,-.056,.069,.016,.153,dark,14,6,.42)
    b.loft([[.047,.06,.064],[.084,.071,.083],[.13,.073,.084,0,-.007],[.175,.075,.079,0,-.012],
      [.213,.078,.079,0,-.015],[moto?.28:.229,.073,.076,0,-.014],[moto?.3:.245,.066,.068,0,-.017]],
      (u,j,a)=>j>4?dark:j===4?shell:cos(a)<-.6?coal:shellCol,14,.72)
    for(let k=0;k<3;k++){
      const z=-.147+.029*k,y=.087+.029*k
      b.tube(V(-.051,y,z),V(.054,y,z-.004),.007,k===1?shell:tin,.007,6)
    }
    b.egg(.069*s,.124,0,.009,.028,.029,dark,10,6)
    b.egg(.076*s,.124,0,.006,.014,.015,tin,8,5)
    if(flight){
      // Segmented heel, toe and two traction rails read from the chase view.
      for(let j=0;j<6;j++){
        const z=-.175+.044*j
        b.line([[-.046,.002,z],[0,-.002,z+.016],[.046,.002,z]],.007,j===4?fire:gun,5)
      }
      b.egg(0,.054,.09,.044,.012,.008,cream,10,5,.59)
    }
    if(kind==='mtb'){
      b.egg(.067*s,.152,.014,.006,.013,.046,teal,8,5)
      b.egg(0,.068,.094,.051,.018,.009,cream,9,4,.61)
      for(let j=0;j<5;j++)b.tube(V(-.054,.004,-.156+j*.049),V(.054,.004,-.156+j*.049),.007,gun,.007,5)
    }
    if(!moto&&!flight&&kind!=='mtb'){
      b.egg(0,-.005,-.043,.079,.014,.158,night,12,6,.41)
      b.hull([[.051,.065,.047,.02],[.065,.079,.082,.053],[.093,.077,.147,.093],[.119,.059,.219,.043],[.122,.041,.234,.027]],
        (u,j,a)=>j>3?shell:j===2&&cos(a)<-.56?blue:coal,.61)
      b.line([[-.049,.207,.126],[0,.219,.132],[.05,.207,.126]],.005,tape)
      for(const [y,z,r] of [[.085,-.157,.017],[.154,-.075,.023]]){
        b.line([[-.069,.025,z+.04],[-.069,y-.018,z],[-.042,y,z-.012],[.042,y,z-.012],[.07,y-.018,z],[.07,.025,z+.04]],r,coal,7)
        b.egg(.061*s,y-.011,z-.008,.022,.027,.019,tin,8,5,.53)
        b.egg(.075*s,y-.007,z-.009,.015,.018,.015,shell,8,5,.59)
      }
    }
    return b.finish()
  }
  const deck=group(),boardShoes=[],wingShoes=[]
  deck.name='Twin rocker / 156'
  {
    const b=part('Twin rocker · ash core, steel sidewalls',deck,gear)
    const rows=[[-.813,.005,.086],[-.81,.057,.083],[-.798,.102,.076],[-.775,.131,.063],
      [-.741,.149,.045],[-.694,.155,.024],[-.63,.155,.012],[-.60,.154,.01],[-.594,.154,.01],
      [-.528,.151,.01],[-.522,.151,.01],[-.495,.149,.01],[-.49,.149,.01],[-.412,.144,.012],
      [-.364,.142,.013],[-.356,.141,.013],[-.185,.132,.017],[-.12,.13,.019],[-.068,.129,.021],
      [.031,.128,.022],[.058,.128,.022],[.195,.132,.018],[.33,.139,.014],[.364,.141,.013],
      [.38,.141,.012],[.45,.146,.011],[.454,.146,.01],[.495,.149,.01],[.51,.15,.01],[.56,.153,.01],
      [.612,.154,.01],[.65,.154,.016],[.703,.15,.033],[.737,.14,.052],[.758,.118,.064],
      [.776,.079,.073],[.781,.042,.077],[.782,.002,.078]]
    b.hull(rows.map(([z,w,y])=>[z,w,y,.0095]),(u,j,a)=>{
      if(abs(cos(a))<.05)return gun
      if(j<6||j>30)return 0x72dacc
      return cos(a)<0?graphite:0x242a37
    },.285,16)
    boardWear(b,rows,114)
    for(const sign of [-1,1]){
      for(const k of [0,.07]){
        inlay(b,rows,.439*sign+k,.119,-sign*.078,.026,k?rust:fire)
        inlay(b,rows,.294*sign+k,.118,-.092,.046,k?rust:fire,-1)
      }
    }
    b.finish()
    for(const s of [-1,1]){
      const shoe=boot(deck,s,'board')
      shoe.position.set(-.044,.043,s*.288)
      shoe.rotation.y=-PI/2-s*(s<0?.31:.21)
      boardShoes.push(shoe)
      wingShoes.push(boot(root,s,'wing'))
    }
  }
  // One body and two rotating wheel assemblies. The suspension and tapered
  // stanchions run to the axles each frame and the grips drive the wrist IK.
  const bike=group(),chassis=group(bike),wheels=[],forks=[],grips=[],pegs=[]
  bike.name='ALPINE / 07 · snow enduro'
  const steering=group(chassis),pivot=V(0,1.043,-.445),barAxis=V(0,.91,.41).normalize()
  steering.name='Enduro · steering'
  const frontZ=-.73,rearZ=.71
  let shock
  function wheel(front){
    const radius=front?.363:.348, width=front?.055:.069
    const hub=group(bike),spin=group(hub)
    const b=part(front?'Front · ice tyre':'Rear · drive tyre',spin,rubber)
    const profile=[[-.72,-.094],[-.94,-.077],[-1,-.044],[-.95,-.031],[-.7,-.019],
      [-.38,-.015],[.38,-.015],[.7,-.019],[.95,-.031],[1,-.044],[.94,-.077],[.72,-.094],[-.72,-.094]]
    b.surface(40,profile.length,(u,j,a)=>{
      const [x,o]=profile[j]
      return V(width*x,(radius+o)*cos(a),(radius+o)*sin(a))
    },(u,j)=>j===2||j===9?0x222d38:0x121a24)
    for(let i=0;i<36;i++){
      const a=TAU*i/36
      for(let j=-1;j<=1;j++){
        const t=a+(j!==0?.078:0),r=V(0,cos(t),sin(t)),z=V(0,-sin(t),cos(t))
        const x=V(1,0,0),l=j===0?.37:.29
        const o=r.clone().multiplyScalar(radius-(j===0?.009:.02)).addScaledVector(x,j*width*.69)
        b.lug(o,x.clone().multiplyScalar(width*l).addScaledVector(z,.005*(j||1)),
          r.clone().multiplyScalar(.011).addScaledVector(x,j*.005),z.multiplyScalar(j===0?.017:.015),i%5===0?0x28323e:0x1d2733)
      }
    }
    b.finish()
    const m=part(front?'Forged rim · front':'Forged rim · rear',spin,rod)
    function hoop(x,r,w,h,col){
      const profile=[[-w,-h],[-w,h],[w,h],[w,-h],[-w,-h]]
      m.surface(40,5,(u,j,a)=>V(x+profile[j][0],(r+profile[j][1])*cos(a),(r+profile[j][1])*sin(a)),col)
    }
    hoop(0,radius-.097,.041,.013,gun)
    for(const s of [-1,1]){
      hoop(s*.041,radius-.091,.003,.006,shell)
      hoop(s*.043,radius-.104,.002,.002,cream)
      for(let i=0;i<14;i++){
        const a=TAU*(i+s*.25)/14,b=a+s*(i%2?.48:-.48)
        m.tube(V(s*.036,.04*cos(a),.04*sin(a)),V(s*.017,(radius-.1)*cos(b),(radius-.1)*sin(b)),.0036,tin,.0025,4)
      }
    }
    const side=front?1:-1
    m.tube(V(-.058,0,0),V(.058,0,0),.047,coal,.047,14)
    m.tube(V(-.084,0,0),V(.084,0,0),.023,tin,.023,12)
    hoop(side*.054,.108,.004,.014,tin)
    hoop(side*.054,.091,.004,.005,gun)
    for(let i=0;i<7;i++){
      const t=i*TAU/7
      m.tube(V(side*.054,.036*cos(t),.036*sin(t)),V(side*.054,.102*cos(t+.24),.102*sin(t+.24)),.011,gun,.008,5)
    }
    if(!front){
      // The drive is opposite the rear rotor. The carrier and its cut-outs
      // turn with the wheel, while the tension runs ride on the swingarm.
      hoop(.068,.116,.005,.009,0xa28556)
      hoop(.068,.125,.006,.005,night)
      for(let i=0;i<8;i++){
        const t=i*TAU/8
        m.tube(V(.067,.036*cos(t),.036*sin(t)),V(.067,.116*cos(t+.29),.116*sin(t+.29)),.01,gun,.007,5)
      }
    }
    m.finish()
    wheels.push({hub,spin,front,radius,width,support:radius,footX:0})
  }
  wheel(false);wheel(true)
  {
    const b=part('Enduro · monocoque, tail, mudguards and cockpit',chassis,gear)
    const metal=part('Enduro · cradle and pegs',chassis,rod)
    const bars=part('Enduro · bars, fork crown, fairing',steering,gear)
    // Curved foam saddle and raised tail. The rear wheel has room to travel
    // under the fender, including at maximum compression.
    b.hull([[-.47,.013,.9,.009],[-.39,.102,.911,.065],[-.22,.127,.91,.085],[-.1,.126,.888,.065],
      [.12,.12,.866,.054],[.28,.108,.884,.056],[.42,.096,.914,.052],[.53,.076,.942,.041],[.56,.024,.943,.022]],
      (u,j,a)=>cos(a)>.2?j<3?night:dark:blue,.6)
    b.hull([[.16,.1,.817,.022],[.34,.134,.853,.042],[.49,.141,.89,.047],[.68,.116,.93,.028],
      [.87,.089,.985,.017],[.95,.068,1.001,.011],[.965,.049,1.002,.007]],
      (u,j,a)=>cos(a)<-.39?night:j>4?cream:shell,.47)
    bars.hull([[-1.036,.041,.808,.009],[-1.012,.079,.816,.017],[-.926,.094,.819,.022],
      [-.791,.096,.816,.025],[-.684,.095,.797,.029],[-.548,.088,.756,.028],[-.413,.063,.686,.014]],
      (u,j,a)=>cos(a)<-.48?coal:j<=1?cream:shell,.5)
    b.hull([[-.551,.045,.822,.062],[-.48,.093,.809,.123],[-.359,.152,.774,.171],[-.233,.166,.755,.162],
      [-.123,.158,.719,.147],[.033,.111,.687,.101],[.192,.117,.743,.076],[.377,.085,.81,.038]],
      (u,j,a)=>j<2?night:j===2?shell:cos(a)<-.34?coal:j<5?fire:blue,.55)
    // Number board, ice LED dash and long fork guards.
    bars.egg(0,.969,-.553,.131,.122,.044,cream,16,9,.53)
    bars.egg(0,.969,-.582,.098,.087,.029,night,14,8,.41)
    bars.egg(0,.965,-.607,.086,.034,.012,0xaef2ff,12,6,.41)
    bars.egg(0,1.022,-.603,.07,.007,.009,shell,10,5,.65)
    bars.egg(0,1.028,-.423,.074,.036,.042,dark,12,7,.57)
    bars.egg(0,1.052,-.4,.058,.018,.021,teal,12,5,.48)
    b.egg(0,.952,.853,.094,.022,.044,coal,12,7,.49)
    const lamp=part('Enduro · rear marker',chassis,material({roughness:.23,emissive:0xfc240b,emissiveIntensity:1.1}))
    lamp.egg(0,.958,.893,.082,.013,.016,0xff2e12,14,6,.44)
    lamp.finish()
    // Exposed power unit with cooling fins, protective cradle and pipe.
    metal.egg(0,.528,-.091,.156,.172,.177,coal,14,9,.49)
    metal.egg(0,.391,-.095,.141,.057,.21,gun,12,7,.52)
    metal.tube(V(-.177,.524,-.046),V(.177,.524,-.046),.111,gun,.111,16)
    for(let k=0;k<6;k++)metal.egg(0,.542+k*.024,-.211-.006*k,.15,.01,.099,k===5?tin:gun,12,4,.45)
    for(const s of [-1,1]){
      metal.tube(V(s*.177,.524,-.046),V(s*.19,.524,-.046),.083,night,.081,14)
      metal.tube(V(s*.19,.524,-.046),V(s*.195,.524,-.046),.034,tin,.034,10)
      metal.line([[s*.074,.896,-.442],[s*.113,.693,-.352],[s*.135,.402,-.271],[s*.125,.358,-.168],
        [s*.119,.366,.081],[s*.144,.499,.168],[s*.121,.755,.004],[s*.078,.89,-.436]],.024,shell,8)
      metal.line([[s*.137,.493,.161],[s*.113,.851,.357],[s*.111,.8,-.06]],.018,tin,7)
      metal.line([[s*.139,.492,.159],[s*.119,.783,.421],[s*.09,.85,.465]],.014,gun,7)
      metal.tube(V(s*.136,.355,.06),V(s*.275,.355,.06),.017,gun,.017,8)
      b.lug(V(s*.211,.363,.063),V(.062,0,0),V(0,.012,0),V(0,0,.033),dark)
      const foot=V(s*.205,.381,.063)
      const shoe=boot(chassis,s,'bike')
      shoe.position.copy(foot);shoe.rotation.y=-s*.071
      pegs.push(foot.clone().add(V(0,.131,0)))
      b.hull([[-.408,.018,.798,.046,s*.138],[-.319,.021,.807,.113,s*.155],[-.21,.02,.805,.09,s*.16],
        [-.098,.011,.783,.053,s*.145]],(u,j,a)=>j<2?cream:shell,.39,10)
      b.line([[s*.182,.758,-.323],[s*.184,.84,-.263],[s*.184,.817,-.217]],.008,coal)
      b.hull([[.112,.012,.782,.057,s*.112],[.267,.015,.793,.088,s*.126],[.419,.011,.831,.06,s*.131],
        [.602,.006,.896,.025,s*.119]],(u,j,a)=>j<2?cream:blue,.44,10)
      b.line([[s*.144,.801,.261],[s*.148,.834,.39],[s*.144,.848,.431]],.008,night)
      bars.line([[s*.046,1.045,-.433],[s*.111,1.076,-.442],[s*.184,1.121,-.425],
        [s*.29,1.139,-.389],[s*.408,1.135,-.365]],.014,tin,8)
      bars.tube(V(s*.277,1.14,-.394),V(s*.416,1.135,-.363),.022,coal,.023,8)
      bars.tube(V(s*.413,1.135,-.364),V(s*.425,1.135,-.361),.024,shell,.023,8)
      bars.line([[s*.24,1.129,-.414],[s*.28,1.111,-.468],[s*.397,1.105,-.447]],.007,tin)
      bars.hull([[-.496,.056,1.128,.039,s*.312],[-.473,.115,1.125,.05,s*.338],[-.447,.103,1.122,.038,s*.352],
        [-.403,.021,1.123,.022,s*.423]],(u,j,a)=>cos(a)<-.6?coal:j===1?cream:fire,.62,10)
      bars.line([[s*.178,1.122,-.428],[s*.142,1.09,-.476],[s*.098,1.012,-.51],[s*.071,.965,-.495]],.004,dark)
      bars.egg(.077*s,1.045,-.444,.031,.018,.034,gun,8,5,.69)
      bars.egg(.077*s,1.058,-.444,.018,.009,.018,tin,8,4)
      grips.push(V(s*.344,1.14,-.376))
      const tube=part('Enduro · fork '+s,bike,rod)
      tube.loft([[0,.026,.026],[.054,.028,.028],[.079,.022,.022],[.274,.019,.019],
        [.291,.031,.031],[.309,.032,.032],[.339,.029,.029],[.701,.026,.026],[.73,.026,.026]],
        (u,j)=>j<2?gun:j<4?tin:j<6?night:0xc89849,10)
      const guard=part('Enduro · swingarm '+s,bike,gear)
      guard.loft([[0,.024,.024],[.044,.027,.029],[.32,.025,.039],[.52,.039,.046],[.58,.032,.034]],
        (u,j)=>j===1?night:gun,8,.57)
      if(s>0)for(const k of [-1,1]){
        guard.line([[-.011,0,k*.123],[-.014,.142,k*.105],[-.02,.57,k*.05]],.009,dark)
        guard.line([[-.006,0,k*.123],[-.009,.142,k*.105],[-.015,.57,k*.05]],.004,0xb49a72,5)
      }
      forks.push({s,tube:tube.finish(),arm:guard.finish()})
    }
    metal.tube(V(.148,.77,.331),V(.148,.894,.707),.057,tin,.064,12)
    metal.tube(V(.148,.895,.706),V(.148,.905,.741),.051,coal,.041,12)
    metal.tube(V(.148,.905,.741),V(.148,.906,.742),.031,dark,.031,12)
    metal.line([[.166,.572,-.211],[.183,.492,-.184],[.182,.466,.038],[.161,.643,.241],[.148,.77,.331]],.022,gun,8)
    const damper=part('Enduro · rear coil spring',bike,rod)
    damper.tube(V(0,0,0),V(0,.36,0),.02,tin,.021,10)
    damper.tube(V(0,.182,0),V(0,.332,0),.029,gun,.035,10)
    for(const y of [.032,.323])damper.tube(V(0,y-.009,0),V(0,y+.009,0),.054,night,.054,12)
    damper.surface(6,89,(u,j,a)=>{
      const az=TAU*j/11,r=.043+.008*cos(a)
      return V(r*sin(az),.047+.262*j/88+.008*sin(a),r*cos(az))
    },sun,true,true)
    shock=damper.finish()
    bars.tube(V(-.12,1.032,-.447),V(.12,1.032,-.447),.027,gun,.027,8)
    bars.tube(V(-.115,.892,-.507),V(.115,.892,-.507),.022,coal,.022,8)
    bars.egg(0,.816,-.775,.049,.009,.076,night,12,5,.52)
    bars.line([[-.032,.835,-.818],[0,.844,-.855],[.032,.835,-.818]],.006,cream)
    bars.finish()
    metal.finish();b.finish()
  }
  // Ripstop panels share a single dynamic surface. Air enters each stitched
  // cell along the shoulder. The two outer edges anchor at wrists and boots.
  const wingMat=material({...fabric,bumpScale:.00043,roughness:.99,side:T.DoubleSide})
  wingMat.onBeforeCompile=cloth.onBeforeCompile
  const canopy=part('ALPINE / 07 · ram-air suit',root,wingMat)
  const span=24,chord=16
  for(const side of [-1,0,1]){
    canopy.surface(span,chord+1,(u,j)=>V(u-.5,.8,j/chord),(u,j)=>{
      const i=Math.round(u*span)
      if(side===0){
        if(i<3||i>21||j<4)return night
        if(j>14)return shell
        if(abs(i-12)===5||abs(i-12)===6)return cream
        return abs(i-12)<5?fire:blue
      }
      const band=j
      if(i>=23||j===16||i<2)return dark
      if(i===22)return cream
      if(band===10||band===11)return cream
      if(band>=12||band===9||j<2)return night
      if(band===8)return fire
      if(band===3&&i>18)return acid
      return i%4===0?0xe94012:shell
    },false,side!==-1)
  }
  const membrane=canopy.finish()
  membrane.frustumCulled=false
  const wingPositions=membrane.geometry.getAttribute('position')
  wingPositions.setUsage(T.DynamicDrawUsage)
  const makeV=()=>V(), sail=Array.from({length:2},()=>Array.from({length:5},makeV))
  function billow(fill,time,dive,open=1){
    let index=0
    for(const side of [-1,0,1]){
      for(let j=0;j<=chord;j++)for(let i=0;i<=span;i++){
        const u=side===0?.5+(i/span-.5)*open:i/span*open,along=j/chord*(side===0?open:1),t=along+(side===0?0:.245*(1-u)*sin(PI*along)),k=side===1?1:0
        const [shoulder,elbow,hand,hip,ankle]=sail[k]
        const low=u<.5,from=low?shoulder:elbow,to=low?elbow:hand,w=low?u*2:u*2-1
        let x,y,z
        if(side===0){
          const right=sail[1]
          x=(1-u)*(hip.x+(ankle.x-hip.x)*t)+u*(right[3].x+(right[4].x-right[3].x)*t)
          y=(1-u)*(hip.y+(ankle.y-hip.y)*t)+u*(right[3].y+(right[4].y-right[3].y)*t)
          z=(1-u)*(hip.z+(ankle.z-hip.z)*t)+u*(right[3].z+(right[4].z-right[3].z)*t)
          z-=.054*sin(PI*u)*t*t
        }else{
          const leadX=from.x+(to.x-from.x)*w,leadY=from.y+(to.y-from.y)*w,leadZ=from.z+(to.z-from.z)*w
          const rearX=hip.x+(ankle.x-hip.x)*u,rearY=hip.y+(ankle.y-hip.y)*u,rearZ=hip.z+(ankle.z-hip.z)*u
          x=leadX+(rearX-leadX)*t-side*.057*sin(PI*t)*u*fill
          y=leadY+(rearY-leadY)*t
          z=leadZ+(rearZ-leadZ)*t
        }
        const inflation=sin(PI*t)*sin(PI*u)
        y+=(.042+.03*fill-.016*dive+.007*cos(u*PI*12))*inflation+.006*sin(13*time+u*17)*t*t*fill
        wingPositions.setXYZ(index++,x,y,z)
      }
    }
    wingPositions.needsUpdate=true;membrane.geometry.computeVertexNormals()
  }
  // Two-link IK. The pole vector is projected onto the plane at the joint
  // so the knee or elbow still bends in the chosen direction at maximum load.
  const up=V(0,1,0)
  function joint(lo,hi,a,b,pole){
    const axis=hi.clone().sub(lo),d=clamp(axis.length(),.03,a+b-.0005)
    axis.normalize()
    const along=(d*d+a*a-b*b)/(2*d)
    const perp=pole.addScaledVector(axis,-pole.dot(axis)).normalize()
    return lo.clone().addScaledVector(axis,along).addScaledVector(perp,sqrt(max(0,a*a-along*along)))
  }
  function fit(mesh,lo,hi,length){
    const y=hi.clone().sub(lo)
    mesh.scale.y=y.length()/length
    y.normalize()
    mesh.position.copy(lo)
    // Minimal twist keeps the pocket and knee pad on the same side when a
    // deep tuck brings the thigh through horizontal.
    mesh.quaternion.setFromUnitVectors(up,y)
  }
  let active=''
  function equip(sport){
    if(active===sport)return
    active=sport
    for(const {ski,pole} of limbs)ski.visible=pole.visible=sport==='ski'
    for(const foot of wingShoes)foot.visible=sport==='wing'
    deck.visible=sport==='board';bike.visible=sport==='bike';mtb.root.visible=mtb.helmet.visible=sport==='mtb';membrane.visible=sport==='wing'
    rider.position.set(0,0,0);rider.quaternion.identity()
  }
  function contacts(out,edge=0){
    for(let i=0;i<2;i++){
      const v=out[i],s=i===0?-1:1
      if(active==='board'){
        v.set(clamp(edge*14,-1,1)*.15,.002,.561+s*.037)
        deck.localToWorld(v)
      }else if(active==='mtb'){
        mtb.contact(v,i)
      }else if(active==='bike'){
        const w=wheels[i]
        v.copy(w.hub.position);v.x+=w.footX;v.y-=w.support
        bike.localToWorld(v)
      }else if(active==='wing'){
        v.set(0,.06,.056)
        wingShoes[i].localToWorld(v)
      }else{
        v.set(edge*.055,-.001,.51)
        limbs[i].ski.localToWorld(v)
      }
    }
    return out
  }
  // All contact targets are in the active sport's local frame. The hand is
  // the centre of the grip. The cuff sits 46 mm back along the forearm.
  function arm(l,shoulder,hand,pole){
    const elbow=joint(hand,shoulder,.33,.315,pole)
    fit(l.sleeve,elbow,shoulder,.315)
    fit(l.glove,hand.clone().lerp(elbow,.137),elbow,.285)
    return elbow
  }
  function leg(l,ankle,hip,pole,yaw=0){
    const knee=joint(ankle,hip,.445,.46,pole)
    fit(l.shin,ankle,knee,.445);fit(l.thigh,knee,hip,.46)
    if(yaw){l.shin.rotateY(yaw);l.thigh.rotateY(yaw)}
    return knee
  }
  const point=(node,x,y,z)=>V(x,y,z).applyQuaternion(node.quaternion).add(node.position)
  const mtb=mountainBike({T,V,clamp,group,part,gear,rubber,rod,boot,rider,limbs,head,seat,trunk,leg,arm,point,fit})
  function rideBoard({time,run,cut,bank,air,load,grab,flip,cross,shift,pulse,turn,snow,hold}){
    const roll=-cut*(.734+.119*bank)+grab*.28-cross*.19-shift*.094
    deck.rotation.set(.11*air+.26*grab-.21*cross+.32*flip,-.075*cut+.247*grab-.315*cross-shift*.141,roll,'YXZ')
    deck.position.set(.022*cut,.002+.149*abs(sin(roll))+.095*air+.177*grab+.133*flip+.084*cross,
      -.08*air+.033*grab-.033*cross)
    if(snow)deck.position.y+=snow(deck.position.x,deck.position.z)
    const center=V(-.086+cut*(.389+.076*bank)+.058*shift+.045*grab,
      .892-.124*run-.168*bank-.065*bank*bank-load*(.211-.112*bank)+pulse+.018*air-.177*grab-.057*grab*(1-run)-.156*cross-.144*flip,
      -.026-.058*run+.017*turn+.113*grab+.024*shift)
    seat.position.copy(center)
    seat.rotation.set(-.095,-1.388+.115*turn+.074*shift,-.22*cut,'ZXY')
    trunk.position.copy(center)
    trunk.rotation.set(-.316-.129*run-.071*bank-.23*load-.565*grab-.57*flip-.273*cross,
      -1.062+.13*turn+.224*cut-.32*grab-.37*cross+.237*shift,
      -(.344+.113*bank)*cut+.166*shift-.168*grab+.08*cross,'ZXY')
    head.rotation.set(.21+.13*run+.27*load+.44*grab+.53*flip,.994-.296*turn-.268*cut-.52*grab+.18*cross+.152*shift,
      .21*cut-.06*shift,'YXZ')
    const toe=point(deck,.145,.042,-.082),heel=point(deck,-.143,.038,-.129)
    const weight=grab||cross
    if(weight){
      // The last few centimetres come from hip flexion, never an elastic
      // arm. This also holds the binding gap at low jump-entry speeds.
      const shoulder=point(trunk,grab?.217:-.217,.46,-.02)
      const delta=(grab?toe:heel).clone().sub(shoulder)
      const correction=clamp(delta.length()-.625,0,.215)*weight*weight
      center.addScaledVector(delta.normalize(),correction)
      seat.position.copy(center);trunk.position.copy(center)
    }
    for(let i=0;i<2;i++){
      const l=limbs[i],s=l.s,shoe=boardShoes[i],inside=max(0,s*cut)
      const ankle=point(shoe,0,.127,0).applyQuaternion(deck.quaternion).add(deck.position)
      const hip=point(seat,s*.108,-.026,.012)
      leg(l,ankle,hip,V(.93+.32*cut,.07,s*(.27+.09*load)+.07*turn),shoe.rotation.y)
      const shoulder=point(trunk,s*.217,.46,-.02)
      const reach=V(.058+.173*cut-.132*s+.238*shift+.162*air,
        -.338+.061*run+.139*bank+.148*load+.206*air-.187*inside+.034*sin(time*4.2+1.7*s),
        s*(.402+.105*bank+.156*air-.097*load)-.066*turn-.035*run)
      reach.clampLength(.22,.634)
      const hand=shoulder.clone().add(reach)
      if(s>0&&grab)hand.lerp(toe,grab)
        if(s<0&&grab)hand.lerp(shoulder.clone().add(V(-.36,.201,-.432)),grab)
        if(s>0&&cross)hand.lerp(shoulder.clone().add(V(.327,.25,.403)),cross)
      if(s<0&&cross)hand.lerp(heel,cross)
      if(flip)hand.lerp(point(seat,.16*s,-.012,-.194),flip*.61)
      if(s<0&&cut>.61){
        const skim=ease((cut-.61)/.39)
        hand.lerp(V(shoulder.x+.34,.076+(snow?snow(shoulder.x+.34,shoulder.z-.11):0),shoulder.z-.11),skim)
      }
      if(s>0&&cut<-.61){
        const skim=ease((-cut-.61)/.39)
        hand.lerp(V(shoulder.x-.43,.084+(snow?snow(shoulder.x-.43,shoulder.z+.11):0),shoulder.z+.11),skim)
      }
      hand.sub(shoulder).clampLength(.17,.647).add(shoulder)
      hand.sub(shoulder).clampLength(.061,.644).add(shoulder)
      arm(l,shoulder,hand,V(-.96+.6*grab,-.27+.45*air,s*.65))
    }
  }
  function rideBike({time,run,cut,bank,load,air,turn,throttle,distance,snow,shift,flip,cross,rib}){
    const drive=clamp(throttle),heave=(.004*sin(13*time)+.003*sin(time*23)+.004*rib)*run*(1-air)
    const squeeze=.073*load+.024*bank-.049*air+heave
    const pitch=.042*drive*(.4+.6*run)+.083*air-.031*load+.025*flip
    const roll=-.506*cut+.077*air*turn
    const frontSnow=snow?snow(0,frontZ):0,rearSnow=snow?snow(0,rearZ):0
    chassis.rotation.set(pitch+(frontSnow-rearSnow)/1.44,0,roll,'ZXY')
    chassis.position.set(0,-squeeze+.019*abs(roll)+rearSnow+rearZ*sin(chassis.rotation.x),0)
    rider.position.copy(chassis.position);rider.quaternion.copy(chassis.quaternion)
    const steeringAngle=-.149*turn*(1-.39*air)
    steering.quaternion.setFromAxisAngle(barAxis,steeringAngle)
    steering.position.copy(pivot).applyQuaternion(steering.quaternion).negate().add(pivot)
    for(let i=0;i<2;i++){
      const w=wheels[i],z=w.front?frontZ:rearZ
      w.hub.position.copy(point(chassis,0,w.radius+squeeze+(w.front?.022*load:0),z))
      const steer=w.front?steeringAngle:0
      w.hub.rotation.set(0,steer,roll,'ZYX')
      // Project the two shoulder lugs and the centre tread into the snow
      // normal. Suspension travel deforms the frame, not the contact patch.
      const lateral=abs(sin(roll)*cos(steer)),radial=sqrt(1-lateral*lateral)
      const crown=radial*(w.radius+.0027)+lateral*.37*w.width
      const shoulder=radial*(w.radius-.0084)+lateral*(.98*w.width+.005)
      w.support=max(crown,shoulder)
      w.footX=-Math.sign(roll)*min(1,lateral*16)*(crown>shoulder?.37*w.width:.98*w.width+.005)
      const lift=w.front?1.44*(.042*drive*(.4+.6*run)+.083*air+.025*flip):0
      w.hub.position.y=w.support+(w.front?frontSnow:rearSnow)+lift
      w.spin.rotation.x=-distance/w.radius
    }
    const lowerEye=wheels[0].hub.position.clone().lerp(point(chassis,0,.492,.151),.73)
    fit(shock,lowerEye,point(chassis,0,.806,.067),.36)
    for(const {s,tube,arm:beam} of forks){
      const front=point(wheels[1].hub,.081*s,0,0),rear=point(wheels[0].hub,.079*s,0,0)
      const upper=point(steering,.079*s,1.04,-.445).applyQuaternion(chassis.quaternion).add(chassis.position)
      fit(tube,front,upper,.73)
      fit(beam,rear,point(chassis,.132*s,.492,.151),.58)
    }
    const center=V(.093*cut+.026*shift,1.04+.085*run+.071*air-.08*load-.041*bank+heave,
      .122-.072*drive-.05*run+.06*load+.09*air)
    seat.position.copy(center);seat.rotation.set(-.16,-.079*turn,-.094*cut,'XYZ')
    trunk.position.copy(center)
    trunk.rotation.set(-.485-.165*run-.088*drive-.19*load-.135*air-.081*flip,
      -.119*turn+.057*cut,-.12*cut+.064*shift,'ZXY')
    head.rotation.set(-trunk.rotation.x*.84,-.25*turn-.068*cut,.31*cut,'YXZ')
    for(let i=0;i<2;i++){
      const l=limbs[i],s=l.s
      leg(l,pegs[i],point(seat,s*.112,-.014,.007),V(.249*s,.21,-1),-.083*s)
      const handle=grips[i].clone().applyQuaternion(steering.quaternion).add(steering.position)
      arm(l,point(trunk,s*.213,.463,-.014),handle,V(.8*s,.19+.137*load,1))
    }
  }
  function flySuit({time,dive,wing,turn,edge,run,shift,defer=false}){
    const fill=clamp(wing),plunge=clamp(dive),bank=clamp(edge,-1,1)
    const center=V(.016*bank,.856+.009*sin(2.36*time),.172)
    seat.position.copy(center);seat.rotation.set(-1.501-.065*plunge,-.069*bank,.037*bank,'ZXY')
    trunk.position.copy(center)
    trunk.rotation.set(-1.47-.156*plunge+.025*sin(time*1.9),-.045*turn,-.076*bank,'ZXY')
    head.rotation.set(1.159-.263*plunge,-.217*turn,.074*bank,'YXZ')
    for(let i=0;i<2;i++){
      const l=limbs[i],s=l.s,shoe=wingShoes[i],p=sail[i]
      const hip=point(seat,s*.108,-.015,.004)
      const ankle=V(s*(.166+.206*fill),.838+.092*plunge+.047*s*bank+.014*sin(3*time+s),0)
      // Preserve a straight aerodynamic leg as the ankles spread. A fixed
      // fore-aft target made the knee hang below the inflated suit.
      const reach=.894+.006*fill-.007*s*turn
      ankle.z=hip.z+sqrt(max(.56,reach*reach-(ankle.x-hip.x)**2-(ankle.y-hip.y)**2))
      leg(l,ankle,hip,V(.116*s,-1,.1))
      shoe.rotation.set(-1.912-.32*plunge,-.088*s,-.057*s,'ZXY')
      shoe.position.copy(ankle).sub(V(0,.118,0).applyQuaternion(shoe.quaternion))
      const shoulder=point(trunk,s*.211,.458,-.009)
      const hand=V(s*(.344+.442*fill),.862-.071*plunge-.131*s*bank+.027*sin(2.64*time+s),
        .328-.402*fill+.065*s*turn+.072*plunge)
      hand.sub(shoulder).clampLength(.36,.643).add(shoulder)
      const elbow=arm(l,shoulder,hand,V(.67*s,.48,-1))
      p[0].copy(shoulder);p[1].copy(elbow);p[2].copy(hand);p[3].copy(hip);p[4].copy(ankle)
    }
    if(!defer)billow(fill,time,plunge)
  }
  const ease=t=>{const x=clamp(t);return x*x*(3-2*x)}
  function poseFrame({time=0,speed=0,turn=0,edge=0,preload=0,flight=0,impact=0,trick=0,tuck:poseTuck=0,transfer=0,flutter=0,snow=null,
    sport='ski',throttle=0,dive=0,wing=1,distance=0,pedal=0,unweight=0,change=0,bend=0}={}){
    equip(sport==='mtb'||sport==='board'||sport==='bike'||sport==='wing'?sport:'ski')
    // Air is an envelope over one flight. Zero at both ends avoids a pose pop.
    const air=sin(PI*clamp(flight))*(trick===4?.72:1), carve=abs(edge), q=air*air
    // Feet fold first, hand closes on the edge, then releases for the landing.
    const hold=poseTuck*ease(flight/.12)*ease((1-flight)/.1)
    const grab=hold*(trick===3?.86:.67),flip=trick===2?.59*hold:0,cross=trick===3?.46*hold:0
    const extension=ease((flight-.555)/.194)*ease((1-flight)/.235)
    // 'hit' decays geometrically at 60 Hz. Recover time since touchdown
    // from that state so a replay seek has the same controlled rebound.
    const brace=.266*ease((flight-.788)/.212)
    const age=-Math.log(max(.0001,impact))/.68
    const compression=.216*impact+.727*age*age*Math.exp(2-2*age)
    const load=clamp(preload+brace+compression+.135*max(0,bend))*(1-air),run=clamp(speed/26)
    // Initiate the carve with the outside knee. The chest stores a little
    // counter-twist until the new edge takes weight, then unwinds.
    const engage=active==='board'?.872+.174*(1-carve)*run:active==='ski'?.946+.167*(1-carve)*run:1+.303*(1-carve)*run
    const cut=clamp(edge*engage,-1,1)*(1-air),bank=abs(cut)
    const rebound=.028*ease((age-2.15)/1.54)*(1-ease((age-3.81)/1.93))
    const pulse=(sin(time*4.8)*.005+rebound+.059*unweight-.021*bend+.015*abs(transfer))*(1-air)
    // Knees lead the edge change, shoulders and baskets follow it. Suppress
    // the counter-rotation as the boots come up into the air for the grab.
    const shift=transfer*(1-air),rib=flutter*(1-air)*(1-load)
    if(active==='board')return rideBoard({time,run,cut,bank,air,load,grab,flip,cross,shift,pulse,turn,snow,hold})
    if(active==='mtb')return mtb.ride({run,cut,bank,load,air,turn,throttle,distance,snow,shift,cross,rib,pedal,grab,pulse,bend,change,unweight})
    if(active==='bike')return rideBike({time,run,cut,bank,load,air,turn,throttle,distance,snow,shift,flip,cross,rib})
    if(active==='wing')return flySuit({time,dive,wing,turn,edge,run,shift})
    // For a speed jump, flex the hips just after extension off the lip,
    // let the feet come underneath, then reach down to meet the slope.
    const float=trick===4?ease((flight-.04)/.295)*ease((.932-flight)/.292):0
    const spot=trick===4?ease((flight-.47)/.26)*ease((1-flight)/.255):0
    const tuck=clamp(run*.724+load*.43)*(1-air)*(1-.85*bank)
    const plant=change*(1-air)*(.31+.69*unweight)
    const drive=bank*bank
    const center=V(cut*(.55+.033*drive)+turn*.024*(1-air)+grab*.094+shift*.083+.032*plant,
      .939-run*.095-bank*.228-drive*.033-load*(.218-.129*bank)-tuck*.125+air*.033-grab*.131-flip*.16-cross*.059-.122*float+pulse+.009*rib+.019*abs(shift),
      .122+run*.043+load*.079-bank*.033-air*.028+.071*float+.026*unweight)
    seat.position.copy(center)
    // Explicit order prevents a board or flight sample affecting a replay seek.
    seat.rotation.set(-.12,-turn*.115+shift*.052,-cut*.27-shift*.045,'XYZ')
    trunk.position.copy(center)
    trunk.rotation.set(-.348-run*.202-load*.225-bank*.118-tuck*.317+air*.109-.49*float-.089*spot-grab*.53-flip*.79-cross*.238,
      -.185*turn+.36*cut+.06*plant-.172*float+.113*spot-grab*.35+cross*.382-shift*.307,-cut*(.43+.116*drive)+.108*float-.068*spot-grab*.534+cross*.236+shift*.231,'ZXY')
    head.rotation.set(-trunk.rotation.x*.72-.03,-.345*turn-.34*cut-grab*.369+shift*.168-.095*plant+.28*extension+.139*float,
      -trunk.rotation.z*.29,'YXZ')
    for(const {s,ski,shin,thigh,sleeve,glove,pole} of limbs){
      const inside=max(0,s*cut),outside=max(0,-s*cut)
      const lead=(s===1?grab:0),trail=(s===-1?grab:0)
      const cadence=sin(4.2*time+1.3*s)*(1-carve)*(1-air), plantSide=max(0,s*plant)
      const roll=-cut*(.769+.059*inside)+cross*s*.46+lead*.31-shift*.092
      ski.rotation.set(air*.084+lead*.328-trail*.212+flip*(.411+.08*s)+cross*(.16+s*.168)-extension*.124+float*(.063+.045*s),
        -s*.017+cut*.036+cross*s*.74+grab*(s===1?.238:-.274)+extension*s*.04,roll,'YXZ')
      ski.position.set(s*(.155+bank*.025+load*.033+air*.051-.056*float+trail*.112-cross*.085+extension*.063),
        .001+abs(sin(roll))*.071+air*.076+(.133+.032*s)*float+lead*.316+trail*.012+flip*.315+cross*(.199+s*.112),
        -.217*inside+.144*outside+cadence*.021-s*shift*.061-.114*air+(.137+.074*s)*float-.145*lead+.201*trail-.178*flip-.073*s*cross)
      // Each binding follows the surface under that specific foot before
      // solving the hip and knee. Do not lengthen the leg to hide a gap.
      if(snow)ski.position.y+=snow(ski.position.x,ski.position.z)
      const ankle=V(0,.147,0).applyQuaternion(ski.quaternion).add(ski.position)
      const hip=center.clone().add(V(s*.103,-s*.048*cut,.012+s*.036*turn))
      const knee=joint(ankle,hip,.445,.46,V(.102*s+cut*.613+.192*cross*s+shift*.214,.114,-1))
      fit(shin,ankle,knee,.445);fit(thigh,knee,hip,.46)
      const shoulder=V(.217*s,.465,-.018).applyQuaternion(trunk.quaternion).add(center)
      let reach=V(s*(.229+.209*inside+.286*outside+.246*air-.226*flip-.146*tuck+.076*extension),
        -.288-.129*inside+.112*outside+load*.129+air*.256+.155*tuck-.176*flip+.08*cross*s+cadence*.035+rib*.016-s*shift*.058,
        -.337+.309*inside+.346*outside-.135*tuck+.123*air-.154*flip+cadence*.041-.071*load+s*shift*.23)
      reach.x+=s*.04*plantSide
      reach.y-=.125*plantSide
      reach.z-=.189*plantSide
      if(trick===4){
        // Soft elbows, one glove reaching lower and the other passing
        // the hip. A short glide never needs the full grab silhouette.
        const sweep=sin(PI*flight)
        reach.lerp(V(s*(.192+.042*s),-.347-.078*s+.048*spot,-.207+.198*s-.163*spot),ease(sweep*1.98))
      }
      if(inside>.39){
        // The inside glove skims the snow. The other arm stays counterbalanced.
        const weight=.79*ease((inside-.66)/.34)
        const dust=snow?snow(shoulder.x+s*.21,shoulder.z-.047):0
        reach.lerp(V(s*.21,.098+dust-shoulder.y,-.047),weight)
      }
      if(flip)reach.lerp(V(s*.08,-.34,-.018),flip*.69)
      if(trail)reach.lerp(V(-.51,.113,.094),trail*.76)
      if(lead){
        const target=V(.072,.057,-.206).applyQuaternion(ski.quaternion).add(ski.position).sub(shoulder)
        reach.lerp(target,lead)
      }
      reach.clampLength(.15,.637)
      const hand=shoulder.clone().add(reach)
      const elbow=joint(hand,shoulder,.33,.315,V(.688*s,-.23+air*.38+.55*inside,1-.65*inside))
      fit(sleeve,elbow,shoulder,.315)
      const wrist=hand.clone().lerp(elbow,.137)
      fit(glove,wrist,elbow,.285)
      pole.position.copy(hand)
      // Keep snow baskets behind the boots, with the inside pole reaching
      // the surface on a carve. In flight they sweep out behind the wrists.
      // Account for basket radius when the shaft is almost horizontal and
      // sample its own patch of snow instead of using the boot height.
      const sweep=s*(.298+inside*.07+outside*.543+air*.214+.061*cadence-.113*float-.091*tuck+.21*lead+.092*inside)+cut*.028
      const clearance=.064+(1-inside)*(.025+run*.034+outside*.089+cadence*.011)-.061*plantSide
      const carry=1-.65*air-.134*tuck+.073*plantSide-.119*outside
      let dy=clamp((hand.y-clearance)/1.16,-.12,.955)*carry
      if(snow){
        const along=1.11*sqrt(1-dy*dy)
        const height=snow(hand.x+along*sin(sweep),hand.z+along*cos(sweep))
        dy=clamp((hand.y-height-clearance)/1.16,-.12,.955)*carry
      }
      const horizontal=sqrt(1-dy*dy)
      pole.quaternion.setFromUnitVectors(up,V(horizontal*sin(sweep),-dy,horizontal*cos(sweep)))
    }
  }
  // Keep the start and end poses deterministic. A replay can seek straight
  // into any frame, with no spring state from the previous camera cut.
  const fadeBetween=(t,a,b)=>ease((t-a)/(b-a)),Q=()=>new T.Quaternion()
  const gearFade={value:1},bootFade={value:1}
  function coverage(mat,fade,boot=false){
    // Identical coverage in the colour and depth passes. The wind strips
    // the equipment out in small flecks without changing transparency order.
    const base=mat.onBeforeCompile
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer)
      shader.uniforms.equipmentCoverage=fade
      shader.fragmentShader='uniform float equipmentCoverage;\n'+shader.fragmentShader.replace(
        '#include <alphatest_fragment>',`#include <alphatest_fragment>
        if(equipmentCoverage<.9999){
          float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(${boot?'1.-grain':'grain'}>=equipmentCoverage)discard;
        }`)
    }
    mat.customProgramCacheKey=()=>boot?'alpine-flight-boot':'alpine-snow-kit'
    materials.push(mat)
    return mat
  }
  const equipment=new Map(),snowDepth=coverage(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),gearFade)
  for(const assembly of [deck,bike,mtb.root,mtb.helmet,...limbs.flatMap(l=>[l.ski,l.pole])])assembly.traverse(node=>{
    if(!node.isMesh)return
    const mat=node.material
    if(!equipment.has(mat))equipment.set(mat,coverage(mat.clone(),gearFade))
    node.material=equipment.get(mat);node.customDepthMaterial=snowDepth
  })
  const flightBoot=coverage(gear.clone(),bootFade,true)
  const flightDepth=coverage(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),bootFade,true)
  for(const shoe of wingShoes){shoe.material=flightBoot;shoe.customDepthMaterial=flightDepth}
  function supportFrame(ground){
    // RideBike solves in chassis space, while snow and flight solve in rig
    // space. Convert the anchors before interpolating their arcs.
    const inRig=p=>p.applyQuaternion(rider.quaternion).add(rider.position)
    const orient=node=>rider.quaternion.clone().multiply(node.quaternion)
    const torso=orient(trunk),pelvis=orient(seat)
    const center=inRig(seat.position.clone())
    const local=(pt,rot)=>pt.clone().sub(center).applyQuaternion(rot.clone().invert())
    const frame=limbs.map((l,i)=>{
      const end=(mesh,length)=>inRig(point(mesh,0,length*mesh.scale.y,0))
      const hip=end(l.thigh,.46),shoulder=end(l.sleeve,.315)
      const ankle=inRig(l.shin.position.clone()),knee=inRig(l.thigh.position.clone())
      const hand=end(l.glove,-.285*.137/.863),elbow=inRig(l.sleeve.position.clone())
      let boot
      if(ground==='board')boot=deck.quaternion.clone().multiply(boardShoes[i].quaternion)
      else if(ground==='mtb')boot=mtb.shoeOrientation(i)
      else if(ground==='bike')boot=chassis.quaternion.clone().multiply(Q().setFromAxisAngle(up,-l.s*.071))
      else boot=(ground==='ski'?l.ski:wingShoes[i]).quaternion.clone()
      return {hip:local(hip,pelvis),shoulder:local(shoulder,torso),boot,
        leg:chain(hip,knee,ankle,l.thigh,l.shin),arm:chain(shoulder,elbow,hand,l.sleeve,l.glove)}
    })
    return {center,torso,pelvis,head:head.quaternion.clone(),frame}
  }
  function chain(anchor,hinge,tip,upper,lower){
    const axis=tip.clone().sub(anchor),length=axis.length()
    axis.normalize()
    const bend=hinge.clone().sub(anchor)
    bend.addScaledVector(axis,-bend.dot(axis)).normalize()
    // Preserve axial rotation of the side-on snowboard boots and knee pads.
    const twist=(mesh,dir)=>{
      const q=Q().setFromUnitVectors(up,dir.normalize()).invert().multiply(rider.quaternion).multiply(mesh.quaternion)
      return 2*Math.atan2(q.y*Math.sign(q.w||1),abs(q.w))
    }
    return {axis,length,bend,upper:twist(upper,anchor.clone().sub(hinge)),lower:twist(lower,hinge.clone().sub(tip))}
  }
  function arc(start,via,end,t){
    const v=1-t
    return start.clone().multiplyScalar(v*v).addScaledVector(via,2*v*t).addScaledVector(end,t*t).normalize()
  }
  function reach(anchor,a,b,t,via,bend,extension,limit){
    const axis=arc(a.axis,via,b.axis,t)
    const length=clamp(a.length+(b.length-a.length)*t+extension*sin(PI*t),.16,limit+max(0,a.length-limit)*(1-t))
    // Transport each elbow or knee onto one common bend plane. Interpolating
    // its direction in Cartesian space can turn a snowboard elbow inside out
    // when the hand sweeps from behind the hip to the leading edge.
    via.normalize()
    const pole=bend.addScaledVector(via,-bend.dot(via)).normalize()
    const twist=chain=>{
      const normal=chain.bend.clone().applyQuaternion(Q().setFromUnitVectors(chain.axis,via))
      return Math.atan2(via.dot(V().crossVectors(pole,normal)),pole.dot(normal))
    }
    const t0=twist(a),t1=twist(b)
    pole.applyAxisAngle(via,t0+(t1-t0)*t).applyQuaternion(Q().setFromUnitVectors(via,axis))
    return [anchor.clone().addScaledVector(axis,length),pole]
  }
  let changing=false
  function resetTransfer(){
    changing=false;active=''
    bike.position.set(0,0,0);bike.quaternion.identity()
    mtb.root.position.set(0,0,0);mtb.root.quaternion.identity()
    for(const l of limbs)l.pole.scale.setScalar(1)
    gearFade.value=bootFade.value=1
  }
  function transition(o,ground,u){
    const {time=0,dive=0,wing=1,turn=0,edge=0,exit=false}=o
    const motor=ground==='bike'||ground==='mtb',board=ground==='board'
    // First sample the original pose on this very rig. The hands are still
    // on the bars or poles, and each foot starts on its own binding.
    const push=fadeBetween(u,.025,.51)
    poseFrame({...o,sport:ground,flight:0,trick:0,impact:0,
      throttle:exit?0:o.throttle,preload:exit?.46*(1-push):clamp(o.preload??.48)*(1-push)})
    const source=supportFrame(ground)
    equip('wing')
    flySuit({time,dive,wing,turn,edge,defer:true})
    const target=supportFrame('wing')
    const hips=fadeBetween(u,.047,.85),chest=fadeBetween(u,.031,.784)
    const stride=fadeBetween(u,motor?.12:.081,.91)
    const spread=fadeBetween(u,motor?.062:.025,.858)
    const tension=fadeBetween(u,exit?.19:.207,.807)
    const impulse=sin(PI*fadeBetween(u,.014,.84))
    const center=source.center.lerp(target.center,hips)
    center.y+=impulse*(motor?.073:exit?.105:.149)
    center.z-=impulse*(motor?.099:.125)
    trunk.position.copy(center);seat.position.copy(center)
    seat.quaternion.copy(source.pelvis).slerp(target.pelvis,hips)
    trunk.quaternion.copy(source.torso).slerp(target.torso,chest)
    head.quaternion.copy(source.head).slerp(target.head,fadeBetween(u,.045,.774))
    const release=fadeBetween(u,exit?.066:.098,motor?.456:.381)
    gearFade.value=motor&&o.approach?1:1-release
    bootFade.value=fadeBetween(u,.051,.202)
    const show=gearFade.value>.0001
    deck.visible=board&&show;bike.visible=ground==='bike'&&show;mtb.root.visible=mtb.helmet.visible=ground==='mtb'&&show
    const fall=fadeBetween(u,.079,motor?.482:.41)
    if(board){
      deck.position.y-=fall*.25;deck.position.z+=fall*.31
      deck.rotateX(-.24*fall)
    }else if(motor){
      const vehicle=ground==='mtb'?mtb.root:bike
      if(o.approach){
        vehicle.position.copy(o.approach.position).multiplyScalar(o.approach.blend)
        vehicle.quaternion.identity().slerp(o.approach.rotation,o.approach.blend)
      }else{
        vehicle.position.set(0,-.61*fall,.36*fall)
        vehicle.rotation.set(-.18*fall,0,0)
      }
    }
    for(let i=0;i<2;i++){
      const l=limbs[i],s=l.s,a=source.frame[i],b=target.frame[i]
      const hip=a.hip.lerp(b.hip,hips).applyQuaternion(seat.quaternion).add(center)
      const shoulder=a.shoulder.lerp(b.shoulder,chest).applyQuaternion(trunk.quaternion).add(center)
      const [ankle,kneePlane]=reach(hip,a.leg,b.leg,stride,V(.18*s,-.75,.616),
        V(.144*s,-.58,-.853),exit?-.023:.044,.9045)
      leg(l,ankle,hip,kneePlane)
      l.shin.rotateY(a.leg.lower*(1-stride));l.thigh.rotateY(a.leg.upper*(1-stride))
      const shoe=wingShoes[i]
      shoe.visible=bootFade.value>.0001
      shoe.quaternion.copy(a.boot).slerp(b.boot,stride)
      shoe.position.copy(ankle).sub(V(0,.118,0).applyQuaternion(shoe.quaternion))
      const [hand,elbowPlane]=reach(shoulder,a.arm,b.arm,spread,
        V(s*.954,-.195,-.316),V(.811*s,.394,.242),exit?-.035:.024,.6445)
      const elbow=arm(l,shoulder,hand,elbowPlane)
      l.sleeve.rotateY(a.arm.upper*(1-spread));l.glove.rotateY(a.arm.lower*(1-spread))
      l.ski.visible=l.pole.visible=ground==='ski'&&show
      if(l.ski.visible){
        l.ski.position.y-=fall*.22;l.ski.position.z+=fall*.36
        l.ski.rotateX(-fall*.206);l.ski.rotateY(fall*s*.089)
        l.pole.position.copy(hand)
        l.pole.scale.y=1-.86*fadeBetween(u,.026,.369)
        const back=Q().setFromUnitVectors(up,V(.11*s,-.23,.965).normalize())
        l.pole.quaternion.slerp(back,fadeBetween(u,0,.38))
      }
      const sailSide=sail[i]
      sailSide[0].copy(shoulder);sailSide[1].copy(elbow);sailSide[2].copy(hand)
      sailSide[3].copy(hip);sailSide[4].copy(ankle)
    }
    membrane.visible=tension>.001
    if(membrane.visible)billow(clamp(wing),time,clamp(dive),tension)
    changing=true
  }
  function pose(o={}){
    if(changing)resetTransfer()
    if(o.sport==='wing'&&Number.isFinite(o.unfold)&&o.unfold<1){
      const ground=o.gear==='mtb'||o.gear==='bike'||o.gear==='board'?o.gear:'ski'
      transition(o,ground,clamp(o.unfold))
    }else poseFrame(o)
    bendWaist()
  }
  pose()
  let disposed=false
  function dispose(){
    if(disposed)return
    disposed=true
    for(const mesh of meshes)mesh.geometry.dispose()
    for(const mat of materials)mat.dispose()
    for(const map of maps)map.dispose()
    root.removeFromParent()
  }
  function markers(focus,l,r){
      head.getWorldPosition(focus)
      if(active==='ski'){
        limbs[0].ski.localToWorld(l.set(0,.055,.77))
        limbs[1].ski.localToWorld(r.set(0,.055,.77))
      }
    }
    return {root,pose,contacts,dispose,markers}
}
