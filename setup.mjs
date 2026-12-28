// Generate a standalone MCP workspace. Never edit an existing project.
import {mkdirSync,realpathSync,writeFileSync} from 'node:fs'
import {basename,dirname,isAbsolute,join,relative,resolve,sep} from 'node:path'
import {readOnlyServer} from './server-config.mjs'

const usage='Usage: node setup.mjs <agy|gemini> <trusted Git root> <new session folder>'

function setup([client,source,output,...extra]) {
  if (!['gemini','agy'].includes(client) || !source || !output || extra.length) throw Error()
  const gemini=client==='gemini'
  const [folder,file]=gemini ? ['.gemini','settings.json'] : ['.agents','mcp_config.json']
  const root=realpathSync.native(resolve(source))
  const dest=resolve(output)
  const target=join(realpathSync.native(dirname(dest)),basename(dest))
  const rel=relative(root,target)
  if (!isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+sep)) throw Error()
  if (/[$\x00-\x1f]/.test(target)) throw Error()
  const server=readOnlyServer(root,gemini)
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
