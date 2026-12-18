import * as T from './three.module.min.js'
import {terrain,centre,sections,fade} from './src/course.js'
import {short} from './src/tour.js'

// Reuse a single travelling pool. Both transfer points are far enough apart
// that the two gates can never be visible at once. Do not add per-frame textures.
export function relayWorld(scene,low,print){
 const styles={mtb:['MTB','#ffaf56'],ski:['ALPINE','#f6ff65'],board:['BOARD','#57eeff'],bike:['MOTO','#ff9555']}
 const root=new T.Group(),cube=new T.BoxGeometry(),signGeo=new T.PlaneGeometry(19.4,1.87)
 const dark=new T.MeshStandardMaterial({color:0x142639,roughness:.52,metalness:.53})
 const bright=new T.MeshBasicMaterial({color:0xffffe4,toneMapped:false})
 const accent=new T.MeshBasicMaterial({color:0xeaff3e,toneMapped:false})
 const mat={};scene.add(root)
 for(const [gear,[label,tint]]of Object.entries(styles)){
    const strip=print(low?768:1536,low?80:160,(g,w,h)=>{
      g.scale(w/1536,h/160)
      g.fillStyle='#101e33';g.fillRect(0,0,1536,160)
      const bar=g.createLinearGradient(0,0,200,0)
      bar.addColorStop(0,tint);bar.addColorStop(1,'#101e33')
      for(let j=0;j<2;j++){
        g.save()
        if(j){g.translate(1536,0);g.scale(-1,1)}
        g.fillStyle=bar;g.fillRect(0,0,200,160);g.fillStyle=tint
        for(let k=0;k<4;k++){
          const a=161+k*46
          g.beginPath();g.moveTo(a,22);g.lineTo(a+27,22);g.lineTo(a+66,80);g.lineTo(a+27,138)
          g.lineTo(a,138);g.lineTo(a+39,80);g.fill()
        }
        g.restore()
      }
      g.fillStyle='white';g.textAlign='center'
      g.font='italic 1000 108px Arial';g.fillText(label,657,118,497)
      g.fillStyle=tint;g.font='900 77px "Microsoft Yahei",sans-serif';g.fillText(short[gear],1034,108,206)
    })
    mat[gear]=new T.MeshBasicMaterial({map:strip,toneMapped:false})
 }
 const board=new T.Mesh(signGeo,mat.ski);root.add(board)
 board.position.set(0,6.38,.566)
 const frames=[]
 function piece(m,x,y,z,w,h,dep,angle=0){
    const part=new T.Mesh(cube,m);root.add(part)
    part.position.set(x,y,z);part.scale.set(w,h,dep);part.rotation.z=angle
    part.castShadow=!low&&m===dark;return part
 }
 piece(dark,0,6.41,0,21.9,2.06,1.08)
 piece(accent,0,5.39,.6,21.97,.14,.154)
 piece(bright,0,7.48,.075,21.63,.071,.38)
 for(const side of [-1,1]){
   piece(dark,side*10.71,2.2,0,1.08,9.5,1.15,-.047*side)
   piece(accent,side*10.64,2.8,.63,.23,7.5,.16,-.047*side)
   piece(accent,side*9.74,5.09,-.06,.38,3.33,.38,-side*.81)
   for(const z of [3,7,11,15]){
      const post=piece(accent,side*10.44,1,z,.145,2.33,.18,side*-.108)
      frames.push(post)
   }
 }
 // Windward snow grains flare briefly at the actual exchange. World-space
 // motion uses race distance, so pause, replay and reduced motion stay coherent.
 const N=low?52:144
 const a=new Float32Array(N*3),land=new T.BufferGeometry()
 land.setAttribute('position',new T.BufferAttribute(a,3))
 const strip=new T.PointsMaterial({color:0xe8fbff,size:.093,transparent:true,depthWrite:false,opacity:.8})
 const spray=new T.Points(land,strip)
 spray.frustumCulled=false;root.add(spray)
 let station=0,prior=''
 function update(s,t){
   const k=s.d<495?1:2,d=sections[k],f=d-s.d
   root.visible=Boolean(s.team)&&f<195&&f>-17
   if(!root.visible)return
   const gear=s.team[k]
   if(station!==k||prior!==gear){
     station=k;prior=gear
     const x=centre(d),y=terrain(x,d)
     root.position.set(x,y,-d)
     accent.color.set(styles[gear][1])
     board.material=mat[gear]
     for(const post of frames){
       const p=post.position
       p.x=centre(d-p.z)-x+Math.sign(p.x)*10.47
       p.y=terrain(p.x+x,d-p.z)-y+.9
     }
   }
   const t0=1-fade(f,0,7),p=t0*fade(f,-11,-1)
   spray.visible=p>.01
   if(!spray.visible)return
   strip.opacity=.81*p
   for(let i=0;i<N;i++){
     const side=i%2?1:-1,q=(i*.61803)%1,b=Math.sin(i*77.53)
     const age=(t0*.73+.22*q)
     a[i*3]=s.x+side*(.32+age*(1.6+1.37*q))
     a[i*3+1]=.14+Math.sin(age*Math.PI)*(.35+.59*q)+b*.17
     a[i*3+2]=f+1.12+age*(2.3+.67*b)
   }
   land.attributes.position.needsUpdate=true
 }
 function dispose(){
    root.removeFromParent()
    for(const f of [cube,signGeo,land,strip,dark,bright,accent,...Object.values(mat)]){f.map?.dispose();f.dispose()}
 }
 return {update,dispose}
}
