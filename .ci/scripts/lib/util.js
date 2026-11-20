'use strict';
// Utilidades comunes de las herramientas del pipeline de contract testing (las mantiene Plataforma).
// Corren igual en GitHub Actions y en un computador: las rutas salen de variables de entorno o argumentos.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ES_WINDOWS = process.platform === 'win32';
const PIPELINE = path.resolve(__dirname, '..', '..');

// ---------- Argumentos y configuración ----------
function leerArgs(argv = process.argv.slice(2)) {
  const r = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const clave = a.slice(2);
      const sig = argv[i + 1];
      if (sig !== undefined && !sig.startsWith('--')) { r[clave] = sig; i++; } else { r[clave] = true; }
    } else {
      r._.push(a);
    }
  }
  return r;
}

/**
 * Configuración del pipeline. Cada valor se puede fijar con un argumento (--contratos) o una variable (CT_CONTRATOS).
 *   contratos:    copia del repositorio contratos-api, rama main (apis/<api>/<versión>.yaml)
 *   registro:     copia de la rama "registro" de contratos-api (registro.json)
 *   herramientas: carpeta con karate.jar y oasdiff
 *   salida:       carpeta para reportes y logs
 */
function config(args = leerArgs()) {
  const valor = (arg, env, porDefecto) => path.resolve(args[arg] || process.env[env] || porDefecto);
  return {
    contratos: valor('contratos', 'CT_CONTRATOS', '.contratos'),
    registro: valor('registro', 'CT_REGISTRO', '.registro'),
    herramientas: valor('herramientas', 'CT_HERRAMIENTAS', '.herramientas'),
    salida: valor('salida', 'CT_SALIDA', path.join('build', 'contract-testing')),
    microcksUrl: args.microcks || process.env.MICROCKS_URL || 'http://localhost:8585',
    // URL con que Microcks (en Docker) llega a la API que corre en el runner
    apiDesdeMicrocks: process.env.CT_API_DESDE_MICROCKS || 'http://host.docker.internal:8080',
    coberturaMinima: Number(process.env.CT_COBERTURA_MINIMA || 100),
    // "bloquear": el control detiene el despliegue; "avisar": despliega igual y deja la advertencia
    modoControl: process.env.CT_MODO_CONTROL || 'bloquear',
  };
}

/** Identificador del build: el commit corto en GitHub Actions; uno aleatorio en local. */
function buildId(args = leerArgs()) {
  if (args.build) return String(args.build);
  if (process.env.CT_BUILD) return process.env.CT_BUILD;
  if (process.env.CT_COMMIT) return process.env.CT_COMMIT.slice(0, 7);
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  return (Date.now().toString(16) + Math.floor(Math.random() * 16).toString(16)).slice(-7);
}

/** Datos de la ejecución de GitHub Actions para dejarlos en el registro. */
function ejecucion() {
  const { GITHUB_SERVER_URL: s, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: run, GITHUB_ACTOR: actor, GITHUB_REF_NAME: rama, GITHUB_EVENT_NAME: evento } = process.env;
  return {
    repo: repo || 'local',
    commit: process.env.CT_COMMIT || process.env.GITHUB_SHA || null,
    enlace: s && repo && run ? `${s}/${repo}/actions/runs/${run}` : null,
    actor: actor || process.env.USERNAME || process.env.USER || 'local',
    rama: rama || null,
    evento: evento || 'local',
  };
}

// ---------- Salida por consola ----------
const usarColor = (process.stdout.isTTY || !!process.env.GITHUB_ACTIONS) && !process.env.NO_COLOR;
const c = (codigo) => (t) => (usarColor ? `\x1b[${codigo}m${t}\x1b[0m` : String(t));
const color = {
  negrita: c('1'), rojo: c('31'), verde: c('32'), amarillo: c('33'), magenta: c('35'), cian: c('36'), gris: c('90'),
};

