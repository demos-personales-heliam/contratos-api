'use strict';
// Convierte los esquemas de un contrato OpenAPI en esquemas de Karate (marcadores #string, #number...).
// Así Karate valida las respuestas contra la versión exacta del contrato, sin escribir los esquemas a mano.
//
// Uso: node scripts/generar-esquemas.js <contrato.yaml> <salida.json>
const fs = require('fs');
const path = require('path');
const contrato = require('./lib/contrato');
const { escribirJson, correr, ok, relativo } = require('./lib/util');

function resolverRef(spec, ref) {
  const partes = ref.replace(/^#\//, '').split('/');
  return partes.reduce((o, p) => o[p], spec);
}

/** Marcador de Karate para un esquema. opcional: el campo puede faltar. */
function marcador(spec, esquema, opcional) {
  if (esquema.$ref) return marcador(spec, resolverRef(spec, esquema.$ref), opcional);
  const pre = opcional || esquema.nullable ? '##' : '#';
  const tipo = esquema.type || (esquema.properties ? 'object' : undefined);

  if (tipo === 'object') {
    const objeto = convertirObjeto(spec, esquema);
    // Un objeto anidado opcional se deja como '##object' para no exigir su forma cuando falta
    return opcional ? '##object' : objeto;
  }
  if (tipo === 'array') return `${pre}array`;
  if (tipo === 'boolean') return `${pre}boolean`;
  if (tipo === 'integer') return `${pre}number? _ % 1 == 0`;
  if (tipo === 'number') return `${pre}number`;
  if (tipo === 'string') {
    if (Array.isArray(esquema.enum)) return `${pre}string? ${JSON.stringify(esquema.enum)}.indexOf(_) >= 0`;
    if (esquema.format === 'date-time') return `${pre}regex \\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?(Z|[+-]\\d{2}:\\d{2})`;
    if (esquema.format === 'date') return `${pre}regex \\d{4}-\\d{2}-\\d{2}`;
    return `${pre}string`;
  }
  return `${pre}present`;
}

function convertirObjeto(spec, esquema) {
  const requeridos = new Set(esquema.required || []);
  const salida = {};
  for (const [nombre, prop] of Object.entries(esquema.properties || {})) {
    salida[nombre] = marcador(spec, prop, !requeridos.has(nombre));
  }
  return salida;
}

function generar(archivoContrato) {
  const spec = contrato.leer(archivoContrato);
  const esquemas = {};
  for (const [nombre, esquema] of Object.entries((spec.components || {}).schemas || {})) {
    esquemas[nombre] = marcador(spec, esquema, false);
  }
  return { version: spec.info.version, esquemas };
}

function generarArchivo(archivoContrato, salida) {
  const { esquemas } = generar(archivoContrato);
  escribirJson(salida, esquemas);
  return esquemas;
}

if (require.main === module) {
  correr(async () => {
    const [entrada, salida] = process.argv.slice(2);
    if (!entrada || !salida) throw new Error('Uso: node scripts/generar-esquemas.js <contrato.yaml> <salida.json>');
    const esquemas = generarArchivo(path.resolve(entrada), path.resolve(salida));
    ok(`${Object.keys(esquemas).length} esquemas escritos en ${relativo(path.resolve(salida))}`);
    console.log(fs.readFileSync(path.resolve(salida), 'utf8'));
    return 0;
  });
}

module.exports = { generar, generarArchivo };
