'use strict';
// Resume los resultados de JUnit (archivos TEST-*.xml de Maven Surefire) en la consola y en la página del job:
// una tabla por clase de prueba, con cada prueba, su resultado y su duración.
//
// Uso: node reporte-junit.js [--dir target/surefire-reports] [--titulo "Pruebas unitarias"]
const fs = require('fs');
const path = require('path');
const { leerArgs, titulo, ok, falla, info, tabla, tablaMd, resumen, correr } = require('./lib/util');

const atributo = (texto, nombre) => {
  const m = new RegExp(`\\s${nombre}="([^"]*)"`).exec(texto);
  return m ? m[1].replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : '';
};

function leerSuite(xml) {
  const suite = /<testsuite\b[^>]*>/.exec(xml)[0];
  const casos = [];
  const re = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g;
  let m;
  while ((m = re.exec(xml))) {
    const cuerpo = m[3] || '';
    const fallo = /<(failure|error)\b([^>]*)/.exec(cuerpo);
    casos.push({
      nombre: atributo(m[1], 'name'),
      tiempo: Number(atributo(m[1], 'time') || 0),
      estado: fallo ? 'falla' : /<skipped\b/.test(cuerpo) ? 'omitida' : 'pasa',
      mensaje: fallo ? atributo(fallo[2], 'message').split('\n')[0].slice(0, 140) : '',
    });
  }
  return { clase: atributo(suite, 'name'), tiempo: Number(atributo(suite, 'time') || 0), casos };
}

correr(async () => {
  const args = leerArgs();
  const dir = args.dir || path.join('target', 'surefire-reports');
  const nombre = args.titulo || 'Pruebas unitarias';
  titulo(nombre);
  const archivos = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^TEST-.*\.xml$/.test(f)).sort() : [];
  if (archivos.length === 0) {
    info(`No hay resultados de JUnit en ${dir}`);
    resumen(`## ${nombre}\n\nNo hay resultados de JUnit (¿no llegó a compilar?).`);
    return 0;
  }
  const suites = archivos.map((f) => leerSuite(fs.readFileSync(path.join(dir, f), 'utf8')));
  const todos = suites.flatMap((s) => s.casos);
  const fallan = todos.filter((c) => c.estado === 'falla');
  const pasan = todos.filter((c) => c.estado === 'pasa');
  const md = (t) => String(t).replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\|/g, '\\|');
  const icono = { pasa: '✅', falla: '❌', omitida: '⏭️' };

  const partes = [`## ${fallan.length ? '❌' : '✅'} ${nombre}: ${pasan.length} de ${todos.length} pasan`];
  for (const s of suites) {
    const simple = s.clase.split('.').pop();
    console.log('');
    info(`${simple} (${s.casos.length} pruebas, ${s.tiempo.toFixed(2)} s)`);
    tabla(s.casos.map((c) => [c.estado === 'pasa' ? 'pasa' : c.estado.toUpperCase(), c.nombre, `${c.tiempo.toFixed(3)} s`, c.mensaje]),
      ['Resultado', 'Prueba', 'Tiempo', 'Detalle']);
    partes.push(`### ${simple} · ${s.casos.length} pruebas · ${s.tiempo.toFixed(2)} s`);
    partes.push(tablaMd(s.casos.map((c) => [icono[c.estado], c.nombre, `${c.tiempo.toFixed(3)} s`, md(c.mensaje)]),
      ['', 'Prueba', 'Tiempo', 'Detalle']));
  }
  resumen(partes.join('\n\n'));
  console.log('');
  if (fallan.length) falla(`${fallan.length} de ${todos.length} pruebas fallan`);
  else ok(`${pasan.length} de ${todos.length} pruebas pasan`);
  return 0;
});
