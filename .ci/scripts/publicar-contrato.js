'use strict';
// Corre en el repositorio contratos-api cuando un pull request aprobado por Gobierno entra a main.
// Por cada versión de contrato que todavía no tiene etiqueta:
//   1. Crea la etiqueta <api>-v<versión> (la versión queda fija e identificable)
//   2. Publica su mock espejo en Microcks y comprueba que haya un mock por operación
//   3. Registra el contrato y el mock en el registro de versiones
// Uso: node scripts/publicar-contrato.js [--contratos .] [--sin-microcks]
const { execFileSync } = require('child_process');
const contrato = require('./lib/contrato');
const registro = require('./lib/registro');
const microcks = require('./lib/microcks');
const {
  config, titulo, paso, ok, falla, info, tabla, tablaMd, resumen, tipoDeSalto, leerArgs, ejecucion, correr,
} = require('./lib/util');

function git(cwd, args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

async function prDelCommit() {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_API_URL: api = 'https://api.github.com' } = process.env;
  if (!token || !repo || !sha) return null;
  try {
    const r = await fetch(`${api}/repos/${repo}/commits/${sha}/pulls`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
    const lista = await r.json();
    const pr = Array.isArray(lista) ? lista[0] : null;
    return pr ? { numero: pr.number, url: pr.html_url, autor: pr.user && pr.user.login } : null;
  } catch (_) {
    return null;
  }
}

correr(async () => {
  const args = leerArgs();
  const cfg = config(args);
  const raiz = cfg.contratos;
  const remotas = new Set(git(raiz, ['ls-remote', '--tags', 'origin']).split('\n').map((l) => l.split('refs/tags/')[1]).filter(Boolean));
  const nuevas = [];
  for (const api of contrato.apis(raiz)) {
    const versiones = contrato.versionesAprobadas(api, raiz);
    versiones.forEach((v, i) => { if (!remotas.has(`${api}-v${v}`)) nuevas.push({ api, version: v, vigente: versiones[i - 1] || null }); });
  }
  titulo('Publicación de contratos aprobados');
  if (nuevas.length === 0) {
    info('No hay versiones nuevas: todas tienen su etiqueta');
    resumen('## Publicación de contratos\n\nNo hay versiones nuevas que publicar.');
    return 0;
  }
  const pr = await prDelCommit();
  const { actor } = ejecucion();
  const filas = [];
  for (const n of nuevas) {
    const archivo = contrato.rutaAprobado(n.api, n.version, raiz);
    const salto = n.vigente ? tipoDeSalto(n.vigente, n.version) : 'inicial';
    paso('Gobierno de APIs', 'Repositorio de contratos', `${n.api} ${n.version} aprobada${pr ? ` en el pull request #${pr.numero}` : ''}`);
    const etiqueta = `${n.api}-v${n.version}`;
    git(raiz, ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
      'tag', '-a', etiqueta, '-m', `${n.api} ${n.version} aprobada por Gobierno de APIs`]);
    git(raiz, ['push', '-q', 'origin', etiqueta]);
    ok(`Etiqueta ${etiqueta}`);
    registro.registrarContrato({
      api: n.api, version: n.version, base: n.vigente, tipoSalto: salto, aprobadoPor: actor,
      pr: pr ? pr.url : null, etiqueta,
    });

    let mock = 'no publicado';
    if (!args['sin-microcks']) {
      paso('Automático', 'Microcks', `Publica el mock espejo de ${n.api} ${n.version}`);
      try {
        await microcks.esperarListo(cfg.microcksUrl);
        const m = await microcks.publicar(cfg.microcksUrl, archivo);
        const completo = m.operaciones.length >= m.esperadas;
        (completo ? ok : falla)(`Microcks creó ${m.servicio} con ${m.operaciones.length} de ${m.esperadas} operaciones`);
        registro.registrarMock({ api: n.api, version: n.version, origen: 'Microcks', operaciones: m.operaciones });
        mock = completo ? `✅ ${m.operaciones.length} operaciones` : `⚠️ ${m.operaciones.length} de ${m.esperadas} operaciones`;
      } catch (e) {
        falla(`No se pudo publicar el mock: ${e.message}`);
        mock = '⚠️ no se pudo publicar';
      }
    }
    filas.push([`${n.api} ${n.version}`, n.vigente ? `${n.vigente} → ${n.version} (${salto})` : 'versión inicial', etiqueta, mock]);
  }
  tabla(filas, ['Contrato', 'Salto', 'Etiqueta', 'Mock']);
  resumen(`## Contratos publicados\n\n${pr ? `Aprobados en el pull request [#${pr.numero}](${pr.url}).\n\n` : ''}${tablaMd(filas, ['Contrato', 'Salto', 'Etiqueta', 'Mock en Microcks'])}`);
  return 0;
});
