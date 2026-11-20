'use strict';
// Muestra el resultado de una corrida de Playwright (reporte JSON) en el resumen del job.
// Uso: node reporte-playwright.js --archivo build/contrato/resultados.json --titulo "Prueba de contrato del consumer"
const fs = require('fs');
const path = require('path');
const { leerArgs, ok, falla, tablaMd, resumen, correr } = require('./lib/util');

function recorrer(suite, ruta, salida) {
  const nombre = suite.title && !suite.title.endsWith('.js') ? [...ruta, suite.title] : ruta;
  for (const spec of suite.specs || []) {
    for (const t of spec.tests || []) {
      const r = (t.results || [])[t.results.length - 1] || {};
      const error = r.error ? String(r.error.message || '').replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter(Boolean)[0] : '';
      salida.push({ nombre: [...nombre, spec.title].join(' › '), ok: t.status === 'expected', error });
    }
  }
  for (const s of suite.suites || []) recorrer(s, nombre, salida);
}

correr(async () => {
  const args = leerArgs();
  const archivo = path.resolve(args.archivo || 'build/resultados.json');
  const titulo = args.titulo || 'Playwright';
  if (!fs.existsSync(archivo)) {
    falla(`No hay resultados de Playwright en ${archivo}`);
    resumen(`## ❌ ${titulo}\n\nPlaywright no generó resultados.`);
    return 1;
  }
  const datos = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  const pruebas = [];
  for (const s of datos.suites || []) recorrer(s, [], pruebas);
  const fallidas = pruebas.filter((p) => !p.ok);
  (fallidas.length ? falla : ok)(`${pruebas.length - fallidas.length} de ${pruebas.length} pruebas pasan`);
  resumen([
    `## ${fallidas.length ? '❌' : '✅'} ${titulo}: ${pruebas.length - fallidas.length} de ${pruebas.length} pruebas pasan`,
    tablaMd(pruebas.map((p) => [p.ok ? '✅' : '❌', p.nombre + (p.ok ? '' : ` — ${p.error}`)]), ['', 'Prueba']),
  ].join('\n\n'));
  return fallidas.length ? 1 : 0;
});
