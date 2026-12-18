import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, writeFile, readdir, rm, realpath } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { configure, stampKey } from '../game/src/course.js'
import { enter, step, runReplay } from '../game/src/rules.js'
import { startServer } from '../tools/server.mjs'

const root=fileURLToPath(new URL('../qa/ranking/',import.meta.url))
const settings=configure({course:'dash',sport:'ski',gateWidth:16,speed:22,target:4})
const key=stampKey(settings)
const fast=[[1,0,0]],slow=[[1,100,0],[30,0,0]]
const payload=(rider='SNO01',commands=fast,cfg=settings)=>({rider,commands,settings:cfg})
const board=(url,k=key)=>url+'api/ranking?key='+encodeURIComponent(k)
const json=async (response,code=200)=>{
  const r=await response
  assert.equal(r.status,code)
  assert.equal(r.headers.get('cache-control'),'no-store')
  return r.json()
}
const post=(url,data,headers={})=>fetch(url+'api/ranking',{method:'POST',
  headers:{'Content-Type':'application/json',...headers},body:typeof data==='string'?data:JSON.stringify(data)})
const get=(url,k=key)=>json(fetch(board(url,k)))
async function fixture(t,{initial}={}) {
  await mkdir(root,{recursive:true})
  const dir=await mkdtemp(join(root,'case-')),file=join(dir,'ranking.json')
  if(initial!==undefined)await writeFile(file,initial)
  let srv=await startServer({port:0,file})
  t.after(async()=>{
    await srv.close()
    const target=await realpath(dir)
    assert.equal(dirname(target),await realpath(root))
    assert.match(basename(target),/^case-[a-zA-Z0-9]+$/)
    await rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:150})
  })
  return {
    file,dir,get url(){return srv.url},get server(){return srv.server},
    async restart(){await srv.close();srv=await startServer({port:0,file})}
  }
}

test('真实 HTTP，仅回环，按游戏实际日志复演，重启保持名次',async t=>{
  const env=await fixture(t)
  assert.equal(env.server.address().address,'127.0.0.1')
  const head=await fetch(env.url,{method:'HEAD'})
  assert.equal(head.status,200)
  assert.equal(head.headers.get('X-Alpine-Ranking'),'local-v1')
  assert.deepEqual((await get(env.url)).entries,[])
  const s=enter(settings)
  while(!s.done&&s.tick<12000)step(s,s.tick<29?1:0,false)
  assert(s.win)
  assert.deepEqual(s.log,slow)
  const first=await json(post(env.url,payload('RID01',s.log)))
  assert.deepEqual(first,{ok:true,key,rank:1,improved:true,entry:{rider:'RID01',elapsed:s.elapsed,passed:s.passed}})
  const quick=await json(post(env.url,payload('RID02')))
  assert(quick.entry.elapsed<s.elapsed)
  assert.equal(quick.rank,1)
  assert.equal((await json(post(env.url,payload('RID01',slow)))).rank,2)
  const improved=await json(post(env.url,payload('RID01')))
  assert(improved.improved)
  assert.equal(improved.rank,1)
  const stale=await json(post(env.url,payload('RID01',slow)))
  assert.equal(stale.improved,false)
  assert.equal(stale.entry.elapsed,quick.entry.elapsed)
  const before=await get(env.url)
  assert.deepEqual(before.entries.map(x=>x.rider),['RID01','RID02'])
  assert.deepEqual(Object.keys(before.entries[0]).sort(),['elapsed','passed','rider'])
  const disk=await readFile(env.file,'utf8')
  assert(!/commands|settings|userAgent|address|ipAddress|samples/.test(disk))
  assert.deepEqual(await readdir(env.dir),['ranking.json'])
  await env.restart()
  assert.deepEqual(await get(env.url),before)
  assert.equal((await fetch(env.url+'.local/ranking.json')).status,404)
})

