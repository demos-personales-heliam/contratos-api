'use strict';
// Provider · paso 1 de la verificación: qué versión del contrato declara el build.
// Lee contrato.nombre y contrato.version de application.properties y exige que esa versión esté aprobada
// (que exista en apis/<api>/<versión>.yaml de contratos-api, rama main).
// Deja como salidas del paso: componente, api, version, contrato (ruta al OpenAPI de esa versión) y build.
// Uso: node version-declarada.js [--propiedades src/main/resources/application.properties]
const fs = require('fs');
const path = require('path');
const contrato = require('./lib/contrato');
const { leerArgs, buildId, titulo, paso, ok, falla, info, resumen, salidaPaso, correr } = require('./lib/util');

correr(async () => {
  const args = leerArgs();
  const archivo = args.propiedades || path.join('src', 'main', 'resources', 'application.properties');
  const texto = fs.readFileSync(archivo, 'utf8');
  const valor = (clave) => (new RegExp(`^\\s*${clave.replace('.', '\\.')}\\s*=\\s*(\\S+)`, 'm').exec(texto) || [])[1];
  const api = valor('contrato.nombre');
  const version = valor('contrato.version');
  const componente = args.componente || process.env.CT_COMPONENTE || api;
  const build = buildId(args);
  if (!api || !version) throw new Error(`${archivo} debe declarar contrato.nombre y contrato.version`);

  titulo(`Verificación del provider · ${componente} · build ${build}`);
  paso('Dev', 'application.properties', `El build declara que implementa ${api} ${version}`);
  salidaPaso('componente', componente);
  salidaPaso('api', api);
  salidaPaso('version', version);
  salidaPaso('build', build);
  if (!contrato.estaAprobada(api, version)) {
    falla(`${api} ${version} no está aprobado en contratos-api: un build no puede implementar un contrato sin aprobar`);
    info(`Versiones aprobadas: ${contrato.versionesAprobadas(api).join(', ') || 'ninguna'}`);
    resumen(`## ❌ ${componente} ${build}\n\nEl build declara ${api} ${version}, que no está aprobado en contratos-api.`);
    return 1;
  }
  const ruta = contrato.rutaAprobado(api, version);
  salidaPaso('contrato', ruta);
  ok(`${api} ${version} está aprobado: ${path.relative(process.cwd(), ruta)}`);
  return 0;
});
