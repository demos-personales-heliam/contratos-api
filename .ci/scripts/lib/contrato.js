'use strict';
// Lectura de contratos OpenAPI del repositorio contratos-api.
// Estructura: apis/<api>/<MAYOR.MENOR.CORRECCIÓN>.yaml. Lo que está en la rama main es lo aprobado por Gobierno.
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const { config, parsearVersion, compararVersiones } = require('./util');

const METODOS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];

function leer(archivo) {
  return YAML.parse(fs.readFileSync(archivo, 'utf8'));
}

/** apis/pagos-api/2.1.0.yaml → { api: 'pagos-api', versionArchivo: '2.1.0' } */
function apiDesdeArchivo(archivo) {
  const partes = path.resolve(archivo).split(path.sep);
  const m = /^(\d+\.\d+\.\d+)\.ya?ml$/.exec(partes[partes.length - 1]);
  if (!m) throw new Error(`${partes.slice(-2).join('/')}: el archivo debe llamarse <MAYOR.MENOR.CORRECCIÓN>.yaml dentro de apis/<api>/`);
  return { api: partes[partes.length - 2], versionArchivo: m[1] };
}

/** Carpeta apis/ de una copia del repositorio de contratos (por defecto, la del pipeline). */
const dirApis = (raiz = config().contratos) => path.join(raiz, 'apis');

function rutaAprobado(api, version, raiz) {
  return path.join(dirApis(raiz), api, `${version}.yaml`);
}

function versionesAprobadas(api, raiz) {
  const dir = path.join(dirApis(raiz), api);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((f) => /^(\d+\.\d+\.\d+)\.ya?ml$/.exec(f))
    .filter(Boolean)
    .map((m) => m[1])
    .sort(compararVersiones);
}

function apis(raiz) {
  const dir = dirApis(raiz);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

function ultimaAprobada(api, raiz) {
  const v = versionesAprobadas(api, raiz);
  return v.length ? v[v.length - 1] : null;
}

function estaAprobada(api, version, raiz) {
  return fs.existsSync(rutaAprobado(api, version, raiz));
}

/** Operaciones del contrato con sus códigos de respuesta documentados. */
function operaciones(spec) {
  const lista = [];
  for (const [ruta, item] of Object.entries(spec.paths || {})) {
    for (const metodo of METODOS) {
      const op = item[metodo];
      if (!op) continue;
      lista.push({
        operationId: op.operationId || `${metodo.toUpperCase()} ${ruta}`,
        metodo: metodo.toUpperCase(),
        ruta,
        respuestas: Object.keys(op.responses || {}),
      });
    }
  }
  return lista;
}

function validarVersion(spec) {
  const v = spec && spec.info && spec.info.version;
  return parsearVersion(v) ? v : null;
}

module.exports = {
  leer, apiDesdeArchivo, dirApis, rutaAprobado, versionesAprobadas, apis, ultimaAprobada, estaAprobada,
  operaciones, validarVersion,
};
