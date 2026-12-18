import {score} from './music.js'
import {clamp} from './src/course.js'

export const clips={
  bike_hub:'./assets/audio/bike_hub.mp3',
  board_carve:'./assets/audio/board_carve.mp3',
  moto_engine:'./assets/audio/moto_engine.mp3',
  music_main:'./assets/audio/music_main.mp3',
  sfx_bail:'./assets/audio/sfx_bail.mp3',
  sfx_finish:'./assets/audio/sfx_finish.mp3',
  sfx_gate_miss:'./assets/audio/sfx_gate_miss.mp3',
  sfx_gate_pass:'./assets/audio/sfx_gate_pass.mp3',
  sfx_grab:'./assets/audio/sfx_grab.mp3',
  sfx_land_dirt:'./assets/audio/sfx_land_dirt.mp3',
  sfx_land_snow:'./assets/audio/sfx_land_snow.mp3',
  sfx_pop:'./assets/audio/sfx_pop.mp3',
  sfx_preload:'./assets/audio/sfx_preload.mp3',
  sfx_scrape:'./assets/audio/sfx_scrape.mp3',
  sfx_spin_whoosh:'./assets/audio/sfx_spin_whoosh.mp3',
  sfx_sprint:'./assets/audio/sfx_sprint.mp3',
  sfx_start:'./assets/audio/sfx_start.mp3',
  sfx_stomp:'./assets/audio/sfx_stomp.mp3',
  sfx_swap:'./assets/audio/sfx_swap.mp3',
  sfx_wing_deploy:'./assets/audio/sfx_wing_deploy.mp3',
  ski_edge:'./assets/audio/ski_edge.mp3',
  ski_glide:'./assets/audio/ski_glide.mp3',
  snow_powder:'./assets/audio/snow_powder.mp3',
  tyre_gravel:'./assets/audio/tyre_gravel.mp3',
  wind_high:'./assets/audio/wind_high.mp3',
  wind_low:'./assets/audio/wind_low.mp3',
  wing_rush:'./assets/audio/wing_rush.mp3'
}
const sounds={spring:'preload',jump:'pop',spin:'spin_whoosh',grab:'grab',
  scrape:'scrape',brake:'scrape',fall:'bail',pass:'gate_pass',miss:'gate_miss',
  swap:'swap',take:'wing_deploy',touch:'land_snow',start:'start',finish:'finish',sprint:'sprint'}