function titulo(texto) {
  const linea = '─'.repeat(Math.min(78, Math.max(20, texto.length + 4)));
  console.log('\n' + color.cian(linea));
  console.log(color.negrita(color.cian('  ' + texto)));
  console.log(color.cian(linea));
}
function paso(rol, herramienta, texto) {
  console.log(`\n${color.magenta('▸ ' + rol)} ${color.gris('· ' + herramienta)}\n  ${texto}`);
}
const ok = (t) => console.log(`  ${color.verde('✔')} ${t}`);
const falla = (t) => console.log(`  ${color.rojo('✘')} ${t}`);
const aviso = (t) => console.log(`  ${color.amarillo('!')} ${t}`);
const info = (t) => console.log(`  ${color.gris('·')} ${t}`);

const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
function tabla(filas, cabecera) {
  const todas = cabecera ? [cabecera, ...filas] : filas;
  const anchos = [];
  for (const f of todas) f.forEach((v, i) => { anchos[i] = Math.max(anchos[i] || 0, stripAnsi(String(v)).length); });
  const fmt = (f) => '  ' + f.map((v, i) => String(v) + ' '.repeat(anchos[i] - stripAnsi(String(v)).length)).join('   ');
  if (cabecera) {
    console.log(color.negrita(fmt(cabecera)));
    console.log('  ' + anchos.map((a) => '─'.repeat(a)).join('   '));
  }
  filas.forEach((f) => console.log(fmt(f)));
}

