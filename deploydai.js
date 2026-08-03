#!/usr/bin/env node
/**
 * DeployDai — โค้ดในเครื่อง → เว็บจริง ใน 3 สเต็ป (โหมดเครื่องมือ)
 *
 * Zero-dependency local tool. Node >= 18, ไม่ต้อง npm/pnpm install อะไรเลย
 *
 *   cd my-project
 *   node /path/to/deploydai.js          # หรือ: node deploydai.js --dir /path/to/my-project
 *
 * เปิด UI ที่ http://127.0.0.1:3625 — สแกนโปรเจคจริง รันคำสั่ง git ให้จริง
 * ทุกการกระทำ: เฉพาะโฟลเดอร์ที่ระบุ, เฉพาะคำสั่งใน whitelist, ต้องกดปุ่มเองทุกครั้ง
 * server ฟังเฉพาะ 127.0.0.1 — เครื่องอื่นในวง LAN มองไม่เห็น
 */
'use strict'

const http = require('http')
const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')

const PORT = Number(process.env.DEPLOYDAI_PORT || 3625)
const IS_WIN = process.platform === 'win32'

// ---------- target dir ----------
const argDir = (() => {
  const i = process.argv.indexOf('--dir')
  return i > -1 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : process.cwd()
})()
if (!fs.existsSync(argDir) || !fs.statSync(argDir).isDirectory()) {
  console.error('ไม่พบโฟลเดอร์: ' + argDir)
  process.exit(1)
}
// อย่ารันกับโฟลเดอร์ตัว tool เอง ถ้า clone มาแล้ว start ตรง ๆ ให้เตือนใน UI (dirIsSelf)
const dirIsSelf = fs.existsSync(path.join(argDir, 'deploydai.js')) &&
  fs.existsSync(path.join(argDir, 'ui.html'))

// ---------- helpers ----------
function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, {
    cwd: cwd || argDir,
    encoding: 'utf8',
    shell: IS_WIN, // ให้ Windows หา git.exe/gh.exe ผ่าน PATH ได้เหมือน cmd
    timeout: 120000,
  })
  return {
    ok: r.status === 0,
    code: r.status,
    stdout: (r.stdout || '').trim(),
    stderr: (r.stderr || '').trim(),
    error: r.error ? String(r.error.message || r.error) : null,
  }
}
const git = (...args) => run('git', args)

function has(tool) {
  const r = run(tool, ['--version'])
  return r.ok ? r.stdout.split('\n')[0] : null
}

function readJSON(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return null }
}

// ---------- scan ----------
function scan() {
  const exists = (n) => fs.existsSync(path.join(argDir, n))
  const names = fs.readdirSync(argDir)

  const pkg = exists('package.json') ? readJSON(path.join(argDir, 'package.json')) : null
  const deps = pkg ? { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) } : {}
  const framework = deps.next ? 'next' : deps.vite ? 'vite' : pkg ? 'node' : exists('index.html') ? 'static' : 'unknown'
  const pm = exists('pnpm-lock.yaml') ? 'pnpm' : exists('yarn.lock') ? 'yarn' : exists('package-lock.json') ? 'npm' : null

  const gitVersion = has('git')
  const ghVersion = has('gh')
  let repo = { isRepo: false }
  if (gitVersion) {
    const inside = git('rev-parse', '--is-inside-work-tree')
    if (inside.ok && inside.stdout === 'true') {
      const branch = git('branch', '--show-current').stdout || '(no branch)'
      const remote = git('remote', 'get-url', 'origin')
      const commits = git('rev-list', '--count', 'HEAD')
      const status = git('status', '--porcelain')
      const unpushed = remote.ok && commits.ok
        ? git('rev-list', '--count', '@{u}..HEAD')
        : { ok: false }
      const identity = git('config', 'user.name')
      repo = {
        isRepo: true,
        branch,
        remote: remote.ok ? remote.stdout : null,
        commits: commits.ok ? Number(commits.stdout) : 0,
        dirtyFiles: status.ok && status.stdout ? status.stdout.split('\n').length : 0,
        unpushed: unpushed.ok ? Number(unpushed.stdout) : null, // null = ยังไม่เคย push / ไม่รู้
        hasIdentity: identity.ok && !!identity.stdout,
      }
    }
  }

  let ghAuthed = false
  if (ghVersion) ghAuthed = run('gh', ['auth', 'status']).ok

  return {
    tool: 'deploydai',
    version: 2,
    platform: process.platform,
    node: process.version,
    dir: argDir,
    dirName: path.basename(argDir),
    dirIsSelf,
    git: gitVersion,
    gh: ghVersion,
    ghAuthed,
    repo,
    files: {
      gitignore: exists('.gitignore'),
      packageJson: !!pkg,
      lockfile: pm,
      nodeModules: exists('node_modules'),
      env: names.filter((n) => n === '.env' || (n.startsWith('.env.') && !/example|sample/.test(n))),
      builtDir: ['dist', 'build', 'out'].find((d) => exists(d)) || null,
      indexHtml: exists('index.html'),
      readme: names.some((n) => /^readme/i.test(n)),
    },
    framework,
    buildScript: pkg && pkg.scripts && pkg.scripts.build ? pkg.scripts.build : null,
    projectName: (pkg && pkg.name) || path.basename(argDir).toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
  }
}

