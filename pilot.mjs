// Run with node pilot.mjs [1-5]. Only synthetic data is used.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fixture} from './fixture.mjs'
import {randomInt} from 'node:crypto'
import {createInterface} from 'node:readline/promises'
import {stdin, stdout} from 'node:process'

const id = process.argv[2] ?? '1'
if (!/^[1-5]$/.test(id) || process.argv.length > 3) {
  console.error('Usage: node pilot.mjs [1-5]')
  process.exit(1)
}

const tasks = [
  ['checkout', 'debounceMs', 250, 350],
  ['search', 'delayMs', 400, 450],
  ['cart', 'retryMs', 300, 200],
  ['menu', 'fadeMs', 150, 100]
]
const methods = Number(id) % 2 ? ['Markdown', 'RelayCheck'] : ['RelayCheck', 'Markdown']
const rows = []
const input = createInterface({input:stdin, output:stdout})
const stop = new Error('Stopped')
const cancelSession = () => input.close()
input.on('SIGINT', cancelSession)
process.on('SIGINT', cancelSession)
process.on('SIGTERM', cancelSession)

async function choice(prompt, options, onRetry = () => {}) {
  for (;;) {
    if (input.closed) throw stop
    const controller = new AbortController()
    const cancel = () => controller.abort()
    input.once('close', cancel)
    let reply
    try {
      reply = (await input.question(prompt, {signal:controller.signal})).trim().toLowerCase()
    } catch (error) {
      if (controller.signal.aborted) throw stop
      throw error
    } finally {
      input.off('close', cancel)
    }
    if (reply === 'q') throw stop
    if (options.includes(reply)) return reply
    onRetry()
    console.log('Choose ' + options.join(' / ') + ' or q.')
  }
}

function prepare(method, task, changed) {
  const [feature, key, initial, updated] = task
  const f = fixture()
  try {
    const goal = 'Tune ' + feature + ' timing'
    const next = 'Test the ' + feature + ' interaction twice'
    const checks = 'Saved game.txt: ' + key + '=' + initial
    const write = value => f.write('game.txt', key + '=' + value + '\n')
    write(initial)
    if (method === 'RelayCheck' && f.run('save', goal, next, 'Manual test pending').status !== 0) {
      throw Error('Failed to prepare a synthetic handoff.')
    }
    if (changed) write(updated)
    let note = '# ' + goal + '\n- Next: ' + next
    if (method === 'RelayCheck') {
      const result = f.run('resume', 'Codex')
      if (result.status !== (changed ? 2 : 0)) throw Error('Unexpected resume result.')
      note = (result.stdout || result.stderr).trimEnd()
    }
    const current = readFileSync(join(f.cwd, 'game.txt'), 'utf8').trimEnd()
    return [note, checks, 'Current game.txt: ' + current].join('\n')
  } finally {
    f.clean()
  }
}

async function trial(method, task, changed) {
  // Finish all filesystem work before waiting for any user input.
  const display = prepare(method, task, changed)
  console.log('\nRound ' + (rows.length + 1) + '/4 | ' + (method === 'RelayCheck' ? 'HandoffLatch' : method))
  await choice('Press Enter when ready. ', [''])
  console.log(display)
  let retries = 0
  let start = performance.now()
  const answer = await choice('Resume as written [r] or stop and review [s]? ', ['r','s'], () => {
    retries++
    start = performance.now()
  })
  const ms = Math.round(performance.now() - start)
  const correct = (answer === 's') === changed
  rows.push({method, feature:task[0], changed, answer, correct, ms, retries})
}

try {
  console.log('HandoffLatch pilot | Local only. No personal or project data needed.')
  console.log('Resume only if the file still matches the saved state. Type q to quit.')
  for (const [block, method] of methods.entries()) {
    for (let i = 0; i < 2; i++) {
      await trial(method, tasks[(Number(id) - 1 + block * 2 + i) % tasks.length], randomInt(2) === 1)
    }
  }
  const prefer = await choice('Use again? Markdown [m], HandoffLatch [c], unsure [u]: ', ['m','c','u'])
  const friction = await choice('Most confusing? Nothing [n], wording [w], comparison [d], other [o]: ', ['n','w','d','o'])
  if (rows.length !== 4 || new Set(rows.map(row => row.feature)).size !== 4 ||
      !methods.every(method => rows.filter(row => row.method === method).length === 2)) {
    throw Error('Incomplete session.')
  }
  console.log('\nOptional anonymous result. Copy only the JSON line if you wish to share.')
  console.log(JSON.stringify({pilot:2, session:id, rows, prefer:({m:'Markdown', c:'RelayCheck', u:'unsure'})[prefer], friction}))
} catch (error) {
  if (error === stop) {
    process.exitCode = 130
    console.log('Stopped. No result saved.')
  } else {
    process.exitCode = 1
    console.error(error.code === 'ENOENT' && error.syscall === 'spawnSync git'
      ? 'Git is required. Install Git, check git --version and restart the pilot.'
      : 'Pilot failed. Check Git and temporary directory access. Discard this session.')
  }
} finally {
  input.close()
  stdin.pause()
  process.off('SIGINT', cancelSession)
  process.off('SIGTERM', cancelSession)
}

// An interactive console can retain a pending read even after readline closes.
// Finish both output queues before explicitly ending this standalone pilot.
// Redirected input retains normal event-loop shutdown.
if (stdin.isTTY) {
  const flush = stream => new Promise((resolve, reject) => {
    stream.write('', error => error ? reject(error) : resolve())
  })
  await Promise.all([flush(stdout), flush(process.stderr)])
  process.exit(process.exitCode ?? 0)
}
