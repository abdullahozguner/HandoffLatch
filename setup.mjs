// Generate a standalone MCP workspace. Never edit an existing project.
import {mkdirSync,realpathSync,writeFileSync} from 'node:fs'
import {basename,dirname,isAbsolute,join,relative,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'

const usage='Usage: node setup.mjs <agy|gemini> <trusted Git root> <new session folder>'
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

function setup([client,source,output,...extra]) {
  if (!['gemini','agy'].includes(client) || !source || !output || extra.length) throw Error()
  const gemini=client==='gemini'
  const [folder,file]=gemini ? ['.gemini','settings.json'] : ['.agents','mcp_config.json']
  const root=realpathSync.native(resolve(source))
  const dest=resolve(output)
  const target=join(realpathSync.native(dirname(dest)),basename(dest))
  const rel=relative(root,target)
  if (!isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+sep)) throw Error()
  const server={
    command:process.execPath,
    args:[fileURLToPath(new URL('./mcp.mjs',import.meta.url)),root],
    ...(gemini ? {trust:false,includeTools:names} : {})
  }
  // Avoid environment expansion in paths interpreted by the client.
  if ([target,server.command,...server.args].some(p=>/[$\x00-\x1f]/.test(p))) throw Error()
  validateServer(server.command,server.args)
  mkdirSync(target,{mode:0o700})
  const configDir=join(target,folder)
  mkdirSync(configDir,{mode:0o700})
  const config={mcpServers:{relaycheck:server}}
  writeFileSync(join(configDir,file),JSON.stringify(config,null,2)+'\n',{flag:'wx',mode:0o600})
  console.log('HandoffLatch server verified. Session folder created.')
  console.log('Open the new folder, review '+folder+'/'+file+' and start '+client+'. Check /mcp before use.')
  console.log('Note access is disabled. The client itself has not been tested by this command.')
}
try { setup(process.argv.slice(2)) }
catch (error) {
  console.error(error.code==='EEXIST'
    ? 'Destination already exists. Choose a new session folder.'
    : usage+'\nCheck the Git root, existing parent directory and permissions. Avoid dollar signs in paths.')
  process.exitCode=1
}
