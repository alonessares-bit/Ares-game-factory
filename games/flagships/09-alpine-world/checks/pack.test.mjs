import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { distribute, workspacePaths } from '../tools/distribute.mjs'
import { configure, stampKey } from '../game/src/course.js'
import { startServer } from '../tools/server.mjs'
import { renderHTML } from '../tools/build.mjs'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const base=join(root,'qa','packages')
const names=['full.json.gz','play.json.gz','workspace.tar.gz']
const playKeys=['asset_map','game_code','game_config','persistent_storage_config','game_metadata','task_plan']
const paths=async root=>(await readdir(root,{recursive:true,withFileTypes:true}))
  .filter(f=>f.isFile()).map(f=>relative(root,join(f.parentPath,f.name)).replaceAll('\\','/')).sort()
const hash=b=>createHash('sha256').update(b).digest('hex')
const readJSON=async path=>JSON.parse(gunzipSync(await readFile(path)))
const digest=async dir=>Object.fromEntries(await Promise.all(names.map(async name=>{
  const file=join(dir,name),bytes=await readFile(file)
  return [name,{bytes:bytes.length,sha256:hash(bytes),mtime:(await stat(file,{bigint:true})).mtimeNs}]
})))

test('源码站已移除三门挑战导出页与回放脚本',async t=>{
  const app=await startServer({port:0})
  t.after(()=>app.close())
  for(const path of ['trail-offline.html','pass.js','replay.js','src/reel.js']){
    for(const method of ['GET','HEAD'])assert.equal((await fetch(app.url+path,{method})).status,404)
  }
  assert.equal((await fetch(app.url+'trail-offline.html',{method:'POST'})).status,405)
})

test('源码、单文件和内联玩家包直接提供出发和再来一局，均无高光拦截',async()=>{
  const source=await Promise.all(['index.html','game.js'].map(name=>readFile(join(root,'game',name),'utf8')))
  for(const html of [source.join('\n'),await renderHTML(),await renderHTML({packed:true})]){
    assert.match(html,/id="start"/)
    assert.match(html,/再来一局/)
    assert.doesNotMatch(html,/高光|接手三门|三门挑战|ALPINE_PRACTICE|id="(?:cinema|watch|trail-[^"]+)"|MediaRecorder/)
  }
})

function inspectTar(gz) {
  const tar=gunzipSync(gz),files=new Map()
  let offset=0,paxPath=null
  while(offset+512<=tar.length) {
    const h=Buffer.from(tar.subarray(offset,offset+512))
    if(h.every(x=>x===0))break
    const stringAt=(i,n)=>h.subarray(i,i+n).toString('utf8').split('\0')[0].trim()
    const name=stringAt(0,100),size=parseInt(stringAt(124,12),8),sum=parseInt(stringAt(148,8),8)
    assert.equal(stringAt(257,6),'ustar')
    const type=stringAt(156,1)
    assert(['0','x'].includes(type))
    assert.equal(stringAt(265,32),'')
    assert.equal(stringAt(297,32),'')
    assert.equal(parseInt(stringAt(136,12),8),0)
    assert(!name.includes('..') && !name.startsWith('/'))
    h.fill(32,148,156)
    assert.equal(h.reduce((a,b)=>a+b,0),sum)
    offset+=512
    const content=tar.subarray(offset,offset+size)
    if(type==='x') {
      assert.equal(paxPath,null)
      const match=/^(\d+) path=([^\n]+)\n$/.exec(content.toString('utf8'))
      assert.equal(Number(match[1]),size)
      paxPath=match[2]
    }else{
      const path=paxPath||name
      assert(!files.has(path) && workspacePaths.includes(path))
      files.set(path,content)
      paxPath=null
    }
    offset+=Math.ceil(size/512)*512
  }
  assert.equal(paxPath,null)
  assert.equal(tar.length-offset,1024)
  assert(tar.subarray(offset).every(x=>x===0))
  return files
}

