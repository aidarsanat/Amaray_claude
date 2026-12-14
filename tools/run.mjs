// Запуск Amaray: бэкенд и фронтенд вместе, на Windows и Linux одинаково.
// Его вызывают start.cmd и start.sh, напрямую запускать не нужно.
//
// Как выключить (любой способ, Ctrl+C больше не нужен):
//  • кнопка «Выключить» в шапке приложения;
//  • закрыть окно терминала;
//  • Ctrl+C, как раньше.
// В любом случае бэкенд сначала выгружает последние правки в папку синхронизации и закрывает базу.
//
// Аргументы передаются фронтенду (Vite): --host — открыть для телефона, --open — открыть браузер.

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..')
const FRONTEND = join(ROOT, 'frontend')
const WIN = process.platform === 'win32'
const BACKEND_URL = 'http://localhost:8080'
const viteArgs = process.argv.slice(2)

let backend = null
let frontend = null
let stopping = false

const log = (msg) => console.log(`[Amaray] ${msg}`)
// Окно терминала закрыто: писать уже некуда. Ошибка записи не должна прервать выключение.
process.stdout.on('error', () => {})
process.stderr.on('error', () => {})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ─── Java: найти JDK 21+, даже если JAVA_HOME не задан или указывает на старую Java ───

/** Номер версии JDK по папке (21, 25…) или 0, если это не JDK (нет компилятора javac). */
function jdkVersion(home) {
  const javac = join(home, 'bin', WIN ? 'javac.exe' : 'javac')
  if (!existsSync(javac)) return 0
  const r = spawnSync(javac, ['-version'], { encoding: 'utf8' })
  const m = /javac (\d+)/.exec(`${r.stdout ?? ''}${r.stderr ?? ''}`)
  return m ? Number(m[1]) : 0
}

function findJdk() {
  const current = process.env.JAVA_HOME
  if (current && jdkVersion(current) >= 21) return current
  const roots = WIN
    ? [
        'C:\\Program Files\\Eclipse Adoptium',
        'C:\\Program Files\\Java',
        'C:\\Program Files\\Microsoft',
        'C:\\Program Files\\Amazon Corretto',
        'C:\\Program Files\\Zulu',
        join(process.env.USERPROFILE ?? '', '.jdks'), // JDK, скачанные через IntelliJ IDEA
      ]
    : ['/usr/lib/jvm', join(process.env.HOME ?? '', '.jdks'), join(process.env.HOME ?? '', '.sdkman', 'candidates', 'java')]
  let best = null
  let bestVersion = 0
  for (const root of roots) {
    let names = []
    try {
      names = readdirSync(root)
    } catch {
      continue
    }
    for (const name of names) {
      const home = join(root, name)
      try {
        if (!statSync(home).isDirectory()) continue
      } catch {
        continue
      }
      const v = jdkVersion(home)
      if (v >= 21 && v > bestVersion) {
        best = home
        bestVersion = v
      }
    }
  }
  return best
}

// ─── Запуск и остановка процессов ───

/** Аргумент для командной строки Windows: в кавычки, если есть пробелы. */
const q = (a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a)

