'use strict';
// Publica (o actualiza) el reporte del chequeo como comentario en el pull request.
// Usa GITHUB_TOKEN y los datos del evento de GitHub Actions. Busca su comentario anterior por una marca oculta.
// Uso: node scripts/comentar-pr.js reporte.md
const fs = require('fs');
const { correr, ok, info } = require('./lib/util');

const MARCA = '<!-- chequeo-contratos -->';

correr(async () => {
  const archivo = process.argv[2];
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_EVENT_PATH: evento, GITHUB_API_URL: api = 'https://api.github.com' } = process.env;
  if (!token || !repo || !evento) { info('Sin datos de GitHub Actions: no se comenta el pull request'); return 0; }
  const pr = (JSON.parse(fs.readFileSync(evento, 'utf8')).pull_request || {}).number;
  if (!pr) { info('El evento no es un pull request: no se comenta'); return 0; }
  const cuerpo = fs.readFileSync(archivo, 'utf8');
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };

  const lista = await (await fetch(`${api}/repos/${repo}/issues/${pr}/comments?per_page=100`, { headers })).json();
  const previo = Array.isArray(lista) ? lista.find((c) => (c.body || '').includes(MARCA)) : null;
  const url = previo ? `${api}/repos/${repo}/issues/comments/${previo.id}` : `${api}/repos/${repo}/issues/${pr}/comments`;
  const r = await fetch(url, { method: previo ? 'PATCH' : 'POST', headers, body: JSON.stringify({ body: cuerpo }) });
  if (!r.ok) throw new Error(`GitHub no aceptó el comentario (${r.status}): ${await r.text()}`);
  ok(`${previo ? 'Comentario actualizado' : 'Comentario publicado'} en el pull request #${pr}`);
  return 0;
});
