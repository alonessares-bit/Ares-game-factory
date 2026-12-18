import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRanking } from './ranking.mjs'
import { serve } from './serve.mjs'

export async function startServer({
  port=47828,
  file=fileURLToPath(new URL('../.local/ranking-a6.json',import.meta.url))
}={}) {
  if(!Number.isInteger(port)||port<0||port>65535)throw new RangeError('端口应为 0 至 65535 之间的整数')
  const result=await serve({dir:'game',port,api:createRanking({file})})
  result.server.headersTimeout=10_000
  result.server.requestTimeout=15_000
  result.server.keepAliveTimeout=5_000
  result.server.maxConnections=32
  return result
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.argv[2]??47828)
  const {url}=await startServer({port})
  console.log('燃雪山脊 · 本机计时榜  '+url+'  按 Ctrl+C 停止')
}
