import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {realpathSync} from 'node:fs'

const names=['relaycheck_context','relaycheck_status']

function validateServer(command,args) {
  const requests=[
    {id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'relaycheck-setup',version:'1'},capabilities:{}}},
    {method:'notifications/initialized'},
    {id:2,method:'tools/list'}
  ]
  const input=requests.map(m=>JSON.stringify({jsonrpc:'2.0',...m})).join('\n')+'\n'
  const probe=spawnSync(command,args,{input,encoding:'utf8',timeout:10000,maxBuffer:65536})
  if (probe.status!==0) throw Error()
  const [init,list]=probe.stdout.trim().split('\n').map(line=>JSON.parse(line))
  if (init.id!==1 || list.id!==2 || list.result.tools.length!==names.length ||
      !names.every(n=>list.result.tools.some(tool=>tool.name===n))) throw Error()
}

// Probe the exact launch arguments before exposing them to an MCP client.
export function readOnlyServer(source, gemini = false) {
  const root = realpathSync.native(source)
  const server={
    command:process.execPath,
    args:[fileURLToPath(new URL('./mcp.mjs',import.meta.url)),root],
    ...(gemini ? {trust:false,includeTools:names} : {})
  }
  // Avoid environment expansion in paths interpreted by the client.
  if ([server.command,...server.args].some(p=>/[$\x00-\x1f]/.test(p))) throw Error()
  validateServer(server.command,server.args)
  return server
}
