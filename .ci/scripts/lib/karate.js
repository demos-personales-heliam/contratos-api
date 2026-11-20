'use strict';
// Ejecuta Karate (jar standalone) y lee su reporte Cucumber JSON.
const fs = require('fs');
const path = require('path');
const { ejecutar, rutaJava, rutaKarate, relativo } = require('./util');

function buscarJson(dir) {
  const salida = [];
  if (!fs.existsSync(dir)) return salida;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    // Karate guarda la corrida anterior como karate-reports_<fecha>: no se cuenta
    if (e.isDirectory()) { if (!/^karate-reports_\d+$/.test(e.name)) salida.push(...buscarJson(p)); }
    else if (e.name.endsWith('.json')) salida.push(p);
  }
  return salida;
}

/** Deja solo lo útil del error de Karate: el paso que falló y la diferencia concreta. */
function resumirError(paso) {
  const lineas = (paso.result.error_message || '').split('\n').map((l) => l.trimEnd());
  const detalle = [];
  for (let i = 0; i < lineas.length; i++) {
    const t = lineas[i].trim();
    if (/^\$[.[]/.test(t) && !/match failed for name/.test(t)) {
      detalle.push(t);
      if (lineas[i + 1] && lineas[i + 1].trim()) detalle.push('  valor recibido: ' + lineas[i + 1].trim());
    }
  }
  if (detalle.length === 0) detalle.push(...lineas.filter((l) => l.trim()).slice(0, 3).map((l) => l.trim()));
  return [`${(paso.keyword || '').trim()} ${paso.name}`.trim(), ...detalle.slice(0, 6)].join('\n');
}

function leerCucumber(dir) {
  const escenarios = [];
  for (const archivo of buscarJson(dir)) {
    let datos;
    try { datos = JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch (_) { continue; }
    if (!Array.isArray(datos)) continue;
    for (const feature of datos) {
      if (!feature || !Array.isArray(feature.elements)) continue;
      for (const el of feature.elements) {
        if (el.type && el.type !== 'scenario') continue;
        const pasos = el.steps || [];
        const fallido = pasos.find((s) => s.result && s.result.status === 'failed');
        const todosOk = pasos.length > 0 && pasos.every((s) => s.result && s.result.status === 'passed');
        escenarios.push({
          feature: feature.name,
          nombre: el.name,
          tags: (el.tags || []).map((t) => t.name.replace(/^@/, '')),
          ok: todosOk,
          error: fallido ? resumirError(fallido) : null,
        });
      }
    }
  }
  return escenarios;
}

/**
 * Corre Karate sobre una carpeta de features.
 * propiedades: valores que karate-config.js lee con karate.properties
 */
async function correrKarate({ features, configDir, salida, propiedades = {} }) {
  fs.rmSync(salida, { recursive: true, force: true });
  fs.mkdirSync(salida, { recursive: true });
  const props = Object.entries(propiedades).map(([k, v]) => `-D${k}=${v}`);
  const args = [...props, '-jar', rutaKarate(), '-g', configDir, '-o', salida, '-f', 'cucumber:json', features];
  const r = await ejecutar(rutaJava(), args);
  fs.writeFileSync(path.join(salida, 'karate-consola.log'), r.stdout + r.stderr, 'utf8');
  const escenarios = leerCucumber(salida);
  const html = path.join(salida, 'karate-reports', 'karate-summary.html');
  if (escenarios.length === 0) {
    const cola = (r.stdout + r.stderr).split('\n').slice(-25).join('\n');
    throw new Error(`Karate no generó resultados (código ${r.code}). Últimas líneas:\n${cola}`);
  }
  return {
    escenarios,
    pasaron: escenarios.filter((e) => e.ok).length,
    fallaron: escenarios.filter((e) => !e.ok).length,
    reporteHtml: fs.existsSync(html) ? relativo(html) : null,
    log: relativo(path.join(salida, 'karate-consola.log')),
  };
}

module.exports = { correrKarate, leerCucumber };
