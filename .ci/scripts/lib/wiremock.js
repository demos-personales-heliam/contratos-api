'use strict';
// WireMock (open source, standalone): mock del contrato generado desde el OpenAPI aprobado.
//
// WireMock open source no lee OpenAPI: trabaja con "mappings" (si llega esta petición, responde esto). Este módulo
// es el conversor: lee el contrato y genera un mapping por cada ejemplo de respuesta. Así el mock sigue saliendo del
// contrato aprobado y nadie lo escribe a mano, igual que con Microcks.
//
// Reglas de la conversión (las mismas que aplica Microcks con los ejemplos del contrato):
//   - Cada ejemplo de respuesta (responses.<status>.content.application/json.examples.<nombre>) es un mapping.
//   - Los parámetros de ruta y de query toman el valor del ejemplo con el mismo nombre
//     (parameters[].examples.<nombre>.value): GET /pagos/pag-999 → ejemplo "pago_inexistente" → 404.
//   - Si la operación declara x-microcks-operation con dispatcher JSON_BODY, cada caso de la regla pasa a ser un
//     bodyPattern (matchesJsonPath) y el caso "default" un mapping de menor prioridad sin condición sobre el cuerpo.
//   - Todo queda bajo el prefijo /<api>/<versión>, para tener un mock por versión en el mismo WireMock.
const fs = require('fs');
const path = require('path');
const contrato = require('./contrato');
const { esperar } = require('./util');

const METODOS = ['get', 'post', 'put', 'patch', 'delete'];