/** Команда и аргументы: на Windows .cmd запускаются через cmd.exe. */
function command(cmd, args) {
  if (!WIN) return [cmd, args]
  return [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${[cmd, ...args].map(q).join(' ')}"`]]
}

function start(cmd, args, cwd, env) {
  const [file, argv] = command(cmd, args)
  return spawn(file, argv, {
    cwd,
    env,
    stdio: ['ignore', 'inherit', 'inherit'],
    windowsVerbatimArguments: WIN,
    detached: !WIN, // на Linux своя группа процессов, чтобы остановить и дочерние (mvnw → java)
  })
}

const alive = (p) => p && p.exitCode === null && p.signalCode === null

/** Принудительно остановить процесс вместе с дочерними. */
function forceKill(p) {
  if (!alive(p)) return
  try {
    if (WIN) spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' })
    else process.kill(-p.pid, 'SIGKILL')
  } catch {
    // уже завершился
  }
}

/** Мягко остановить (как Ctrl+C): процесс успевает прибраться. */
function softKill(p) {
  if (!alive(p)) return
  try {
    if (WIN) spawnSync('taskkill', ['/PID', String(p.pid), '/T'], { stdio: 'ignore' })
    else process.kill(-p.pid, 'SIGTERM')
  } catch {
    // уже завершился
  }
}

function waitExit(p, ms) {
  if (!alive(p)) return Promise.resolve(true)
  return Promise.race([new Promise((r) => p.once('exit', () => r(true))), sleep(ms).then(() => false)])
}

async function backendResponds() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/settings/world-year`)
    return res.ok
  } catch {
    return false
  }
}

/** Остановить всё. Бэкенд выключается через своё API, чтобы успеть выгрузить правки и закрыть базу. */
async function stopAll(code = 0) {
  if (stopping) return
  stopping = true
  log('Выключаю…')
  softKill(frontend)
  if (alive(backend)) {
    try {
      await fetch(`${BACKEND_URL}/api/system/shutdown`, { method: 'POST' })
    } catch {
      // бэкенд ещё не поднялся или уже выключается
    }
    if (!(await waitExit(backend, 20_000))) {
      softKill(backend)
      if (!(await waitExit(backend, 10_000))) forceKill(backend)
    }
  }
  if (!(await waitExit(frontend, 3_000))) forceKill(frontend)
  log('Amaray выключен.')
  process.exit(code)
}

// Ctrl+C, закрытие окна терминала (SIGHUP; на Windows так приходит закрытие консоли), kill
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  try {
    process.on(sig, () => stopAll(0))
  } catch {
    // сигнал не поддерживается на этой системе
  }
}

// ─── Основной сценарий ───

if (await backendResponds()) {
  log('Бэкенд уже работает на порту 8080 (видимо, остался от прошлого запуска).')
  log('Выключите его кнопкой «Выключить» в приложении или закройте его окно и запустите снова.')
  process.exit(1)
}

const jdk = findJdk()
if (!jdk) {
  log('Не найден JDK 21 или новее (нужен именно JDK с компилятором javac, а не только Java).')
  log('Установите его, например Eclipse Temurin 21: https://adoptium.net')
  process.exit(1)
}
const env = { ...process.env, JAVA_HOME: jdk }
if (jdk !== process.env.JAVA_HOME) log(`Java: ${jdk}`)

log('Запускаю бэкенд…')
backend = start(WIN ? 'mvnw.cmd' : './mvnw', ['-q', 'spring-boot:run'], ROOT, env)
backend.on('exit', (code) => {
  if (stopping) return
  // Бэкенд выключился сам: кнопка «Выключить» или ошибка при запуске
  if (code === 0) log('Бэкенд выключен из приложения.')
  else log(`Бэкенд завершился с ошибкой (код ${code}), смотрите сообщения выше.`)
  stopAll(code === 0 ? 0 : 1)
})

process.stdout.write('[Amaray] Жду, пока бэкенд запустится')
let ready = false
for (let i = 0; i < 180 && alive(backend) && !stopping; i++) {
  if (await backendResponds()) {
    ready = true
    break
  }
  process.stdout.write('.')
  await sleep(1000)
}
console.log(ready ? ' готово.' : '')
if (!ready) {
  if (!stopping && alive(backend)) {
    log('Бэкенд не ответил за 3 минуты, смотрите сообщения выше.')
    await stopAll(1)
  }
  // если бэкенд упал, stopAll уже вызван из обработчика exit
} else {
  // Библиотеки фронтенда: ставим, если их нет или package.json новее (после git pull с новыми библиотеками)
  const lock = join(FRONTEND, 'node_modules', '.package-lock.json')
  const pkg = join(FRONTEND, 'package.json')
  if (!existsSync(lock) || statSync(pkg).mtimeMs > statSync(lock).mtimeMs) {
    log('Ставлю библиотеки фронтенда (npm install)…')
    const [file, argv] = command(WIN ? 'npm.cmd' : 'npm', ['install'])
    const r = spawnSync(file, argv, { cwd: FRONTEND, stdio: 'inherit', windowsVerbatimArguments: WIN })
    if (r.status !== 0) {
      log('npm install не удался, смотрите сообщения выше.')
      await stopAll(1)
    }
  }

  log('Запускаю фронтенд…')
  frontend = start(WIN ? 'npm.cmd' : 'npm', ['run', 'dev', '--', ...viteArgs], FRONTEND, process.env)
  frontend.on('exit', () => {
    if (!stopping) stopAll(0) // фронтенд закрылся сам: выключаем и бэкенд
  })
}
