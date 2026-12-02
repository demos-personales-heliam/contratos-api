'use strict';
// Consulta el registro de versiones: qué hay desplegado en un ambiente. Lo usan las pruebas de integración para
// levantar los componentes reales que están en QA.
//   provider:  el build del provider desplegado (repositorio y commit) → salidas repo, commit, build, version
//   consumers: los consumers desplegados de esa API → salida matriz (JSON para una matriz de GitHub Actions) y hay
//   componente: un componente cualquiera por su nombre (lo usa la prueba E2E) → salidas repo, commit, build, version
// Uso: node ambiente.js provider --api pagos-api [--ambiente qa]
//      node ambiente.js consumers --api pagos-api [--ambiente qa]
//      node ambiente.js componente --nombre portal-pagos [--ambiente qa]
const registro = require('./lib/registro');
const { leerArgs, paso, ok, falla, info, tabla, salidaPaso, correr } = require('./lib/util');

correr(async () => {
  const args = leerArgs();
  const que = args._[0];
  const ambiente = args.ambiente || 'qa';
  const api = args.api;
  const desplegados = (registro.cargar().despliegues || {})[ambiente] || {};

  if (que === 'componente') {
    const nombre = args.nombre;
    if (!nombre) throw new Error('Uso: node ambiente.js componente --nombre <componente> [--ambiente qa]');
    paso('Automático', 'Registro de versiones', `Qué build de ${nombre} está en ${ambiente}`);
    const d = desplegados[nombre];
    if (!d || !d.commit) {
      falla(`No hay ningún ${nombre} desplegado en ${ambiente}`);
      return 1;
    }
    ok(`${nombre} build ${d.build} (${d.repo}@${d.commit.slice(0, 7)}), contrato ${d.versionContrato}`);
    salidaPaso('repo', d.repo);
    salidaPaso('commit', d.commit);
    salidaPaso('build', d.build);
    salidaPaso('version', d.versionContrato);
    return 0;
  }
  if (!api || !['provider', 'consumers'].includes(que)) throw new Error('Uso: node ambiente.js provider|consumers --api <api> [--ambiente qa]');

  if (que === 'provider') {
    paso('Automático', 'Registro de versiones', `Qué build de ${api} está en ${ambiente}`);
    const p = desplegados[api];
    if (!p || !p.commit) {
      falla(`No hay ningún ${api} desplegado en ${ambiente}`);
      return 1;
    }
    ok(`${api} build ${p.build} implementa ${p.versionContrato} (${p.repo}@${p.commit.slice(0, 7)})`);
    salidaPaso('repo', p.repo);
    salidaPaso('commit', p.commit);
    salidaPaso('build', p.build);
    salidaPaso('version', p.versionContrato);
    return 0;
  }

  paso('Automático', 'Registro de versiones', `Consumers de ${api} desplegados en ${ambiente}`);
  const lista = Object.entries(desplegados)
    .filter(([, d]) => d.rol === 'consumer' && d.api === api && d.commit && d.repo)
    .map(([componente, d]) => ({ componente, repo: d.repo, commit: d.commit, build: d.build, version: d.versionContrato }));
  if (lista.length) tabla(lista.map((c) => [c.componente, c.build, c.version, c.repo]), ['Consumer', 'Build', 'Probó contra', 'Repositorio']);
  else info(`No hay consumers de ${api} en ${ambiente}: no hay con quién integrar`);
  salidaPaso('matriz', JSON.stringify(lista));
  salidaPaso('hay', lista.length ? 'true' : 'false');
  return 0;
});
