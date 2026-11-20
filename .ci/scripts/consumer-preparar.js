'use strict';
// Consumer · antes de su prueba de contrato:
//   1. Lee contrato.json: qué API usa, qué versión del contrato fijó, qué operaciones y campos usa
//   2. Exige que esa versión esté aprobada y que lo declarado exista en ella
//   3. Asegura en Microcks el mock de esa versión y deja su URL como salida del paso (mock_url)
// Uso: node consumer-preparar.js [--sin-microcks]
const fs = require('fs');
const contrato = require('./lib/contrato');
const microcks = require('./lib/microcks');
const {
  leerArgs, config, buildId, titulo, paso, ok, falla, info, tablaMd, resumen, salidaPaso, correr,
} = require('./lib/util');

function revisarUso(decl, spec) {
  const problemas = [];
  const ops = new Set(contrato.operaciones(spec).map((o) => o.operationId));
  for (const op of decl.operaciones || []) if (!ops.has(op)) problemas.push(`la operación ${op} no existe en ${decl.versionContrato}`);
  const esquemas = (spec.components || {}).schemas || {};
  for (const [esquema, campos] of Object.entries(decl.campos || {})) {
    const props = (esquemas[esquema] || {}).properties || {};
    if (!esquemas[esquema]) { problemas.push(`el esquema ${esquema} no existe en ${decl.versionContrato}`); continue; }
    for (const c of campos) if (!props[c]) problemas.push(`el campo ${esquema}.${c} no existe en ${decl.versionContrato}`);
  }
  return problemas;
}

correr(async () => {
  const args = leerArgs();
  const cfg = config(args);
  if (!fs.existsSync('contrato.json')) throw new Error('No existe contrato.json en la raíz del repositorio');
  const decl = JSON.parse(fs.readFileSync('contrato.json', 'utf8'));
  const build = buildId(args);
  const { consumidor, api, versionContrato } = decl;
  titulo(`Prueba de contrato del consumer · ${consumidor} · build ${build}`);
  salidaPaso('componente', consumidor);
  salidaPaso('api', api);
  salidaPaso('version', versionContrato);
  salidaPaso('build', build);

  paso('Dev', 'contrato.json', `Fija la versión contra la que prueba: ${api} ${versionContrato}`);
  if (!contrato.estaAprobada(api, versionContrato)) {
    falla(`${api} ${versionContrato} no está aprobado: no hay contrato ni mock contra el que probar`);
    resumen(`## ❌ ${consumidor} ${build}\n\n${api} ${versionContrato} no está aprobado en contratos-api.`);
    return 1;
  }
  ok(`${api} ${versionContrato} está aprobado`);
  const archivo = contrato.rutaAprobado(api, versionContrato);

  paso('Dev', 'contrato.json', 'Declara qué usa; el pipeline confirma que existe en esa versión');
  info(`Operaciones: ${(decl.operaciones || []).join(', ')}`);
  info(`Campos: ${Object.entries(decl.campos || {}).map(([e, c]) => `${e}.{${c.join(', ')}}`).join(' ')}`);
  const problemas = revisarUso(decl, contrato.leer(archivo));
  if (problemas.length) {
    problemas.forEach(falla);
    resumen(`## ❌ ${consumidor} ${build}: lo que declara usar no existe en ${api} ${versionContrato}\n\n${problemas.map((p) => `- ${p}`).join('\n')}`);
    return 1;
  }
  ok('Todo lo declarado existe en el contrato');

  let url = '(sin Microcks)';
  if (!args['sin-microcks']) {
    paso('Automático', 'Microcks', `Mock de contrato de ${api} ${versionContrato}`);
    await microcks.esperarListo(cfg.microcksUrl);
    const mock = await microcks.publicar(cfg.microcksUrl, archivo);
    url = mock.url;
    ok(`Mock: ${url} (${mock.operaciones.length} operaciones)`);
  }
  salidaPaso('mock_url', url);
  resumen([
    `## ${consumidor} · build ${build} prueba contra ${api} ${versionContrato}`,
    tablaMd([
      ['Versión fijada (contrato.json)', `${api} ${versionContrato}`],
      ['Operaciones que usa', (decl.operaciones || []).join(', ')],
      ['Campos que lee', Object.entries(decl.campos || {}).map(([e, c]) => `${e}: ${c.join(', ')}`).join(' · ')],
      ['Mock de contrato (Microcks)', url],
    ], ['Dato', 'Valor']),
  ].join('\n\n'));
  return 0;
});

module.exports = { revisarUso };