test('共享 stampKey 所定义的赛道、装备、速度、门宽和门数各自分组，换色不拆榜',async t=>{
  const env=await fixture(t)
  await json(post(env.url,payload()))
  for(const change of [{course:'summit'},{course:'glide'},{course:'skyline'},{sport:'bike'},{sport:'board'},{speed:25},{gateWidth:15},{target:5}]) {
    const cfg=configure(change,settings), group=stampKey(cfg)
    assert.notEqual(group,key)
    assert.deepEqual((await get(env.url,group)).entries,[])
    const x=await json(post(env.url,payload('FAN02',fast,cfg)))
    assert.equal(x.key,group)
    assert.equal(x.entry.elapsed,runReplay(cfg,fast).elapsed)
  }
  const night=configure({scene:'blue'},settings)
  assert.equal((await json(post(env.url,payload('RID02',fast,night)))).key,key)
  assert.equal((await get(env.url)).entries.length,2)
  const flight=configure({course:'glide',sport:'bike',target:7},settings)
  assert.equal((await get(env.url,stampKey(flight))).entries.length,1)
})

test('拒绝自报成绩、错序或越界输入、失败、自由滑行和终点后的额外操作',async t=>{
  const env=await fixture(t)
  for(const bad of [{...payload(),elapsed:0},{...payload(),passed:99},{...payload(),key},payload('abcde'),payload('ABCDE!'),payload('测试号00'),payload(12345),null]) {
    assert.equal((await json(post(env.url,bad),400)).ok,false)
  }
  for(const commands of [[],[[0,0,0]],[[2,0,0]],[[1,101,0]],[[1,0,128]],[[1,0,24]],[[1,0,0],[1,1,1]],[[1,0,0],[12001,0,0]],[[1,0,0],[1000,0,0]],[[1,0.5,1]]]) {
    assert.equal((await json(post(env.url,payload('RID01',commands)),422)).code,'replay_rejected')
  }
  for(const cfg of [{...settings,course:'free'},{...settings,gateWidth:2},{...settings,unknown:1},{...settings,course:'glide'}]) {
    const commands=cfg.course==='glide'?slow:fast
    assert.equal((await json(post(env.url,payload('RID01',commands,cfg)),422)).ok,false)
  }
  assert.deepEqual((await get(env.url)).entries,[])
  assert.deepEqual(await readdir(env.dir),[])
})

test('限制异常来源、方法、查询、类型及带或不带长度的过大请求',async t=>{
  const {url}=await fixture(t)
  assert.equal((await json(fetch(url+'api/other'),404)).code,'not_found')
  assert.equal((await json(fetch(url+'api/ranking',{method:'DELETE'}),405)).code,'method')
  for(const query of ['','?key=nonsense','?key='+key+'&key='+key,'?key='+stampKey(configure({course:'free'})),'?key='+key+'&debug=1'])
    assert.equal((await json(fetch(url+'api/ranking'+query),400)).code,'bad_key')
  await json(post(url,payload(),{Origin:'https://invalid.example'}),403)
  await json(post(url,payload(),{'Content-Type':'text/plain'}),415)
  await json(post(url,payload(),{'Content-Encoding':'gzip'}),415)
  await json(post(url,'{'),400)
  await json(post(url,'x'.repeat(262145)),413)
  const chunked=async function*(){for(let i=0;i<5;i++)yield Buffer.alloc(65536,32)}
  await json(fetch(url+'api/ranking',{method:'POST',duplex:'half',headers:{'Content-Type':'application/json'},body:chunked()}),413)
  assert.deepEqual((await get(url)).entries,[])
})

test('并发更新串行落盘，保留多名雪友及同一人的最快成绩',async t=>{
  const env=await fixture(t)
  const requests=[payload('AAA01',slow),payload('AAA02'),payload('AAA03',slow),payload('AAA01'),payload('AAA02',slow),payload('AAA04')]
  const replies=await Promise.all(requests.map(data=>json(post(env.url,data))))
  assert(replies.every(x=>x.ok))
  const expected=['AAA01','AAA02','AAA04','AAA03']
  const rows=(await get(env.url)).entries
  assert.deepEqual(rows.map(x=>x.rider),expected)
  assert.equal(rows[0].elapsed,runReplay(settings,fast).elapsed)
  assert.deepEqual(await readdir(env.dir),['ranking.json'])
  await env.restart()
  assert.deepEqual((await get(env.url)).entries,rows)
})

