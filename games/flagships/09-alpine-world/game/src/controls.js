import {clamp} from './course.js'

// a6 commands keep the three-column replay format. Two extra bits encode
// four levels of brake pressure, with BRAKE alone meaning a keyboard stop.
export const JUMP=1,SPRINT=2,BRAKE=4,SPIN=8,FLIP=16
export const taps={jump:JUMP,spin:SPIN,flip:FLIP,Space:JUMP,KeyJ:SPIN,KeyK:FLIP}
export function validMask(mask){
 return Number.isSafeInteger(mask)&&mask>=0&&mask<128&&
   (mask&(SPIN|FLIP))!==(SPIN|FLIP)&&(!(mask&96)||!!(mask&BRAKE))
}
export const pressure=mask=>mask&BRAKE?1-(mask>>5)*.25:0
export function drag(dx,dy,previous=0){
 const stop=previous?dy>24:dy>40&&dy>Math.abs(dx)
 return {axis:Math.sign(dx)*clamp((Math.abs(dx)-5)/39)||0,
   brake:stop?clamp((dy-32)/40,.25,1):0}
}
export function readControls(keys,pointers,tap=0){
 const held=(...names)=>names.some(k=>keys.has(k))
 let axis=Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft'))
 let brake=held('KeyS','ArrowDown')?1:0
 let mask=tap
 if(held('KeyW','ArrowUp','ShiftLeft','ShiftRight'))mask|=SPRINT
 for(const p of pointers.values()){
   if(p.id==='sprint')mask|=SPRINT
   if(p.id==='world'){
     axis+=p.axis
     brake=Math.max(brake,p.brake)
   }
 }
 if(brake)mask|=BRAKE|((4-Math.round(brake*4))<<5)
 return [clamp(axis,-1,1),mask]
}