test('三包在工程根目录可复验，所有写入都在 qa/packages 的临时目录', {timeout:120_000}, async t=>{
  await mkdir(base,{recursive:true})
  const temp=await mkdtemp(join(base,'pack-')),dest=join(temp,'v1'),restored=join(temp,'source')
  t.after(async()=>{
    const actual=await realpath(temp)
    assert.equal(dirname(actual),await realpath(base))
    assert.match(basename(actual),/^pack-[a-zA-Z0-9]+$/)
    await rm(actual,{recursive:true,force:true,maxRetries:4,retryDelay:120})
  })
  const receipt=await distribute({dir:dest})
  assert.equal(receipt.reused,false)
  assert.equal(receipt.version,'v1')
  assert.deepEqual((await readdir(dest)).sort(),names)
  const play=await readJSON(join(dest,'play.json.gz')),full=await readJSON(join(dest,'full.json.gz'))
  const before=await digest(dest)
  await t.test('严格六字段，完整内联 HTML，独立配置、默认存储键和版本匹配',async()=>{
    assert.deepEqual(Object.keys(play),playKeys)
    assert.deepEqual(Object.keys(full),[...playKeys,'workspace','workspace_url','session_version_id'])
    assert.deepEqual(Object.keys(full.workspace),['files'])
    for(const k of playKeys)assert.deepEqual(full[k],play[k])
    assert.deepEqual(play.asset_map,{})
    assert.equal(play.game_metadata.opponents,'none')
    assert.equal(play.game_metadata.game_id,'alpine-line')
    assert.equal(play.game_metadata.version,'v1')
    assert.equal(full.session_version_id,'alpine-line@v1')
    assert.equal(full.workspace_url,'./workspace.tar.gz')
    assert.deepEqual(play.game_config,JSON.parse(await readFile(join(root,'game/game_config.json'),'utf8')))
    assert.deepEqual(configure(play.game_config),play.game_config)
    const route=stampKey(play.game_config)
    assert.deepEqual(play.persistent_storage_config.fields,['alpine.audioOff','alpine.musicOff','alpine.stamps',route+'.best',route+'.times'])
    assert.equal(typeof play.game_code,'string')
    assert.match(play.game_code,/^<!doctype html>\s*<html\b[\s\S]*<head>[\s\S]*<\/head>\s*<body\b[\s\S]*<\/body><\/html>\s*$/i)
    assert.match(play.game_code,/window\.ALPINE_PACKED=true;window\.ALPINE_EMBED=true;/)
    assert.match(play.game_code,/window\.gameConfig/)
    assert.match(play.game_code,/window\.run\s*=/)
    assert(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/i.test(play.game_code))
    assert.equal(receipt.gameCodeBytes,Buffer.byteLength(play.game_code))
    assert.equal(receipt.gameCodeSha256,hash(play.game_code))
    for(const name of names)assert.deepEqual(receipt.files[name],{bytes:before[name].bytes,sha256:before[name].sha256})
  })
  await t.test('白名单、二进制和文本逐字节一致，真实 tar 工具可解出原始源码',async()=>{
    const expected=[...(await paths(join(root,'game'))).map(n=>'game/'+n),
      'README.md','package.json','package-lock.json','docs/三包对接.md',
      ...['build','serve','server','ranking','distribute'].map(n=>'tools/'+n+'.mjs'),
      'checks/ride.mjs',...['pack','rules','ranking'].map(n=>'checks/'+n+'.test.mjs')].sort()
    assert.deepEqual([...workspacePaths],expected)
    assert.deepEqual(Object.keys(full.workspace.files),expected)
    const archive=join(dest,'workspace.tar.gz')
    const entries=inspectTar(await readFile(archive))
    assert.deepEqual([...entries.keys()],expected)
    await mkdir(restored)
    execFileSync('tar',['-xzf',archive,'-C',restored],{windowsHide:true})
    assert.deepEqual(await paths(restored),expected)
    let binaries=0
    for(const name of expected) {
      const bytes=await readFile(join(root,name)),value=full.workspace.files[name]
      if(/\.(?:jpg|woff2|mp3)$/i.test(name)) {
        assert.deepEqual(Object.keys(value),['encoding','data'])
        assert.equal(value.encoding,'base64')
        assert.equal(value.data,bytes.toString('base64'))
        assert(play.game_code.includes(value.data))
        binaries++
      }else{
        assert.equal(typeof value,'string')
        assert(Buffer.from(value).equals(bytes),name)
      }
      assert(entries.get(name).equals(bytes),name+' tar')
      assert((await readFile(join(restored,name))).equals(bytes),name+' 解压')
    }
    for(const name of expected.filter(n=>n.endsWith('.md'))) {
      const contents=await readFile(join(restored,name),'utf8')
      for(const [,href] of contents.matchAll(/\]\(([^)]+)\)/g)) {
        if(/^(?:https?:|mailto:|#)/i.test(href))continue
        const link=decodeURIComponent(href.split('#')[0])
        const relativePath=relative(restored,resolve(dirname(join(restored,name)),link)).replaceAll('\\','/')
        assert(expected.includes(relativePath),'丢失相对链接 '+name+' -> '+href)
      }
    }
    assert.equal(binaries,31)
    assert.equal(receipt.sourceCount,expected.length)
  })
  await t.test('用解出的工具和既有依赖重建，三包字节相同，额外缓存及本机数据不会进入归档',async()=>{
    const copy=join(temp,'rebuilt')
    // Check the archived rule and HTTP tests without triggering optional browser sessions recursively.
    const childEnv={...process.env,RANKING_BROWSERS:'0'}
    delete childEnv.NODE_TEST_CONTEXT
    const tested=execFileSync(process.execPath,['--test','--test-reporter=tap','checks/rules.test.mjs','checks/ranking.test.mjs'],{
      cwd:restored,windowsHide:true,encoding:'utf8',env:childEnv
    })
    const passed=Number(tested.match(/# pass (\d+)/)?.[1])
    assert(passed>=9 && tested.includes('# fail 0'),'解压源码的测试未实际运行')
    t.diagnostic('解压后通过 '+passed+' 个规则及 HTTP 测试')
    for(const folder of ['.local','output','dist','qa']) {
      await mkdir(join(restored,folder),{recursive:true})
      await writeFile(join(restored,folder,'ignored.txt'),'do not distribute')
    }
    const text=execFileSync(process.execPath,['tools/distribute.mjs',copy,'v1'],{cwd:restored,encoding:'utf8',windowsHide:true})
    const retry=JSON.parse(text)
    assert.deepEqual(retry.files,receipt.files)
    for(const name of names)assert((await readFile(join(copy,name))).equals(await readFile(join(dest,name))),name+' 重建')
  })
  await t.test('相同内容原样复用，版本或内容变化不改写旧包',async()=>{
    const same=await distribute({dir:dest,version:'v1'})
    assert.equal(same.reused,true)
    assert.deepEqual(await digest(dest),before)
    await assert.rejects(distribute({dir:dest,version:'v2'}),/拒绝覆盖/)
    const config={...play.game_config,speed:play.game_config.speed===25?24:25}
    await writeFile(join(restored,'game/game_config.json'),JSON.stringify(config,null,2)+'\n')
    await assert.rejects(distribute({dir:dest,root:restored,version:'v1'}),/拒绝覆盖/)
    assert.deepEqual(await digest(dest),before)
    const next=join(temp,'v2'),remix=await distribute({dir:next,root:restored,version:'v2'})
    assert.equal(remix.gameCodeSha256,receipt.gameCodeSha256)
    const newer=await readJSON(join(next,'play.json.gz'))
    assert.deepEqual(newer.game_config,config)
    assert.equal(newer.game_metadata.version,'v2')
    assert.equal(newer.game_code,play.game_code)
    assert.notDeepEqual(newer.persistent_storage_config.fields,play.persistent_storage_config.fields)
  })
  await t.test('缺件、异常配置、未审查文件和不完整目标均阻止发布',async()=>{
    const target=join(temp,'partial'),bad=join(temp,'bad')
    await mkdir(target)
    await writeFile(join(target,'play.json.gz'),'partial')
    await assert.rejects(distribute({dir:target}),/拒绝覆盖/)
    assert.deepEqual(await readdir(target),['play.json.gz'])
    assert.equal(await readFile(join(target,'play.json.gz'),'utf8'),'partial')
    await assert.rejects(distribute({dir:bad,version:'../escape'}),/版本号无效/)
    await writeFile(join(restored,'game/game_config.json'),'{"speed":1000}')
    await assert.rejects(distribute({dir:bad,root:restored}),/六字段/)
    await writeFile(join(restored,'game/accidental.env'),'temporary')
    await assert.rejects(distribute({dir:bad,root:restored}),/未审查/)
    await rm(join(restored,'game/accidental.env'))
    await rm(join(restored,'game/Inter-OFL.txt'))
    await assert.rejects(distribute({dir:bad,root:restored}),{code:'ENOENT'})
    await assert.rejects(stat(bad),{code:'ENOENT'})
    assert.deepEqual(await digest(dest),before)
  })
})

import {clips} from '../game/audio.js'
test('27 real MP3s, no synthetic sources, self-contained URLs and published attribution',async()=>{
 const files=await readdir(join(root,'game/assets/audio'))
 assert.equal(files.length,27)
 assert.deepEqual(Object.keys(clips).sort(),files.map(f=>f.slice(0,-4)).sort())
 const html=await renderHTML()
 assert.equal((html.match(/data:audio\/mpeg;base64,/g)||[]).length,27)
 let size=0
 for(const [id,path] of Object.entries(clips)){
   assert.equal(path,'./assets/audio/'+id+'.mp3')
   const bytes=await readFile(join(root,'game',path))
   size+=bytes.length
   assert(html.includes('data:audio/mpeg;base64,'+bytes.toString('base64')))
 }
 assert.equal(size,1505451)
 for(const file of ['audio.js','music.js']){
   const code=await readFile(join(root,'game',file),'utf8')
   assert.doesNotMatch(code,/createOscillator|OscillatorNode|createPeriodicWave|createBuffer\(|getChannelData|Math\.(?:random|sin|cos)/)
 }
 assert(!html.includes('createOscillator'))
 for(const term of ['Neolith','Kevin MacLeod','USUAN1100140','https://creativecommons.org/licenses/by/4.0/','Fupicat','48-bar loop'])assert(html.includes(term))
})

test('source player serves the 27 MP3 files as audio/mpeg without transcoding',async t=>{
 const app=await startServer({port:0})
 t.after(()=>app.close())
 for(const path of Object.values(clips)){
   const response=await fetch(new URL(path,app.url))
   assert.equal(response.status,200)
   assert.equal(response.headers.get('content-type'),'audio/mpeg')
   assert((await readFile(join(root,'game',path))).equals(Buffer.from(await response.arrayBuffer())))
 }
})
