'use strict';
// Microcks: mock espejo y prueba de cumplimiento generados desde el contrato OpenAPI.
// En GitHub Actions corre como contenedor dentro del runner (acción "microcks"); en el banco sería el Microcks compartido.
const fs = require('fs');
const path = require('path');
const contrato = require('./contrato');
const { esperar } = require('./util');

async function disponible(url) {
  try {
    const r = await fetch(`${url}/api/services?page=0&size=1`, { signal: AbortSignal.timeout(3000) });
    return r.ok;
  } catch (_) {
    return false;
  }
}

/** Espera a que Microcks termine de arrancar (la primera vez tarda en bajar la imagen). */
async function esperarListo(url, segundos = 240) {
  const limite = Date.now() + segundos * 1000;
  while (Date.now() < limite) {
    if (await disponible(url)) return;
    await esperar(2000);
  }
  throw new Error(`Microcks no respondió en ${url} después de ${segundos} s`);
}

/** Sube el contrato como artefacto principal. Microcks crea el servicio "<título>:<versión>" con un mock por operación. */
async function importar(url, archivo) {
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(archivo)], { type: 'application/x-yaml' }), path.basename(archivo));
  const r = await fetch(`${url}/api/artifact/upload?mainArtifact=true`, { method: 'POST', body: form });
  const texto = await r.text();
  if (!r.ok) throw new Error(`Microcks rechazó el contrato (${r.status}): ${texto}`);
  return texto.trim();
}

async function servicio(url, nombre, version) {
  const r = await fetch(`${url}/api/services?page=0&size=200`);
  if (!r.ok) return null;
  const lista = await r.json();
  return lista.find((s) => s.name === nombre && s.version === version) || null;
}

/** URL base del mock de una versión: <microcks>/rest/<título>/<versión> */
function urlMock(url, titulo, version) {
  return `${url}/rest/${encodeURIComponent(titulo).replace(/%20/g, '+')}/${version}`;
}

/** Importa una versión del contrato y devuelve su mock listo para usar. */
async function publicar(url, archivo) {
  const spec = contrato.leer(archivo);
  const { title } = spec.info;
  const { version } = spec.info;
  await importar(url, archivo);
  const s = await servicio(url, title, version);
  if (!s) throw new Error(`Microcks no creó el servicio ${title} ${version}`);
  return {
    servicio: `${title}:${version}`,
    url: urlMock(url, title, version),
    operaciones: (s.operations || []).map((o) => o.name),
    esperadas: contrato.operaciones(spec).length,
  };
}

/** Prueba de cumplimiento: Microcks llama a la API real con los ejemplos y valida cada respuesta contra el esquema. */
async function pruebaCumplimiento(url, titulo, version, endpoint) {
  const s = await servicio(url, titulo, version);
  if (!s) throw new Error(`Microcks no tiene el servicio ${titulo} ${version}`);
  const r = await fetch(`${url}/api/tests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ serviceId: `${s.name}:${s.version}`, testEndpoint: endpoint, runnerType: 'OPEN_API_SCHEMA', timeout: 10000 }),
  });
  if (!r.ok) throw new Error(`Microcks no pudo iniciar la prueba (${r.status}): ${await r.text()}`);
  const prueba = await r.json();
  const limite = Date.now() + 90000;
  let estado = prueba;
  while (estado.inProgress !== false && Date.now() < limite) {
    await esperar(1500);
    estado = await (await fetch(`${url}/api/tests/${prueba.id}`)).json();
  }
  if (estado.inProgress !== false) throw new Error('La prueba de cumplimiento de Microcks no terminó en 90 s');
  const casos = (estado.testCaseResults || []).map((c) => ({
    operacion: c.operationName,
    ok: !!c.success,
    mensajes: (c.testStepResults || []).filter((x) => !x.success && x.message).map((x) => x.message),
  }));
  return { ok: !!estado.success, casos };
}

module.exports = { disponible, esperarListo, importar, servicio, urlMock, publicar, pruebaCumplimiento };
