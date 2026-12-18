import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {stat,realpath} from 'node:fs/promises'
import {extname,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
const contentTypes={'.mp3':'audio/mpeg','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.gz':'application/gzip','.txt':'text/plain; charset=utf-8','.mp4':'video/mp4'}
export async function serve({dir='game',port=0,api=null}={}){
 const root=await realpath(resolve(fileURLToPath(new URL('..',import.meta.url)),dir))
 const s=createServer(async(req,res)=>{
   const fail=(code,reason='')=>{res.writeHead(code,{'content-type':'text/plain; charset=utf-8'});res.end(reason)}
   try{
     const path=decodeURIComponent(new URL(req.url,'http://localhost/').pathname)
     if(path.startsWith('/api/')&&api)return await api(req,res,path)
     if(!['GET','HEAD'].includes(req.method))return fail(405)
     if(path.includes('\\')||path.includes(':')||path.split('/').some(v=>v.startsWith('.')))return fail(404)
     const file=await realpath(resolve(root,'.'+(path.endsWith('/')?path+'index.html':path)))
     const mime=contentTypes[extname(file).toLowerCase()]
     if(!file.startsWith(root+sep)||!mime)return fail(404)
     const st=await stat(file)
     if(!st.isFile())return fail(404)
     res.writeHead(200,{'content-type':mime,'content-length':st.size,'cache-control':'no-cache','x-content-type-options':'nosniff',...(api?{'X-Alpine-Ranking':'local-v1'}:{})})
     if(req.method==='HEAD')return res.end()
     createReadStream(file).on('error',()=>res.destroy()).pipe(res)
   }catch{if(!res.headersSent)fail(404);else res.destroy()}
 })
 await new Promise((ok,no)=>s.once('error',no).listen(port,'127.0.0.1',ok))
 return {url:'http://127.0.0.1:'+s.address().port+'/',server:s,close:()=>new Promise(done=>{s.close(done);s.closeAllConnections()})}
}
