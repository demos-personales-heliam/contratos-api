'use strict';
// Muestra el resultado de una corrida de Karate (reporte Cucumber JSON) en la consola y en el resumen del job.
// Si los escenarios llevan @operacion y @respuesta, muestra también qué parte del contrato cubren.
// Uso: node reporte-karate.js --dir build/karate --titulo "Verificación del provider"
const path = require('path');
const { leerCucumber } = require('./lib/karate');
const { leerArgs, titulo, ok, falla, tabla, tablaMd, resumen, color, escribirJson, correr } = require('./lib/util');

const tag = (e, nombre) => (e.tags.find((t) => t.startsWith(`${nombre}=`)) || '').split('=')[1] || '';

correr(async () => {
  const args = leerArgs();
  const dir = path.resolve(args.dir || 'target/karate-reports');
  const nombre = args.titulo || 'Karate';
  const escenarios = leerCucumber(dir);
  titulo(nombre);
  if (!escenarios.length) {
    falla(`No hay resultados de Karate en ${dir}`);
    resumen(`## ❌ ${nombre}\n\nKarate no generó resultados.`);
    return 1;
  }
  const conContrato = escenarios.some((e) => tag(e, 'operacion'));
  const filas = escenarios.map((e) => [
    e.ok ? color.verde('pasa') : color.rojo('falla'),
    ...(conContrato ? [tag(e, 'operacion') || '—', tag(e, 'respuesta') || '—'] : []),
    e.nombre,
  ]);
  tabla(filas, ['Resultado', ...(conContrato ? ['Operación', 'Respuesta'] : []), 'Escenario']);
  const fallidos = escenarios.filter((e) => !e.ok);
  for (const e of fallidos) {
    console.log(color.rojo(`\n  ✘ ${e.nombre}`));
    console.log(color.gris((e.error || '').split('\n').slice(0, 8).map((l) => '    ' + l).join('\n')));
  }
  (fallidos.length ? falla : ok)(`${escenarios.length - fallidos.length} de ${escenarios.length} escenarios pasan`);
  escribirJson(path.join(dir, 'resumen.json'), { pasaron: escenarios.length - fallidos.length, fallaron: fallidos.length, escenarios });
  resumen([
    `## ${fallidos.length ? '❌' : '✅'} ${nombre}: ${escenarios.length - fallidos.length} de ${escenarios.length} escenarios pasan`,
    tablaMd(escenarios.map((e) => [
      e.ok ? '✅' : '❌',
      ...(conContrato ? [tag(e, 'operacion') || '—', tag(e, 'respuesta') || '—'] : []),
      e.nombre + (e.ok ? '' : ` — ${(e.error || '').split('\n').slice(1, 3).join(' ')}`),
    ]), ['', ...(conContrato ? ['Operación', 'Respuesta'] : []), 'Escenario']),
  ].join('\n\n'));
  return fallidos.length ? 1 : 0;
});
