// Offline presentation and the platform player use exactly the same assets.
import {clips} from '../game/audio.js'
import {createRequire} from 'node:module'
const {build}=createRequire(import.meta.url)(process.env.ZC_ESBUILD||'esbuild')
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
const here=fileURLToPath(import.meta.url)
export const project=resolve(dirname(here),'..')
export async function renderHTML({packed=false,root=project}={}){
 const game=resolve(root,'game'),text=f=>readFile(resolve(game,f),'utf8').then(s=>s.replaceAll('\r\n','\n'))
 const data=async(f,type)=>'data:'+type+';base64,'+(await readFile(resolve(game,f))).toString('base64')
 const [shell,css,config,credits,three,inter,compiled]=await Promise.all([
    text('index.html'),text('style.css'),text('game_config.json'),text('CREDITS.txt'),
    text('THREE-LICENSE.txt'),text('Inter-OFL.txt'),build({
      absWorkingDir:game,entryPoints:['game.js'],platform:'browser',format:'iife',bundle:true,minify:true,write:false,
      legalComments:'inline',charset:'utf8',target:['es2022'],logLevel:'silent'
    })
 ])
 const swap=(s,from,to)=>{
    if(!s.includes(from))throw Error('Asset not linked: '+from.slice(0,60))
    return s.split(from).join(to)
 }
 let style=css,code=compiled.outputFiles[0].text
 for(const f of ['regular.woff2','bold.woff2'])style=swap(style,'./'+f,await data(f,'font/woff2'))
 for(const f of ['alpine-crags.jpg','alpine-crags-lite.jpg'])code=swap(code,'./'+f,await data(f,'image/jpeg'))
 for(const f of Object.values(clips))code=swap(code,f,await data(f,'audio/mpeg'))
 const settings=JSON.stringify(JSON.parse(config)).replaceAll('<','\\u003c')
 const prelude='window.ALPINE_PACKED=true;'+(packed?'window.ALPINE_EMBED=true;':'')+'window.gameConfig=window.gameConfig||'+(packed?'{"course":"tour","sport":"ski","speed":22,"gateWidth":9,"target":12,"scene":"sunset"}':settings)+';'
 const license=[credits,three,inter].join('\n\n').replaceAll('-->','-- >')
 let html=swap(shell,'<link rel="stylesheet" href="./style.css">','<style>'+style+'</style>')
 html=swap(html,'<script type="module" src="./game.js"></script>','<!--\n'+license+'\n-->\n<script>'+prelude+code.replace(/<\/script/ig,'<\\/script')+'</script>')
 if(/<script[^>]+src=|<link[^>]+rel="stylesheet"/i.test(html))throw Error('Unexpected external document link')
 if(Buffer.byteLength(html)>6_250_000)throw Error('Player HTML is above 6.25 MB')
 return html
}
if(process.argv[1]&&resolve(process.argv[1])===here){
 const dest=resolve(process.argv[2]||resolve(project,'output','燃雪山脊-直接试玩.html'))
 const html=await renderHTML()
 await mkdir(dirname(dest),{recursive:true})
 await writeFile(dest,html)
 console.log(JSON.stringify({file:dest,bytes:Buffer.byteLength(html),sha256:createHash('sha256').update(html).digest('hex')}))
}
