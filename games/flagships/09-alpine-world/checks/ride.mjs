// Deterministic tour inputs for rules and ranking tests only.
import {SPIN,SPRINT,FLIP} from '../game/src/controls.js'
import {enter,step,waiting,airTime} from '../game/src/rules.js'
const pilot=(s)=>{const g=s.next, k=s.sport,dx=g?g.x-s.x:0,dist=g?g.d-s.d:0
 const steer=k==='board'&&dist>(s.zone===1&&g?.i!==8?21:15)?0:(dx-.105*s.v)*.32
 let act=0
 if(s.wing)act=g?.i%3===1&&dist<15?SPRINT:0
 else if(s.air)act=s.air.big&&airTime(s)>.27&&airTime(s)<.42?FLIP:0
 else if(waiting(s)<=6)act=SPIN
 else if((k==='mtb'||k==='bike')&&dist<22&&g)act=SPRINT
 return [Math.round(Math.max(-1,Math.min(1,steer))*8)/8,act]}
export function teamRun(options){
 const s=enter({...options,course:'tour'})
 let buttons
 while(!s.done&&s.tick<12000){
    if(s.tick%5===0)buttons=pilot(s)
    step(s,...buttons)
 }
 if(!s.win)throw Error('测试选手未完赛')
 return s
}
