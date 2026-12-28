import {spawnSync, execFileSync} from 'node:child_process'
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url))

export function fixture() {
  if (Object.keys(process.env).some(key => /^GIT_(DIR|COMMON_DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY)$/i.test(key))) {
    throw Error('Run from a normal shell outside Git hooks.')
  }
  const cwd = mkdtempSync(join(tmpdir(), 'relaycheck-'))
  // Keep global excludes, hooks, signing and line-ending settings out of fixtures.
  const env = {...process.env, GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:join(cwd, '.git', 'no-global-config')}
  const git = (...args) => execFileSync('git', args, {cwd, env})
  const write = (file, data) => writeFileSync(join(cwd, file), data)
  const runWithInput = (input, ...args) => spawnSync(process.execPath, [cli, ...args], {cwd, env, input, encoding:'utf8'})
  const run = (...args) => runWithInput('', ...args)
  const clean = () => rmSync(cwd, {recursive:true, force:true})
  try {
    git('init', '-q', '-b', 'main')
    write('game.txt', 'v1')
    write('.gitignore', '.env\n')
    git('add', '.')
    git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'start')
    return {cwd, env, git, run, runWithInput, write, clean}
  } catch (error) {
    clean()
    throw error
  }
}
