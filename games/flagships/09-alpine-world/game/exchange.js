import {short,countMarks,missions,coaching,challenge} from './src/tour.js'
import {names} from './src/course.js'
export function cue(s,splits,side){
 const stage=s.zone
 if(s.lesson>s.t)return '◆ 本段达成　'+countMarks(s)+' / 5'
 const next=s.team[stage+1],lead=splits[stage+1]-s.d
 if(next&&lead<=s.speed*2.3)return '换项　'+short[next]+'　'+Math.ceil(lead)+' m'
 if(s.marks&(1<<stage))return '✓ '+short[s.sport]+'　'+countMarks(s)+' / 5'
 return missions[challenge(s)]
}
export function legend(s){
 return s.team.map((k,i)=>'<b>'+short[k]+'</b>').join('<i>›</i>')
}
export function rallyPanel(s){
 const miss=s.team.findIndex((_,i)=>!(s.marks&(1<<i)))
 const focus=miss===4?'finish':s.team[miss]
 return '<div class="rally-sheet"><div>'+s.team.map((k,i)=>'<span class="'+(s.marks&(1<<i)?'hit':'')+'">'+
   (s.marks&(1<<i)?'◆ ':'◇ ')+short[k]+'</span>').join('')+'</div>'+
   '<p>'+(miss===-1?'五段动作全部达成':names[miss]+'　·　'+coaching[focus])+'</p></div>'
}