// ---------- Resumen del job en GitHub Actions ----------
const md = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
function tablaMd(filas, cabecera) {
  return [`| ${cabecera.map(md).join(' | ')} |`, `| ${cabecera.map(() => '---').join(' | ')} |`, ...filas.map((f) => `| ${f.map(md).join(' | ')} |`)].join('\n');
}
/** Agrega Markdown al resumen del job (la página de la ejecución en GitHub). En local no hace nada. */
function resumen(texto) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto + '\n\n', 'utf8');
}
/** Deja un valor como salida del paso de GitHub Actions. */
function salidaPaso(nombre, valor) {
  if (!process.env.GITHUB_OUTPUT) return;
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${nombre}=${valor}\n`, 'utf8');
}

// ---------- Procesos ----------
function ejecutar(cmd, args, opciones = {}) {
  const { mostrar = false, cwd = process.cwd(), env = {}, shell = false } = opciones;
  return new Promise((resolve, reject) => {
    const hijo = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, shell, windowsHide: true });
    let stdout = '';
    let stderr = '';
    hijo.stdout.on('data', (d) => { stdout += d; if (mostrar) process.stdout.write(d); });
    hijo.stderr.on('data', (d) => { stderr += d; if (mostrar) process.stderr.write(d); });
    hijo.on('error', (e) => reject(new Error(`No se pudo ejecutar "${cmd}": ${e.message}`)));
    hijo.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function iniciar(cmd, args, opciones = {}) {
  const { cwd = process.cwd(), env = {}, log } = opciones;
  const hijo = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, windowsHide: true });
  if (log) {
    fs.mkdirSync(path.dirname(log), { recursive: true });
    const archivo = fs.createWriteStream(log);
    hijo.stdout.pipe(archivo);
    hijo.stderr.pipe(archivo);
  }
  return hijo;
}

function detener(hijo) {
  if (!hijo || hijo.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    hijo.once('close', () => resolve());
    if (ES_WINDOWS) spawn('taskkill', ['/pid', String(hijo.pid), '/T', '/F'], { windowsHide: true });
    else hijo.kill('SIGTERM');
    setTimeout(() => { try { hijo.kill('SIGKILL'); } catch (_) { /* ya terminó */ } resolve(); }, 8000).unref();
  });
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
function esperarSync(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }

async function esperarUrl(url, segundos = 60, hijo) {
  const limite = Date.now() + segundos * 1000;
  while (Date.now() < limite) {
    if (hijo && hijo.exitCode !== null) throw new Error(`El proceso terminó antes de responder en ${url}`);
    try {
      return await fetch(url, { signal: AbortSignal.timeout(2000) });
    } catch (_) {
      await esperar(700);
    }
  }
  throw new Error(`Sin respuesta de ${url} después de ${segundos} s`);
}

// ---------- Herramientas ----------
function rutaJava() {
  if (process.env.JAVA_HOME) {
    const p = path.join(process.env.JAVA_HOME, 'bin', ES_WINDOWS ? 'java.exe' : 'java');
    if (fs.existsSync(p)) return p;
  }
  return 'java';
}
function rutaHerramienta(nombre) {
  const p = path.join(config().herramientas, nombre);
  if (!fs.existsSync(p)) throw new Error(`Falta ${nombre} en ${config().herramientas}. En GitHub Actions lo descarga la acción "preparar".`);
  return p;
}
const rutaKarate = () => rutaHerramienta('karate.jar');
const rutaOasdiff = () => (process.env.OASDIFF ? process.env.OASDIFF : rutaHerramienta(ES_WINDOWS ? 'oasdiff.exe' : 'oasdiff'));
function binNpm(paquete, nombre) {
  const pj = require.resolve(`${paquete}/package.json`, { paths: [PIPELINE] });
  const meta = JSON.parse(fs.readFileSync(pj, 'utf8'));
  const bin = typeof meta.bin === 'string' ? meta.bin : meta.bin[nombre];
  return path.join(path.dirname(pj), bin);
}

// ---------- Versiones (semver) ----------
function parsearVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v).trim());
  if (!m) return null;
  return { mayor: +m[1], menor: +m[2], correccion: +m[3], texto: `${m[1]}.${m[2]}.${m[3]}` };
}
function compararVersiones(a, b) {
  const x = parsearVersion(a); const y = parsearVersion(b);
  return x.mayor - y.mayor || x.menor - y.menor || x.correccion - y.correccion;
}
function tipoDeSalto(base, nueva) {
  const cmp = compararVersiones(nueva, base);
  if (cmp === 0) return 'igual';
  if (cmp < 0) return 'retroceso';
  const x = parsearVersion(base); const y = parsearVersion(nueva);
  if (y.mayor > x.mayor) return 'mayor';
  if (y.menor > x.menor) return 'menor';
  return 'correccion';
}
/**
 * Regla de compatibilidad (propuesta del modelo): quien probó contra `probada` funciona con un provider que
 * implementa `desplegada` si tienen la misma versión mayor y la desplegada es igual o posterior.
 */
function esCompatible(probada, desplegada) {
  const p = parsearVersion(probada); const d = parsearVersion(desplegada);
  if (!p || !d) return { ok: false, motivo: 'versión inválida' };
  if (p.mayor !== d.mayor) return { ok: false, motivo: `versión mayor distinta (${probada} contra ${desplegada})` };
  if (compararVersiones(desplegada, probada) < 0) {
    return { ok: false, motivo: `el provider desplegado (${desplegada}) es anterior a la versión probada (${probada})` };
  }
  return { ok: true, motivo: `${probada} es compatible con ${desplegada}` };
}

// ---------- Varios ----------
function leerJson(p, porDefecto) {
  if (!fs.existsSync(p)) return porDefecto;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
function escribirJson(p, datos) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(datos, null, 2) + '\n', 'utf8');
}
const relativo = (p) => path.relative(process.cwd(), p).split(path.sep).join('/');
const ahora = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Envuelve el main de un script: muestra el error en español y fija el código de salida (2 = no pudo correr). */
function correr(main) {
  main().then((code) => { process.exitCode = typeof code === 'number' ? code : 0; })
    .catch((e) => {
      falla(e.message);
      if (process.env.DEBUG) console.error(e);
      if (process.env.GITHUB_ACTIONS) console.log(`::error::${e.message.split('\n')[0]}`);
      process.exitCode = 2;
    });
}

module.exports = {
  ES_WINDOWS, PIPELINE, leerArgs, config, buildId, ejecucion, color, titulo, paso, ok, falla, aviso, info, tabla,
  tablaMd, resumen, salidaPaso, ejecutar, iniciar, detener, esperar, esperarSync, esperarUrl, rutaJava, rutaKarate,
  rutaOasdiff, binNpm, parsearVersion, compararVersiones, tipoDeSalto, esCompatible, leerJson, escribirJson,
  relativo, ahora, correr,
};