test('限制突发请求，读榜与写榜额度分开',async t=>{
  const {url}=await fixture(t)
  for(let i=0;i<24;i++)await json(post(url,payload()))
  const response=await post(url,payload())
  assert.equal(response.headers.get('Retry-After'),'2')
  assert.equal((await json(response,429)).code,'rate_limit')
  assert.equal((await get(url)).entries.length,1)
})

test('每组最多 32 人，超出不虚报名次，64 组以后淘汰最早更新的一组',async t=>{
  const env=await fixture(t)
  const sample=runReplay(settings,fast)
  const entries=Array.from({length:32},(_,i)=>({rider:'S'+String(i).padStart(4,'0'),elapsed:sample.elapsed,passed:sample.passed}))
  const boards=[{key,entries}]
  for(let n=0;n<63;n++) {
    const cfg=configure({speed:12+n%24,target:5+Math.floor(n/24)},settings)
    const replay=runReplay(cfg,fast)
    boards.push({key:stampKey(cfg),entries:[{rider:'RID01',elapsed:replay.elapsed,passed:replay.passed}]})
  }
  await writeFile(env.file,JSON.stringify({schema:1,boards}))
  await env.restart()
  const rejected=await json(post(env.url,payload('ZZZZZ',slow)))
  assert.deepEqual(rejected,{ok:false,key,code:'outside_top',limit:32})
  assert.equal((await get(env.url)).entries.length,32)
  const added=configure({target:8},settings)
  await json(post(env.url,payload('RID02',fast,added)))
  assert.deepEqual((await get(env.url)).entries,[])
  assert.equal((await get(env.url,stampKey(added))).entries.length,1)
  assert.equal(JSON.parse(await readFile(env.file,'utf8')).boards.length,64)
})

