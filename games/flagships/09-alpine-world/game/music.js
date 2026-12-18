// The source loops at the decoded sample boundary, including at 48 kHz.
// Keep side-chain automation separate from the flight / finish envelope.
export function score(context,bus){
 const level=context.createGain(),duck=context.createGain()
 level.gain.value=0
 level.connect(duck).connect(bus)
 let source=null,enabled=true,target=.56
 const adjust=()=>level.gain.setTargetAtTime(enabled?target:0,context.currentTime,.075)
 function stop(){
   if(source){source.stop();source.disconnect();source=null}
   duck.gain.cancelScheduledValues(0);duck.gain.value=1
 }
 return {
   start(buffer){
     if(source||!buffer)return
     source=context.createBufferSource()
     source.buffer=buffer;source.loop=true
     source.connect(level);source.start()
     level.gain.value=enabled?target:0
   },
   update(s){
     const next=(s.c.end-s.d<100?.68:.56)*(s.air?.73:1)
     if(next!==target){target=next;adjust()}
   },
   duck(bail){
     const now=context.currentTime
     duck.gain.cancelScheduledValues(now)
     duck.gain.setTargetAtTime(bail?.5:.63,now,.007)
     duck.gain.setTargetAtTime(1,now+(bail?.34:.24),.17)
   },
   enable(v){enabled=v;adjust()},
   stop,
   dispose(){stop();level.disconnect();duck.disconnect()}
 }
}
