// Source manifest and local-only three-package exporter. No install or network step.
import {clips} from '../game/audio.js'
import { createHash } from 'node:crypto'
import { lstat, mkdir, open, readFile, readdir, realpath, unlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

const here=fileURLToPath(import.meta.url)
const project=resolve(dirname(here),'..')
const gameFiles=[
  'src/controls.js','assets/ASSET_MANIFEST.md',...Object.values(clips).map(f=>f.slice(2)),
  'exchange.js','relay-world.js','src/tour.js',
  'CREDITS.txt','Inter-OFL.txt','THREE-LICENSE.txt','alpine-crags-lite.jpg','alpine-crags.jpg',
  'alpine-forest.js','fir05.js','rock05.js','stube.js','valley06.js','mtb07.js','alpine-massif.js','alpine-rider.js','alpine-world.js','atlas.js','audio.js','bold.woff2',
  'chase.js','effects.js','festival.js','lift.js','village.js','game.js','game_config.json','geology.js','icefall.js','index.html','music.js',
  'regular.woff2','route-map.js','squad.js','src/course.js','src/rules.js','style.css',
  'takeoff.js','three.core.min.js','three.module.min.js','venue.js'
]
export const workspacePaths=Object.freeze([
  ...gameFiles.map(name=>'game/'+name),
  'README.md','package.json','package-lock.json','docs/三包对接.md',
  ...['build','serve','ranking','server','distribute'].map(name=>'tools/'+name+'.mjs'),
  'checks/ride.mjs',...['rules','pack','ranking'].map(name=>'checks/'+name+'.test.mjs')
].sort())
const names=['play.json.gz','full.json.gz','workspace.tar.gz']
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const gzip=bytes=>gzipSync(bytes,{level:9})
const jsonZip=data=>gzip(JSON.stringify(data))
const binary=name=>/\.(?:jpg|woff2|mp3)$/i.test(name)
const utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
const exactConfig=['course','gateWidth','scene','speed','sport','target']
const assert=(test,reason)=>{if(!test)throw new Error(reason)}

// The whitelist is deliberately closed. Fail on new game files so no asset goes missing silently.
async function snapshot(root) {
  for(const directory of ['game','game/src','game/assets','game/assets/audio','tools','checks','docs']) {
    assert((await lstat(join(root,directory))).isDirectory(),'需要本地源码目录 '+directory)
  }
  for(const folder of ['game','game/src','game/assets','game/assets/audio']) {
    for(const item of await readdir(join(root,folder),{withFileTypes:true})) {
      const path=folder+'/'+item.name
      if(['game/src','game/assets','game/assets/audio'].includes(path) && item.isDirectory())continue
      assert(item.isFile() && workspacePaths.includes(path),'未审查的游戏文件或链接 '+path)
    }
  }
  const items=await Promise.all(workspacePaths.map(async name=>{
    const path=join(root,name),st=await lstat(path)
    assert(st.isFile() && st.size>0 && st.size<8*1024*1024,'需要受控的普通文件 '+name)
    const bytes=await readFile(path)
    if(binary(name))return [name,bytes]
    const text=utf8.decode(bytes)
    assert(!text.includes('\0') && Buffer.from(text).equals(bytes),'非无损 UTF-8 文本 '+name)
    const privateData=/[a-z]:[\\/]Users[\\/]|\/(?:Users|home)\/[\w.-]+\/|-----BEGIN (?:\w+ )?PRIVATE KEY-----|\b(?:sk-|ghp_)[a-zA-Z0-9_-]{20,}|(?:api[_-]?key|secret|password|authorization)\s*[:=]\s*["'][^"']{6,}/i
    assert(!privateData.test(text),'源码中含个人路径或疑似密钥 '+name)
    return [name,bytes]
  }))
  return new Map(items)
}

function workspaceMap(items) {
  return Object.fromEntries(Array.from(items,([name,bytes])=>[
    name,binary(name)?{encoding:'base64',data:bytes.toString('base64')}:utf8.decode(bytes)
  ]))
}

// Reproducible tar. POSIX pax path records preserve Unicode names across Windows locales.
function makeTar(items) {
  const blocks=[]
  const octal=(value,width)=>value.toString(8).padStart(width-1,'0')+'\0'
  function member(name,bytes,type='0') {
    assert(Buffer.byteLength(name)<100,'归档文件名过长')
    const header=Buffer.alloc(512)
    header.write(name,0)
    header.write(octal(0o644,8),100)
    header.write(octal(0,8),108)
    header.write(octal(0,8),116)
    header.write(octal(bytes.length,12),124)
    header.write(octal(0,12),136)
    header.fill(32,148,156)
    header.write(type,156)
    header.write('ustar\0',257)
    header.write('00',263)
    header.write(octal(header.reduce((n,b)=>n+b,0),7)+' ',148)
    blocks.push(header,bytes,Buffer.alloc((512-bytes.length%512)%512))
  }
  let count=0
  for(const [name,bytes] of items) {
    if(/^[\x20-\x7e]+$/.test(name)) {member(name,bytes);continue}
    const path=' path='+name+'\n'
    let n=Buffer.byteLength(path)+1
    while(Buffer.byteLength(String(n)+path)!==n)n=Buffer.byteLength(String(n)+path)
    member('PaxHeaders/'+(++count),Buffer.from(String(n)+path),'x')
    member('docs/utf8-'+count+'.md',bytes)
  }
  return Buffer.concat([...blocks,Buffer.alloc(1024)])
}

function validateHTML(html,items) {
  assert(typeof html==='string' && /^<!doctype html>\s*<html\b[^>]*>\s*<head>[\s\S]+<\/head>\s*<body\b[^>]*>[\s\S]*<\/body>\s*<\/html>\s*$/i.test(html),'需要完整 HTML')
  assert(html.includes('window.ALPINE_PACKED=true;window.ALPINE_EMBED=true;') &&
    (html.match(/\bwindow\.run\s*=/g)||[]).length===1 && html.includes('window.gameConfig'),'内联入口未使用平台模式')
  const markup=html.replace(/<script>[\s\S]*?<\/script>/gi,'')
  assert(!/<(?:script|iframe|base|object|embed)\b|\b(?:href|src|srcset)\s*=\s*["'](?!#|data:)|@import\b|url\(\s*["']?(?!["']?data:|["']?#)/i.test(markup),'文档含外部资源依赖')
  for(const [name,bytes] of items) {
    if(binary(name))assert(html.includes(bytes.toString('base64')),'缺少内联素材 '+name)
    if(name.startsWith('game/')&&name.endsWith('.txt'))
      assert(html.includes(utf8.decode(bytes).replaceAll('\r\n','\n').replaceAll('-->','-- >').trim()),'缺少许可 '+name)
  }
}

async function compile(root,version) {
  const items=await snapshot(root)
  const [{renderHTML},{configure,stampKey}]=await Promise.all(
    ['tools/build.mjs','game/src/course.js'].map(name=>import(pathToFileURL(join(root,name)).href+'?sha='+hash(items.get(name)))))
  const config=JSON.parse(utf8.decode(items.get('game/game_config.json')))
  assert(config && typeof config==='object' && !Array.isArray(config) &&
    JSON.stringify(Object.keys(config).sort())===JSON.stringify(exactConfig),'配置需含完整六字段')
  const settings=configure(config), route=stampKey(settings)
  const html=await renderHTML({packed:true,root})
  validateHTML(html,items)
  // Catch parallel edits between the snapshot and esbuild's reads.
  const after=await snapshot(root)
  for(const [path,bytes] of items)assert(bytes.equals(after.get(path)),'构建期间源码已变更，请重新运行 '+path)
  const play={
    asset_map:{},
    game_code:html,
    game_config:config,
    persistent_storage_config:{
      namespace:'zaochang.alpine-line',maxBytes:262144,
      fields:['alpine.audioOff','alpine.musicOff','alpine.stamps',route+'.best',route+'.times']
    },
    game_metadata:{
      game_id:'alpine-line',version,title:'燃雪山脊 · 全山接力',aspect_ratio:'9:16',orientation:'portrait',responsive:true,supported_orientations:['portrait','landscape'],
      multiplayer_mode:'single_player',opponents:'none',tags:['山地车','双板','单板','越野摩托','翼装','竞速','花式']
    },
    task_plan:{mode:'original_local',sourceRef:'zaochang#alpine-line'}
  }
  const full={...play,workspace:{files:workspaceMap(items)},workspace_url:'./workspace.tar.gz',
    session_version_id:play.game_metadata.game_id+'@'+version}
  return {
    bytes:[jsonZip(play),jsonZip(full),gzip(makeTar(items))],
    gameCodeBytes:Buffer.byteLength(html),gameCodeSha256:hash(html),sourceCount:items.size
  }
}

async function store(dir,bytes) {
  await mkdir(dir,{recursive:true})
  assert((await lstat(dir)).isDirectory(),'目标必须是实际目录')
  const found=await readdir(dir)
  if(found.length) {
    assert(found.length===names.length && names.every(name=>found.includes(name)),'目标含其他文件或不完整版本，拒绝覆盖')
    for(const [i,name] of names.entries()) {
      const path=join(dir,name),st=await lstat(path)
      assert(st.isFile() && st.size===bytes[i].length && (await readFile(path)).equals(bytes[i]),'版本或内容不一致，拒绝覆盖 '+name)
    }
    return true
  }
  const written=[]
  try {
    for(const [i,name] of names.entries()) {
      const path=join(dir,name)
      const handle=await open(path,'wx')
      written.push(path)
      try {await handle.writeFile(bytes[i]);await handle.sync()}
      finally {await handle.close()}
    }
  }catch(e) {
    // Only remove files that this very operation created with exclusive access.
    await Promise.all(written.map(path=>unlink(path).catch(()=>{})))
    throw e
  }
  return false
}

export async function distribute({dir,version='v1',root=project}={}) {
  assert(typeof dir==='string' && dir.trim(),'需要指定独立三包目录')
  assert(typeof version==='string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(version) && !version.includes('..'),'版本号无效')
  root=await realpath(resolve(root))
  dir=resolve(dir)
  const {bytes,...stats}=await compile(root,version)
  const reused=await store(dir,bytes)
  const files=Object.fromEntries(names.map((name,i)=>[name,{bytes:bytes[i].length,sha256:hash(bytes[i])}]))
  return {dir,version,reused,files,...stats}
}

if(process.argv[1] && resolve(process.argv[1])===here) {
  const [dir,version,...extras]=process.argv.slice(2)
  if(!dir || extras.length) {
    console.error('node tools/distribute.mjs <dir> [version]')
    process.exitCode=2
  }else console.log(JSON.stringify(await distribute({dir,version}),null,2))
}