/** Resuelve un $ref local (#/components/...) */
function resolver(spec, obj) {
  if (!obj || !obj.$ref) return obj;
  return obj.$ref.replace(/^#\//, '').split('/').reduce((o, k) => (o || {})[k], spec);
}

/** "/monto" (JSON Pointer de la regla de Microcks) → "monto" (ruta de JsonPath) */
function punteroAJsonPath(puntero) {
  return puntero.replace(/^\//, '').split('/').map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~')).join('.');
}

/** Valor literal para el filtro de JsonPath: número tal cual, texto entre comillas. */
function literal(valor) {
  return /^-?\d+(\.\d+)?$/.test(valor) ? valor : `'${String(valor).replace(/'/g, "\\'")}'`;
}

/** Ejemplos de respuesta de una operación: [{ status, nombre, valor }] */
function ejemplosDeRespuesta(op) {
  const salida = [];
  for (const [status, resp] of Object.entries(op.responses || {})) {
    const media = ((resp.content || {})['application/json']) || {};
    for (const [nombre, ej] of Object.entries(media.examples || {})) {
      salida.push({ status: Number(status), nombre, valor: ej.value });
    }
  }
  return salida;
}

/** Regla JSON_BODY de x-microcks-operation, si existe: { campo, casos: { valor: nombreEjemplo } } */
function reglaCuerpo(op) {
  const x = op['x-microcks-operation'];
  if (!x || x.dispatcher !== 'JSON_BODY') return null;
  const regla = typeof x.dispatcherRules === 'string' ? JSON.parse(x.dispatcherRules) : x.dispatcherRules;
  if (regla.operator && regla.operator !== 'equals') throw new Error(`Regla JSON_BODY con operador no soportado: ${regla.operator}`);
  return { campo: punteroAJsonPath(regla.exp), casos: regla.cases || {} };
}

/**
 * Genera los mappings de WireMock de una versión del contrato.
 * @returns {{ prefijo: string, mappings: object[], omitidos: string[] }}
 */
function generarMappings(archivo, api, version) {
  const spec = contrato.leer(archivo);
  const prefijo = `/${api}/${version}`;
  const mappings = [];
  const omitidos = [];
  for (const [ruta, item] of Object.entries(spec.paths || {})) {
    const comunes = item.parameters || [];
    for (const metodo of METODOS) {
      const op = item[metodo];
      if (!op) continue;
      const parametros = [...comunes, ...(op.parameters || [])].map((p) => resolver(spec, p));
      const regla = reglaCuerpo(op);
      for (const ej of ejemplosDeRespuesta(op)) {
        const donde = `${metodo.toUpperCase()} ${ruta} · ${ej.status} ${ej.nombre}`;
        const request = { method: metodo.toUpperCase() };
        let prioridad = 1;

        // Parámetros de ruta: el valor del ejemplo con el mismo nombre
        let url = ruta;
        let rutaCompleta = true;
        for (const p of parametros.filter((x) => x.in === 'path')) {
          const valor = ((p.examples || {})[ej.nombre] || {}).value;
          if (valor === undefined) { rutaCompleta = false; url = url.replace(`{${p.name}}`, '[^/]+'); } else url = url.replace(`{${p.name}}`, encodeURIComponent(valor));
        }
        if (rutaCompleta) request.urlPath = prefijo + url;
        else { request.urlPathPattern = prefijo + url; prioridad = 5; }

        // Parámetros de query
        const query = {};
        for (const p of parametros.filter((x) => x.in === 'query')) {
          const valor = ((p.examples || {})[ej.nombre] || {}).value;
          if (valor !== undefined) query[p.name] = { equalTo: String(valor) };
        }
        if (Object.keys(query).length) request.queryParameters = query;

        // Cuerpo: la regla JSON_BODY decide qué ejemplo responde
        if (regla) {
          const caso = Object.entries(regla.casos).find(([, nombre]) => nombre === ej.nombre);
          if (!caso) { omitidos.push(`${donde}: ningún caso de la regla JSON_BODY lo usa`); continue; }
          if (caso[0] === 'default') prioridad = 9;
          else request.bodyPatterns = [{ matchesJsonPath: `$[?(@.${regla.campo} == ${literal(caso[0])})]` }];
        }

        mappings.push({
          name: `${api} ${version} · ${donde}`,
          priority: prioridad,
          request,
          response: {
            status: ej.status,
            headers: { 'Content-Type': 'application/json' },
            ...(ej.valor === undefined ? {} : { jsonBody: ej.valor }),
          },
          metadata: { contrato: `${api} ${version}`, operacion: op.operationId, ejemplo: ej.nombre },
        });
      }
    }
  }
  return { prefijo, mappings, omitidos };
}

async function disponible(url) {
  try {
    const r = await fetch(`${url}/__admin/mappings?limit=1`, { signal: AbortSignal.timeout(3000) });
    return r.ok;
  } catch (_) {
    return false;
  }
}

/** Espera a que WireMock arranque. */
async function esperarListo(url, segundos = 120) {
  const limite = Date.now() + segundos * 1000;
  while (Date.now() < limite) {
    if (await disponible(url)) return;
    await esperar(1000);
  }
  throw new Error(`WireMock no respondió en ${url} después de ${segundos} s`);
}

/**
 * Genera los mappings de una versión, los guarda en build/wiremock (para revisarlos en los artefactos de la
 * ejecución) y los carga en WireMock. Devuelve la URL base del mock de esa versión.
 */
async function publicar(url, archivo, api, version, carpeta = path.join('build', 'wiremock')) {
  const { prefijo, mappings, omitidos } = generarMappings(archivo, api, version);
  if (mappings.length === 0) throw new Error(`El contrato ${api} ${version} no tiene ejemplos de respuesta: no hay nada que simular`);
  fs.mkdirSync(carpeta, { recursive: true });
  fs.writeFileSync(path.join(carpeta, `${api}-${version}.json`), `${JSON.stringify({ mappings }, null, 2)}\n`);
  // Reemplaza solo los mappings de esta versión (los de otras versiones quedan)
  const r = await fetch(`${url}/__admin/mappings/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mappings, importOptions: { duplicatePolicy: 'OVERWRITE', deleteAllNotInImport: false } }),
  });
  if (!r.ok) throw new Error(`WireMock rechazó los mappings (${r.status}): ${await r.text()}`);
  return { url: `${url}${prefijo}`, mappings: mappings.length, omitidos, archivo: path.join(carpeta, `${api}-${version}.json`) };
}

module.exports = { generarMappings, esperarListo, publicar, punteroAJsonPath };
