'use strict';
// Cobertura del contrato: cruza cada operación y cada respuesta del contrato con los escenarios de Karate
// etiquetados con @operacion=<operationId> y @respuesta=<código>. Muestra qué ya cubren las pruebas de
// componente y qué falta. Bajo el mínimo (CT_COBERTURA_MINIMA, por defecto 100 %) el paso falla.
// Uso: node cobertura.js --contrato <openapi.yaml> --dir <reportes de Karate>
const path = require('path');
const contrato = require('./lib/contrato');
const { leerCucumber } = require('./lib/karate');
const { leerArgs, config, paso, ok, falla, info, tablaMd, resumen, escribirJson, correr } = require('./lib/util');

function calcular(spec, escenarios) {
  const esperado = [];
  for (const op of contrato.operaciones(spec)) for (const codigo of op.respuestas) esperado.push({ op: op.operationId, codigo });
  const cubiertos = new Map();
  for (const e of escenarios) {
    const op = (e.tags.find((t) => t.startsWith('operacion=')) || '').split('=')[1];
    const resp = (e.tags.find((t) => t.startsWith('respuesta=')) || '').split('=')[1];
    if (op && resp) {
      const clave = `${op} ${resp}`;
      cubiertos.set(clave, (cubiertos.get(clave) || true) && e.ok);
    }
  }
  const filas = esperado.map((x) => {
    const clave = `${x.op} ${x.codigo}`;
    return { ...x, cubierto: cubiertos.has(clave), pasa: cubiertos.get(clave) === true };
  });
  const n = filas.filter((f) => f.cubierto).length;
  return { filas, total: filas.length, cubiertos: n, porcentaje: filas.length ? Math.round((n / filas.length) * 100) : 100 };
}

correr(async () => {
  const args = leerArgs();
  const cfg = config(args);
  if (!args.contrato) throw new Error('Uso: node cobertura.js --contrato <openapi.yaml> --dir <reportes de Karate>');
  const spec = contrato.leer(path.resolve(args.contrato));
  const escenarios = leerCucumber(path.resolve(args.dir || 'target/karate-reports'));
  paso('QE', 'Pipeline', `Cobertura de ${spec.info.title} ${spec.info.version}: operaciones y respuestas con escenario`);
  const c = calcular(spec, escenarios);
  for (const f of c.filas) (f.cubierto ? ok : falla)(`${f.op} ${f.codigo}${f.cubierto ? (f.pasa ? '' : ' (cubierto, pero el escenario falla)') : ': falta un escenario'}`);
  const suficiente = c.porcentaje >= cfg.coberturaMinima;
  (suficiente ? ok : falla)(`Cobertura del contrato: ${c.porcentaje}% (${c.cubiertos} de ${c.total}; mínimo ${cfg.coberturaMinima}%)`);
  if (!suficiente) info('Agrega un escenario etiquetado @operacion=<operationId> @respuesta=<código> por cada respuesta que falta');
  escribirJson(path.resolve(args.salida || 'build/cobertura.json'), { porcentaje: c.porcentaje, faltantes: c.filas.filter((f) => !f.cubierto).map((f) => `${f.op} ${f.codigo}`) });
  resumen([
    `## ${suficiente ? '✅' : '❌'} Cobertura del contrato ${spec.info.version}: ${c.porcentaje}% (mínimo ${cfg.coberturaMinima}%)`,
    tablaMd(c.filas.map((f) => [f.op, f.codigo, f.cubierto ? (f.pasa ? '✅ cubierto' : '⚠️ cubierto, falla') : '❌ falta']), ['Operación', 'Respuesta', 'Escenario']),
  ].join('\n\n'));
  return suficiente ? 0 : 1;
});
