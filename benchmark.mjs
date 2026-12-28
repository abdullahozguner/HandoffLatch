import {spawnSync, execFileSync} from 'node:child_process'
import {mkdirSync, readFileSync, statSync} from 'node:fs'
import {cpus, release, totalmem} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {fixture} from './fixture.mjs'

const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url))
const memory = new URL('./bench/memory.mjs', import.meta.url).href
const commands = [['save','Example','Verify'], ['check'], ['explain'], ['resume','Codex']]
const samples = Number(process.argv[2] ?? 5)
if (process.argv.length > 3 || !Number.isInteger(samples) || samples < 1 || samples > 50) {
  console.error('Use npm run benchmark -- N with an integer from 1 to 50.')
  process.exit(1)
}

function build(f, count, unity) {
  const folder = unity ? 'Assets' : 'src'
  mkdirSync(join(f.cwd, folder))
  const ignoredDirs = ['Library','Temp','Logs','obj']
  const ignored = unity ? ignoredDirs.length * 100 : 0
  if (unity) {
    f.write('.gitignore', '.env\n' + ignoredDirs.map(dir => dir + '/\n').join(''))
    for (const dir of ignoredDirs) {
      mkdirSync(join(f.cwd, dir))
      for (let i = 0; i < 100; i++) f.write(dir + '/' + i + '.cache', Buffer.alloc(4096, i))
    }
  }
  const dirty = []
  let bytes = ['game.txt', '.gitignore'].reduce((sum, path) => sum + statSync(join(f.cwd, path)).size, 0)
  for (let i = 0; i < count - 2; i++) {
    const binary = unity && i < 8
    const path = folder + '/file-' + i + (binary ? '.bin' : '.cs')
    const size = binary ? 2 * 1024 * 1024 : 1024
    const data = Buffer.alloc(size, binary ? 0 : 32)
    data.write('// file ' + i)
    f.write(path, data)
    bytes += size
    if (binary || i % 10 === 0) dirty.push({path, size})
  }
  f.git('add', '.')
  f.git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-qm','Synthetic assets')
  return {dirty, bytes, ignored}
}

function measure(f, args) {
  const start = performance.now()
  const result = spawnSync(process.execPath, ['--import', memory, cli, ...args], {
    cwd:f.cwd, env:f.env, encoding:'utf8'
  })
  const ms = performance.now() - start
  const peak = Number(result.stderr?.trim()) / 1024
  if (result.status !== 0 || !(peak > 0)) throw Error('Benchmark failed during ' + args[0])
  return {ms, peak}
}

function run(f, label, expected) {
  const rows = commands.map(() => [])
  // Warm every command once. The save establishes a matching snapshot in both states.
  for (const args of commands) measure(f, args)
  const state = JSON.parse(readFileSync(join(f.cwd, '.git', 'relaycheck-v1.json'), 'utf8')).state
  if (state.files.length !== expected) throw Error('Unexpected fixture status')
  for (let n = 0; n < samples; n++) {
    commands.forEach((args, i) => rows[i].push(measure(f, args)))
  }
  rows.forEach((values, i) => {
    const times = values.map(v => v.ms).sort((a,b) => a-b)
    const middle = Math.floor(samples / 2)
    const median = samples % 2 ? times[middle] : (times[middle-1] + times[middle]) / 2
    const p95 = samples >= 20 ? times[Math.ceil(samples * 0.95)-1].toFixed(1) : 'n/a'
    const peak = Math.max(...values.map(v => v.peak))
    console.log([label, commands[i][0], median.toFixed(1), p95, peak.toFixed(1)].join(' | '))
  })
}

console.log(JSON.stringify({
  platform:process.platform, release:release(), arch:process.arch, cpu:cpus()[0]?.model,
  logicalCPUs:cpus().length, ramMiB:Math.round(totalmem()/2**20), node:process.version,
  git:execFileSync('git',['--version'],{encoding:'utf8'}).trim(), samples
}))
console.log('case | command | median ms | p95 ms | peak CLI RSS MiB')
for (const count of [100, 1000, 10000, 2000]) {
  const unity = count === 2000
  const label = unity ? 'Unity-like' : String(count)
  const f = fixture()
  try {
    const {dirty, bytes, ignored} = build(f, count, unity)
    console.log(JSON.stringify({label, tracked:count, bytes, ignored, ignoredBytes:ignored * 4096,
      dirtyFiles:dirty.length, dirtyBytes:dirty.reduce((n, file) => n + file.size, 0)}))
    run(f, label + ' clean', 0)
    for (const {path, size} of dirty) f.write(path, Buffer.alloc(size, path.endsWith('.bin') ? 0 : 65))
    run(f, label + ' dirty', dirty.length)
  } finally {
    f.clean()
  }
}