// ---------- actions (whitelist เท่านั้น) ----------
const GITIGNORE_LINES = ['node_modules', 'dist', 'build', '.env', '.env.*', '!.env.example', '.DS_Store']

const ACTIONS = {
  write_gitignore() {
    const p = path.join(argDir, '.gitignore')
    const cur = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''
    const curLines = new Set(cur.split(/\r?\n/).map((s) => s.trim()))
    const add = GITIGNORE_LINES.filter((l) => !curLines.has(l))
    if (add.length === 0) return { ok: true, stdout: '.gitignore ครบอยู่แล้ว' }
    fs.writeFileSync(p, (cur ? cur.replace(/\n*$/, '\n') : '') + add.join('\n') + '\n')
    return { ok: true, stdout: 'เพิ่มใน .gitignore: ' + add.join(', ') }
  },
  git_init() {
    const r = git('init', '-b', 'main')
    if (r.ok) return r
    // git เก่าไม่มี -b
    const r2 = git('init')
    if (!r2.ok) return r2
    return git('branch', '-M', 'main')
  },
  set_identity(body) {
    const name = String(body.name || '').trim()
    const email = String(body.email || '').trim()
    if (!name || !email.includes('@')) return { ok: false, stderr: 'ต้องใส่ทั้งชื่อและอีเมล' }
    const a = git('config', 'user.name', name)
    const b = git('config', 'user.email', email)
    return a.ok && b.ok ? { ok: true, stdout: 'ตั้งชื่อ/อีเมลสำหรับ repo นี้แล้ว' } : (a.ok ? b : a)
  },
  git_commit(body) {
    const msg = String(body.message || 'first commit').slice(0, 200) || 'first commit'
    const a = git('add', '-A')
    if (!a.ok) return a
    return git('commit', '-m', msg)
  },
  git_remote_add(body) {
    const url = String(body.url || '').trim()
    if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+?(\.git)?$/.test(url)) {
      return { ok: false, stderr: 'ลิงก์ต้องเป็นรูปแบบ https://github.com/USER/REPO' }
    }
    const cur = git('remote', 'get-url', 'origin')
    if (cur.ok) return git('remote', 'set-url', 'origin', url)
    return git('remote', 'add', 'origin', url)
  },
  git_push() {
    return git('push', '-u', 'origin', 'main')
  },
  gh_create_push(body) {
    const name = String(body.name || '').trim()
    if (!/^[\w.-]{1,100}$/.test(name)) return { ok: false, stderr: 'ชื่อ repo ใช้ a-z 0-9 - _ . เท่านั้น' }
    const vis = body.private ? '--private' : '--public'
    return run('gh', ['repo', 'create', name, vis, '--source=.', '--push'])
  },
}

// ---------- server ----------
const UI = fs.readFileSync(path.join(__dirname, 'ui.html'))

const server = http.createServer((req, res) => {
  const send = (code, obj, type) => {
    res.writeHead(code, {
      'Content-Type': type || 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(type ? obj : JSON.stringify(obj))
  }

  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    return send(200, UI, 'text/html; charset=utf-8')
  }
  if (req.method === 'GET' && req.url === '/api/scan') {
    try { return send(200, scan()) } catch (e) { return send(500, { error: String(e) }) }
  }
  if (req.method === 'POST' && req.url === '/api/run') {
    let raw = ''
    req.on('data', (c) => { raw += c; if (raw.length > 10000) req.destroy() })
    req.on('end', () => {
      let body
      try { body = JSON.parse(raw || '{}') } catch { return send(400, { ok: false, stderr: 'bad json' }) }
      const fn = ACTIONS[body.action]
      if (!fn) return send(400, { ok: false, stderr: 'ไม่รู้จักคำสั่ง: ' + body.action })
      console.log('[run]', body.action)
      try { return send(200, fn(body)) } catch (e) { return send(500, { ok: false, stderr: String(e) }) }
    })
    return
  }
  send(404, { error: 'not found' })
})

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PORT}`
  console.log('')
  console.log('  DEPLOYDAI — โหมดเครื่องมือ')
  console.log('  โฟลเดอร์เป้าหมาย: ' + argDir)
  console.log('  เปิดเบราว์เซอร์ที่: ' + url)
  console.log('  (หยุด: Ctrl+C)')
  console.log('')
  // เปิดเบราว์เซอร์ให้เอง
  const opener = IS_WIN ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]]
      : ['xdg-open', [url]]
  try { spawnSync(opener[0], opener[1], { shell: IS_WIN }) } catch { /* เปิดเองได้ */ }
})
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`พอร์ต ${PORT} ถูกใช้อยู่ — ปิดตัวเก่าก่อน หรือรัน: DEPLOYDAI_PORT=3626 node deploydai.js`)
    process.exit(1)
  }
  throw e
})