export function feedback(e){
 if(e.type==='landing')return e.result==='stomp'||e.result==='bail'?e.result:e.surface==='gravel'?'land_dirt':'land_snow'
 return sounds[e.type]
}
export function layers(s){
 const speed=clamp(s.speed/38),high=clamp((speed-.35)/.5),edge=clamp(Math.abs(s.load)+Number(s.braking))
 const wind=.065+.15*speed+.155*s.throttle,contact=.33*clamp((speed-.08)/.56)
 const mix={wind_low:(1-high)*wind,wind_high:high*wind*(s.wing?.31:1)}
 if(s.wing)mix.wing_rush=.24+.23*s.throttle
 else if(!s.air&&!s.bail){
   const powder=s.surface==='powder'
   if(powder)mix.snow_powder=contact*(.93+.25*edge)
   const snow=contact*(powder?.19:1)
   if(s.sport==='ski'){
     mix.ski_glide=snow*(1-.87*edge)
     mix.ski_edge=snow*edge*1.34
   }else if(s.sport==='board')mix.board_carve=snow*(.78+.53*edge)
   else{
     if(s.surface==='gravel')mix.tyre_gravel=contact*(1.09+.38*edge)
     else if(!powder)mix.snow_powder=snow*.79
     if(s.sport==='mtb')mix.bike_hub=(.14+.10*s.throttle)*clamp(speed*2)
     if(s.sport==='bike')mix.moto_engine=.23+.21*s.throttle
   }
 }
 return mix
}
async function bytes(path,signal){
 if(path.startsWith('data:'))return Uint8Array.from(atob(path.slice(path.indexOf(',')+1)),x=>x.charCodeAt(0)).buffer
 const response=await fetch(path,{signal})
 if(!response.ok)throw Error('MP3 '+response.status)
 return response.arrayBuffer()
}
export function alpineSound(){
 let context,bus,music,ready=false,playing=false,closed=false,quiet=false,enabled=true
 const abort=new AbortController(),buffers=new Map(),loops=new Map(),retiring=new Set(),hits=new Set(),pending=[]
 let latest=null
 function init(){
   if(closed||context)return
   try{context=new AudioContext({sampleRate:48000})}catch{return}
   bus=context.createGain();bus.gain.value=quiet?0:.88;bus.connect(context.destination)
   music=score(context,bus);music.enable(enabled)
   void Promise.all(Object.entries(clips).map(async ([id,path])=>{
     try{
       const data=await bytes(path,abort.signal)
       if(closed)return
       const buffer=await context.decodeAudioData(data)
       if(!closed)buffers.set(id,buffer)
     }catch{if(!closed)console.warn('无法解码录音',id)}
   })).then(()=>{
     if(closed)return
     ready=true
     if(playing)start()
   })
 }
 function start(){
   music.start(buffers.get('music_main'))
   for(const e of pending.splice(0))event(e)
   if(latest)update(latest)
 }
 function voice(id,loop,volume){
   const buffer=buffers.get(id)
   if(!buffer)return
   const src=context.createBufferSource(),gain=context.createGain()
   src.buffer=buffer;src.loop=loop;gain.gain.value=volume
   src.connect(gain).connect(bus)
   const node={src,gain}
   src.onended=()=>{src.disconnect();gain.disconnect();hits.delete(node);retiring.delete(node)}
   src.start()
   return node
 }
 function event(e){
   if(!playing||closed||quiet||!context)return
   const kind=feedback(e)
   if(!kind)return
   if(!ready){if(pending.length<24)pending.push(e);return}
   const impact=kind==='stomp'||kind==='bail'
   if(impact)music.duck(kind==='bail')
   const hit=voice('sfx_'+kind,false,impact?.73:kind.startsWith('gate')?.41:.55)
   if(hit)hits.add(hit)
 }
 function update(s){
   if(!playing||closed)return
   latest=s
   if(!ready)return
   music.update(s)
   const now=context.currentTime,wanted=s.done?{}:layers(s)
   for(const [id,node] of loops)if(!(id in wanted)){
     node.gain.gain.setTargetAtTime(0,now,.01)
     retiring.add(node)
     node.src.stop(now+.048)
     loops.delete(id)
   }
   for(const [id,volume] of Object.entries(wanted)){
     let node=loops.get(id)
     if(!node){
       if(loops.size+retiring.size>=6)continue
       node=voice(id,true,0)
       if(!node)continue
       loops.set(id,node)
     }
     node.gain.gain.setTargetAtTime(volume,now,.033)
     if(id==='bike_hub')node.src.playbackRate.setTargetAtTime(.84+.45*s.throttle,now,.055)
     if(id==='moto_engine')node.src.playbackRate.setTargetAtTime(.69+.5*s.throttle+s.speed*.018,now,.055)
   }
 }
 function clear(){
   music?.stop()
   for(const {src,gain} of [...loops.values(),...retiring,...hits]){src.stop();src.disconnect();gain.disconnect()}
   loops.clear();retiring.clear();hits.clear();pending.length=0;latest=null
 }
 function play(v,preserve=false){
   if(closed)return
   playing=v
   if(!context)return
   if(v){
     void context.resume().catch(()=>{})
     if(ready)start()
   }else{
     if(!preserve)clear()
     void context.suspend().catch(()=>{})
   }
 }
 return {init,play,event,update,
   mute(v){quiet=v;if(bus)bus.gain.setTargetAtTime(v?0:.88,context.currentTime,.009)},
   music(v){enabled=v;music?.enable(v)},
   copy(){
     if(closed||!context?.createMediaStreamDestination)return
     const dest=context.createMediaStreamDestination();bus.connect(dest)
     const track=dest.stream.getAudioTracks()[0]
     let done=false
     return {track,close(){if(done)return;done=true;bus.disconnect(dest);track?.stop()}}
   },
   dispose(){
     if(closed)return
     closed=true;abort.abort();clear();buffers.clear()
     music?.dispose();bus?.disconnect();void context?.close().catch(()=>{})
   }
 }
}