test('损坏的表不被覆盖，写入失败也不会把未落盘成绩放进内存',async t=>{
  const env=await fixture(t,{initial:'{broken'})
  assert.equal((await json(fetch(board(env.url)),503)).code,'storage_unavailable')
  await json(post(env.url,payload()),503)
  assert.equal(await readFile(env.file,'utf8'),'{broken')
  await rm(env.file)
  await env.restart()
  await mkdir(env.file)
  await json(post(env.url,payload()),503)
  assert.deepEqual((await get(env.url)).entries,[])
  assert.deepEqual(await readdir(env.dir),['ranking.json'])
  await rm(env.file,{recursive:true})
  await json(post(env.url,payload()))
  assert.equal((await get(env.url)).entries.length,1)
})
const firstBrowser=process.env.RANKING_BROWSERS==='chromium'?'Chromium':'Edge'
test(firstBrowser+' 完赛后重启本机服务，Chrome 实际完赛并在成绩榜看到两位雪友',
  {skip:!['1','chromium'].includes(process.env.RANKING_BROWSERS),timeout:120_000},async t=>{
  const env=await fixture(t)
  const {chromium}=await import('playwright')
  const result={kind:'本机浏览器自动化，独立临时配置，无真人或外网',rows:[],restarted:false}
  const oldTemp=process.env.TEMP,oldTmp=process.env.TMP
  process.env.TEMP=process.env.TMP=env.dir
  t.after(()=>{
    if(oldTemp===undefined)delete process.env.TEMP;else process.env.TEMP=oldTemp
    if(oldTmp===undefined)delete process.env.TMP;else process.env.TMP=oldTmp
  })
  for (const [name,channel] of [[firstBrowser,firstBrowser==='Edge'?'msedge':undefined],['Chrome','chrome']]) {
    const browser=await chromium.launch({channel,executablePath:channel?undefined:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:[...(process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]),'--enable-unsafe-swiftshader','--disable-background-networking','--disable-component-update','--no-first-run','--mute-audio']})
    try {
      const ctx=await browser.newContext({viewport:{width:1060,height:720},serviceWorkers:'block'})
      const blocked=[],errors=[]
      await ctx.route('**/*',route=>{
        if(route.request().url().startsWith(env.url))return route.continue()
        blocked.push('external_request')
        return route.abort()
      })
      const page=await ctx.newPage()
      page.setDefaultTimeout(18_000)
      page.on('pageerror',e=>errors.push(e.message))
      const cfg=configure({course:'dash',gateWidth:16,target:4,speed:36})
      const route=stampKey(cfg), raceUrl=env.url+'?'+new URLSearchParams(cfg)
      const handshake=page.waitForResponse(r=>r.request().method()==='HEAD'&&r.url()===env.url)
      await page.goto(raceUrl)
      const head=await handshake
      assert.equal(head.headers()['x-alpine-ranking'],'local-v1')
      await page.waitForFunction(()=>document.body.dataset.state!=='loading')
      assert.equal(await page.getAttribute('body','data-state'),'lobby',errors.join(' '))
      if(name==='Chrome') {
        await page.locator('#rank').click()
        await page.getByText('雪友 '+result.rows[0].rider,{exact:false}).first().waitFor()
        await page.locator('#actions').getByRole('button',{name:'返回'}).click()
        await page.waitForSelector('[data-state=lobby]')
      }
      const received=page.waitForResponse(r=>r.url()===env.url+'api/ranking'&&r.request().method()==='POST',{timeout:32_000})
      await page.locator('#start').click()
      await page.waitForSelector('[data-state=play]')
      const input=name===firstBrowser?'Space':'ArrowRight'
      await page.keyboard.down(input)
      await page.waitForTimeout(name===firstBrowser?370:300)
      await page.keyboard.up(input)
      const response=await received
      assert.equal(response.status(),200)
      const request=response.request().postDataJSON()
      assert.deepEqual(Object.keys(request).sort(),['commands','rider','settings'])
      assert(request.commands.length>=2)
      const simulated=runReplay(request.settings,request.commands)
      const reply=await response.json()
      assert.equal(reply.key,route)
      assert.equal(reply.entry.elapsed,simulated.elapsed)
      assert.equal(reply.entry.passed,simulated.passed)
      assert.equal(reply.entry.rider,request.rider)
      await page.waitForSelector('[data-state=won]')
      assert.equal(await page.locator('#watch, #cinema, .movie').count(),0)
      assert.equal((await page.locator('#actions .primary').innerText()).trim(),'再来一局')
      await page.locator('#netRank').filter({hasText:'本站第'}).waitFor()
      await page.waitForTimeout(600)
      await page.locator('#actions').getByRole('button',{name:'成绩榜'}).click()
      await page.locator('#details').filter({hasText:'雪友 '+request.rider}).waitFor()
      const visible=await page.locator('#details').innerText()
      for(const old of result.rows)assert(visible.includes(old.rider))
      const rows=(await get(env.url,route)).entries
      assert.equal(rows.length,result.rows.length+1)
      assert.equal(new Set(rows.map(x=>x.rider)).size,rows.length)
      assert.deepEqual(errors,[])
      assert.deepEqual(blocked,[])
      await page.screenshot({path:join(root,name.toLowerCase()+'.png')})
      await page.locator('#actions').getByRole('button',{name:'返回'}).click()
      await page.locator('[data-state=won] #actions .primary').click()
      await page.waitForSelector('[data-state=play]')
      assert.equal(await page.locator('#stylePts').textContent(),'0')
      assert.match(await page.locator('#record').textContent(),/个人最佳/)
      result.rows.push({browser:name,version:browser.version(),rider:request.rider,commands:request.commands.length,
        key:route,elapsed:reply.entry.elapsed,passed:reply.entry.passed,rankAtSubmission:reply.rank,visible,blocked,errors})
    }finally{await browser.close()}
    if(name===firstBrowser){await env.restart();result.restarted=true}
  }
  await writeFile(join(root,'browser-results.json'),JSON.stringify(result,null,2)+'\n')
})

test('the server replays turns, sprint, jump, spin and flip under the isolated solo rules',async t=>{
 const {teamRun}=await import('./ride.mjs')
 const env=await fixture(t)
 const tour=teamRun({sport:'ski'})
 assert(tour.stomps>0&&tour.log.some(r=>r[2]===8)&&tour.log.some(r=>r[2]===16))
 const result=await json(post(env.url,payload('AW009',tour.log,tour.cfg)))
 assert.equal(result.key,tour.route)
 assert.equal(result.entry.elapsed,tour.elapsed)
 assert.equal(result.entry.passed,tour.passed)
 assert.equal((await fetch(board(env.url,tour.route.replace(/^a6-/,'a5-')))).status,400)
})
