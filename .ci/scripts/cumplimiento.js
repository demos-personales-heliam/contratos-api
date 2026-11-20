'use strict';
// Provider: prueba de cumplimiento de Microcks. Microcks llama a la API levantada con los ejemplos del contrato
// y valida cada respuesta contra el esquema. Es una segunda opinión: no bloquea (la que decide es Karate).
// Uso: node cumplimiento.js --contrato <openapi.yaml> [--endpoint http://host.docker.internal:8080]
const path = require('path');
const contrato = require('./lib/contrato');
const microcks = require('./lib/microcks');
const { leerArgs, config, paso, ok, aviso, tablaMd, resumen, escribirJson, correr } = require('./lib/util');

correr(async () => {
  const args = leerArgs();
  const cfg = config(args);
  const archivo = path.resolve(args.contrato);
  const spec = contrato.leer(archivo);
  const endpoint = args.endpoint || cfg.apiDesdeMicrocks;
  paso('Automático', 'Microcks', `Prueba de cumplimiento con los ejemplos de ${spec.info.title} ${spec.info.version}`);
  let resultado;
  try {
    await microcks.esperarListo(cfg.microcksUrl);
    await microcks.publicar(cfg.microcksUrl, archivo);
    const c = await microcks.pruebaCumplimiento(cfg.microcksUrl, spec.info.title, spec.info.version, endpoint);
    for (const caso of c.casos) (caso.ok ? ok : aviso)(`${caso.operacion}${caso.mensajes.length ? ': ' + caso.mensajes[0] : ''}`);
    resultado = c.ok ? 'cumple' : 'con diferencias';
    (c.ok ? ok : aviso)(c.ok ? 'Microcks: la API cumple el contrato' : 'Microcks: hay diferencias (no bloquea; decide la verificación con Karate)');
    resumen(`## ${c.ok ? '✅' : '⚠️'} Cumplimiento (Microcks): ${resultado}\n\n${tablaMd(c.casos.map((x) => [x.ok ? '✅' : '⚠️', x.operacion, x.mensajes[0] || '']), ['', 'Operación', 'Detalle'])}`);
  } catch (e) {
    resultado = 'no ejecutada';
    aviso(`No se pudo ejecutar la prueba de cumplimiento: ${e.message}`);
    resumen(`## ⚠️ Cumplimiento (Microcks): no ejecutada\n\n${e.message}`);
  }
  escribirJson(path.resolve(args.salida || 'build/cumplimiento.json'), { resultado });
  return 0;
});
