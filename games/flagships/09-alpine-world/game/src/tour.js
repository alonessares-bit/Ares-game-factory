// The same five sections support three equipment rotations. No DOM, network, clock or random source.
export function stageFlight(lead) {
 if(lead==='ski'||lead==='board')return [lead,'mtb',lead==='ski'?'board':'ski','wing',lead]
 if(lead==='bike')return ['bike','board','ski','wing','bike']
 throw Error('未知出发装备')
}
export const short={mtb:'山地车',ski:'双板',bike:'摩托',board:'单板',wing:'翼装'}
export const missions={mtb:'冲刺踩踏通过一道门',ski:'点转体或空翻，完成一招',board:'压刃转弯过一道门',bike:'冲刺通过一道门',wing:'俯冲穿过一个光环',finish:'冲刺段通过四道旗门'}
export const coaching={
 mtb:'在门前按住冲刺键踩踏，瞄准门心。',
 ski:'点转体或空翻直接起跳。亮坡上再点另一招，落稳加倍。',
 board:'入弯时按方向，让单板侧倾穿过旗门。',
 bike:'过门前按住冲刺至少半秒，方向对准门心。',
 wing:'近环时短按俯冲，下沉穿环，松手拉平。',
 finish:'来回穿四门，短按转向，提前回正。'
}
export const challenge=s=>s.zone===4?'finish':s.sport
export function resetStage(s,z){
 // A held sprint carries across the exchange, just like the rider’s line.
 s.first=s.index;s.armed=0;s.lesson=0
 if(z===3){s.swapTo=s.team[4];return}
 const next=s.team[z]
 s.gear=next;s.sport=next;s.swapTo=null;s.depart=1
 if(z===4)s.wing=false
}
export function tourTick(s){
 if(s.marks&(1<<s.zone))return
 const k=challenge(s)
 if(k==='ski'&&s.air?.active)s.armed=1
 let pass=false,land=false
 for(const e of s.events){
   if(e.type==='pass')pass=true
   if(e.type==='landing'&&e.val>0)land=true
 }
 const earned=k==='finish'?s.zoneHits>=4:k==='ski'?s.armed&&land:
    k==='bike'||k==='mtb'?pass&&s.sprinting&&s.throttle>.8:k==='wing'?pass&&s.depth>2:
    pass&&Math.abs(s.edge)>.42&&Math.abs(s.steer)>=.25
 if(land||!s.air)s.armed=0
 if(!earned)return
 s.marks|=1<<s.zone;s.lesson=s.t+1.5
 s.events.push({type:'mark',at:s.t,zone:s.zone})
}
export function countMarks(s){
 return s.team.reduce((n,_,i)=>n+((s.marks>>i)&1),0)
}
