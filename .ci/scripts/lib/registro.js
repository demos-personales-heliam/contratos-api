'use strict';
// Registro de versiones: qué se probó, con qué versión del contrato, con qué build y qué hay en cada ambiente.
// Vive en la rama "registro" del repositorio contratos-api: registro.json (lo que leen los pipelines) y REGISTRO.md
// (la misma información para leer en GitHub). Cada pipeline lo actualiza con un commit; si dos escriben a la vez,
// el segundo se sincroniza y reintenta. En el banco esto sería un servicio o una tabla compartida.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { config, leerJson, escribirJson, ahora, esperarSync, ejecucion } = require('./util');

const vacio = () => ({ contratos: [], mocks: [], verificaciones: [], usos: [], integraciones: [], despliegues: {}, controles: [] });

const dir = () => config().registro;
const archivo = () => path.join(dir(), 'registro.json');
const esGit = () => fs.existsSync(path.join(dir(), '.git'));

function git(args) {
  return execFileSync('git', ['-C', dir(), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
const tieneRemoto = () => esGit() && git(['remote']).length > 0;
const rama = () => git(['rev-parse', '--abbrev-ref', 'HEAD']);

/** Trae la última versión del registro desde GitHub (si es una copia con remoto). */
function sincronizar() {
  if (!tieneRemoto()) return;
  const r = rama();
  git(['fetch', '-q', 'origin', r]);
  git(['reset', '-q', '--hard', `origin/${r}`]);
}

function cargar({ sincronizado = false } = {}) {
  if (!fs.existsSync(dir())) throw new Error(`No existe la carpeta del registro de versiones: ${dir()}`);
  if (!sincronizado) sincronizar();
  return { ...vacio(), ...leerJson(archivo(), vacio()) };
}

/** Aplica un cambio al registro y lo publica con un commit. Reintenta si otro pipeline escribió antes. */
function modificar(fn, mensaje) {
  for (let intento = 1; intento <= 8; intento++) {
    sincronizar();
    const r = cargar({ sincronizado: true });
    const resultado = fn(r);
    escribirJson(archivo(), r);
    fs.writeFileSync(path.join(dir(), 'REGISTRO.md'), vista(r), 'utf8');
    if (!esGit()) return resultado;
    git(['add', 'registro.json', 'REGISTRO.md']);
    if (!git(['status', '--porcelain', 'registro.json', 'REGISTRO.md'])) return resultado;
    git(['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
      'commit', '-q', '-m', mensaje]);
    if (!tieneRemoto()) return resultado;
    try {
      git(['push', '-q', 'origin', `HEAD:${rama()}`]);
      return resultado;
    } catch (e) {
      if (intento === 8) throw new Error(`No se pudo guardar el registro de versiones: ${(e.stderr || e.message).toString().trim()}`);
      esperarSync(1000 + Math.floor(Math.random() * 3000));
    }
  }
  return null;
}

const conEjecucion = (entrada) => ({ ...entrada, ...ejecucion(), fecha: ahora() });

function registrarContrato(e) {
  return modificar((r) => {
    r.contratos = r.contratos.filter((c) => !(c.api === e.api && c.version === e.version));
    r.contratos.push(conEjecucion(e));
  }, `${e.api} ${e.version}: contrato aprobado`);
}
function registrarMock(e) {
  return modificar((r) => {
    r.mocks = r.mocks.filter((m) => !(m.api === e.api && m.version === e.version));
    r.mocks.push(conEjecucion(e));
  }, `${e.api} ${e.version}: mock publicado`);
}
function registrarVerificacion(e) {
  return modificar((r) => { r.verificaciones.push(conEjecucion(e)); },
    `${e.componente} ${e.build}: verificación ${e.resultado} contra ${e.api} ${e.versionContrato}`);
}
function registrarUso(e) {
  return modificar((r) => {
    r.usos = r.usos.filter((u) => !(u.consumidor === e.consumidor && u.build === e.build));
    r.usos.push(conEjecucion(e));
  }, `${e.consumidor} ${e.build}: usa ${e.api} ${e.versionContrato}`);
}
function registrarIntegracion(e) {
  return modificar((r) => { r.integraciones.push(conEjecucion(e)); },
    `${e.componente} ${e.build}: integración ${e.resultado} con ${e.contra} en ${e.ambiente}`);
}
function registrarControl(e) {
  return modificar((r) => { r.controles.push(conEjecucion(e)); },
    `${e.componente} ${e.build || ''}: can-i-deploy ${e.ambiente} → ${e.resultado}`);
}
function registrarDespliegue(ambiente, componente, datos) {
  return modificar((r) => {
    r.despliegues[ambiente] = r.despliegues[ambiente] || {};
    r.despliegues[ambiente][componente] = conEjecucion(datos);
  }, `${componente} ${datos.build}: desplegado en ${ambiente}`);
}

function ultimaIntegracion(r, componente, build, ambiente = 'qa') {
  const lista = r.integraciones.filter((v) => v.componente === componente && v.build === build && v.ambiente === ambiente);
  return lista[lista.length - 1] || null;
}

// ---------- Vista en Markdown (REGISTRO.md) ----------
const celda = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|');
function tablaMd(filas, cabecera) {
  if (!filas.length) return '_Sin registros._';
  return [`| ${cabecera.join(' | ')} |`, `| ${cabecera.map(() => '---').join(' | ')} |`, ...filas.map((f) => `| ${f.map(celda).join(' | ')} |`)].join('\n');
}
const enlace = (e) => (e.enlace ? `[ver](${e.enlace})` : '');
const marca = (res) => (res === 'ok' || res === 'puede' ? '✅' : '❌');
function vista(r) {
  const ultimos = (lista, n = 15) => lista.slice(-n).reverse();
  const partes = ['# Registro de versiones', '',
    'Lo escriben los pipelines (no se edita a mano). Lo lee el control antes de desplegar (can-i-deploy).', ''];
  for (const amb of ['qa', 'produccion']) {
    const d = r.despliegues[amb] || {};
    partes.push(`## Qué hay en ${amb === 'qa' ? 'QA' : 'Producción'}`, '', tablaMd(Object.entries(d).map(([n, x]) => [n, x.rol, x.build,
      x.rol === 'provider' ? `implementa ${x.api} ${x.versionContrato}` : `probó contra ${x.api} ${x.versionContrato}`, x.fecha, enlace(x)]),
      ['Componente', 'Papel', 'Build', 'Contrato', 'Fecha', 'Ejecución']), '');
  }
  partes.push('## Contratos aprobados', '', tablaMd(r.contratos.map((c) => [`${c.api} ${c.version}`, c.base ? `${c.base} → ${c.version} (${c.tipoSalto})` : 'inicial', c.etiqueta, c.aprobadoPor, c.fecha]),
    ['Contrato', 'Salto', 'Etiqueta', 'Aprobó', 'Fecha']), '');
  partes.push('## Mocks publicados', '', tablaMd(r.mocks.map((m) => [`${m.api} ${m.version}`, m.origen, (m.operaciones || []).join(', '), m.fecha]),
    ['Contrato', 'Herramienta', 'Operaciones', 'Fecha']), '');
  partes.push('## Qué usa cada consumer', '', tablaMd(r.usos.map((u) => [u.consumidor, u.build, `${u.api} ${u.versionContrato}`, (u.operaciones || []).join(', '), u.fecha]),
    ['Consumer', 'Build', 'Contrato', 'Operaciones', 'Fecha']), '');
  partes.push('## Últimas verificaciones', '', tablaMd(ultimos(r.verificaciones).map((v) => [marca(v.resultado), v.componente, v.rol, v.build, `${v.api} ${v.versionContrato}`,
    ((v.detalle || {}).motivos || []).join('; '), v.fecha, enlace(v)]), ['', 'Componente', 'Papel', 'Build', 'Contrato', 'Motivo', 'Fecha', 'Ejecución']), '');
  partes.push('## Últimas pruebas de integración', '', tablaMd(ultimos(r.integraciones).map((i) => [marca(i.resultado), i.componente, i.build, i.contra, i.ambiente, i.fecha, enlace(i)]),
    ['', 'Componente', 'Build', 'Con', 'Ambiente', 'Fecha', 'Ejecución']), '');
  partes.push('## Últimos controles antes de desplegar', '', tablaMd(ultimos(r.controles).map((c) => [marca(c.resultado), c.componente, c.build, c.ambiente, c.resultado, c.fecha, enlace(c)]),
    ['', 'Componente', 'Build', 'Ambiente', 'Resultado', 'Fecha', 'Ejecución']), '');
  return partes.join('\n') + '\n';
}

function ultimaVerificacion(r, componente, build) {
  const lista = r.verificaciones.filter((v) => v.componente === componente && (!build || v.build === build));
  return lista[lista.length - 1] || null;
}

module.exports = {
  cargar, registrarContrato, registrarMock, registrarVerificacion, registrarUso, registrarControl,
  registrarDespliegue, registrarIntegracion, ultimaVerificacion, ultimaIntegracion, vista,
};
