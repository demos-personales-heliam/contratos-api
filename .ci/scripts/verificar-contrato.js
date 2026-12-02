'use strict';
// Chequeo automático de las propuestas de contrato de un pull request:
//   1. Lint con Spectral y las reglas del banco (.spectral.yaml del repositorio de contratos)
//   2. oasdiff contra la última versión aprobada (la que está en main): ¿qué cambia y qué rompe?
//   3. Regla de versionado: toda propuesta sube la versión, y sube la mayor si el cambio rompe.
//      Una versión ya aprobada no se modifica: los cambios van en una versión nueva.
// Escribe un reporte en Markdown para el comentario del pull request y el resumen del job.
// Con --solo spectral|oasdiff|versionado muestra y decide un solo chequeo: así cada gate del pipeline es un job.
//
// Uso: node scripts/verificar-contrato.js --base <copia de main> [--reporte reporte.md] [--solo <chequeo>] apis/<api>/<versión>.yaml ...
const fs = require('fs');
const path = require('path');
const contrato = require('./lib/contrato');
const {
  titulo, paso, ok, falla, aviso, info, tabla, tablaMd, resumen, color, ejecutar, binNpm, rutaOasdiff,
  tipoDeSalto, leerArgs, correr,
} = require('./lib/util');

const NIVEL = { 3: 'rompe', 2: 'advertencia', 1: 'compatible' };
const ICONO = { rompe: '🔴 rompe', advertencia: '🟡 advertencia', compatible: '🟢 compatible' };
const SALTO = { mayor: 'versión mayor', menor: 'versión menor', correccion: 'corrección', igual: 'sin cambio de versión', retroceso: 'retroceso de versión' };

async function lint(archivo, reglas) {
  const r = await ejecutar(process.execPath, [
    binNpm('@stoplight/spectral-cli', 'spectral'), 'lint', archivo, '-r', reglas, '-f', 'json', '--quiet', '--fail-severity', 'error',
  ]);
  let resultados = [];
  const inicio = r.stdout.indexOf('[');
  if (inicio >= 0) resultados = JSON.parse(r.stdout.slice(inicio));
  else if (r.code !== 0) throw new Error(`Spectral falló: ${r.stderr || r.stdout}`);
  return {
    errores: resultados.filter((x) => x.severity === 0),
    advertencias: resultados.filter((x) => x.severity === 1),
  };
}

async function diferencias(base, revision) {
  const r = await ejecutar(rutaOasdiff(), ['changelog', base, revision, '-f', 'json', '--lang', 'es']);
  if (r.code !== 0 && !r.stdout.trim().startsWith('[')) throw new Error(`oasdiff falló: ${r.stderr || r.stdout}`);
  const lista = r.stdout.trim() ? JSON.parse(r.stdout) : [];
  return lista.filter((c) => c.id !== 'api-major-version-not-bumped');
}

async function verificar(archivoPropuesta, { base, reglas, solo }) {
  const archivo = path.resolve(archivoPropuesta);
  if (!fs.existsSync(archivo)) throw new Error(`No existe el archivo ${archivoPropuesta}`);
  const { api, versionArchivo } = contrato.apiDesdeArchivo(archivo);
  const spec = contrato.leer(archivo);
  const version = contrato.validarVersion(spec);
  const motivos = [];
  const anteriores = contrato.versionesAprobadas(api, base).filter((v) => v !== versionArchivo);
  const vigente = anteriores.length ? anteriores[anteriores.length - 1] : null;

  titulo(`Chequeo automático · ${api} ${version || versionArchivo}${solo ? ` · ${solo}` : ''}`);
  // Con --solo, los otros chequeos se calculan igual (la regla de versionado necesita a oasdiff) pero no se muestran
  const log = console.log;
  const seccion = (s) => { console.log = !solo || solo === s ? log : () => {}; };

  // 0. Una versión aprobada no se modifica
  seccion('versionado');
  let modificaAprobada = false;
  const yaAprobada = contrato.estaAprobada(api, versionArchivo, base);
  if (yaAprobada) {
    const igual = fs.readFileSync(contrato.rutaAprobado(api, versionArchivo, base), 'utf8') === fs.readFileSync(archivo, 'utf8');
    if (!igual) {
      modificaAprobada = true;
      motivos.push(`${api} ${versionArchivo} ya está aprobada y no se puede modificar: los cambios van en una versión nueva`);
      falla(motivos[motivos.length - 1]);
    }
  }

  // 1. Lint
  seccion('spectral');
  paso('Automático', 'Spectral', 'Lint con las reglas de estilo del banco (.spectral.yaml)');
  const l = await lint(archivo, reglas);
  if (l.errores.length === 0) ok(`Sin errores de estilo (${l.advertencias.length} advertencias)`);
  for (const e of l.errores) falla(`${e.code}: ${e.message} ${color.gris('→ ' + e.path.join('.'))}`);
  for (const w of l.advertencias.slice(0, 5)) aviso(`${w.code}: ${w.message}`);
  if (l.errores.length) motivos.push(`${l.errores.length} error(es) de lint`);

  // 2. oasdiff
  seccion('oasdiff');
  let cambios = [];
  let rompe = [];
  if (vigente && solo !== 'spectral') {
    paso('Automático', 'oasdiff', `Compara ${api} ${vigente} (vigente) con ${version || versionArchivo} (propuesta)`);
    cambios = await diferencias(contrato.rutaAprobado(api, vigente, base), archivo);
    rompe = cambios.filter((c) => c.level === 3);
    if (cambios.length === 0) info('No hay cambios en la interfaz');
    tabla(cambios.map((c) => [
      c.level === 3 ? color.rojo(NIVEL[c.level]) : c.level === 2 ? color.amarillo(NIVEL[c.level]) : color.verde(NIVEL[c.level]),
      `${c.operation || ''} ${c.path || ''}`.trim(), c.text,
    ]), ['Efecto', 'Operación', 'Cambio']);
    if (rompe.length) falla(`${rompe.length} cambio(s) rompen a quienes ya usan ${vigente}`);
    else ok(`Ningún cambio rompe a quienes usan ${vigente}`);
  } else {
    paso('Automático', 'oasdiff', 'Primera versión de esta API: no hay versión vigente con qué comparar');
  }

  // 3. Versionado
  seccion('versionado');
  paso('Automático', 'Regla de versionado', 'La versión debe subir, y subir la mayor si el cambio rompe');
  let salto = null;
  let textoVersion = '';
  let versionOk = false;
  if (!version) {
    textoVersion = 'info.version no tiene formato MAYOR.MENOR.CORRECCIÓN';
    motivos.push(textoVersion);
    falla(textoVersion);
  } else if (version !== versionArchivo) {
    textoVersion = `el archivo dice ${versionArchivo} y el contrato dice ${version}`;
    motivos.push(textoVersion);
    falla(textoVersion);
  } else if (vigente) {
    salto = tipoDeSalto(vigente, version);
    if (salto === 'igual' || salto === 'retroceso') {
      textoVersion = `${vigente} → ${version}: ${SALTO[salto]}. Toda propuesta debe subir la versión.`;
      motivos.push(`la versión no sube (${vigente} → ${version})`);
      falla(textoVersion);
    } else if (rompe.length && salto !== 'mayor') {
      textoVersion = `${vigente} → ${version} sube la ${SALTO[salto]}, pero el cambio rompe: debe ser ${parseInt(vigente, 10) + 1}.0.0`;
      motivos.push(`el cambio rompe y solo sube la ${SALTO[salto]} (${vigente} → ${version})`);
      falla(textoVersion);
    } else {
      textoVersion = `${vigente} → ${version}: ${SALTO[salto]}${rompe.length ? ', como corresponde a un cambio que rompe' : ''}`;
      versionOk = true;
      ok(textoVersion);
    }
  } else {
    textoVersion = `versión inicial ${version}`;
    versionOk = true;
    ok(textoVersion);
  }

  console.log = log;
  const aprobable = motivos.length === 0;
  const gates = {
    spectral: l.errores.length === 0,
    // Romper no es un error en sí: lo es romper sin subir la versión mayor
    oasdiff: rompe.length === 0 || salto === 'mayor',
    versionado: versionOk && !modificaAprobada,
  };
  console.log('');
  if (solo) {
    (gates[solo] ? ok : falla)(color.negrita(gates[solo] ? `${solo}: pasa` : `${solo}: no pasa`));
    return { api, version: version || versionArchivo, vigente, salto, aprobable, motivos, lint: l, cambios, rompe, textoVersion, versionOk, yaAprobada, gates };
  }
  if (aprobable) ok(color.negrita('Propuesta lista para la revisión de Gobierno de APIs'));
  else falla(color.negrita(`Propuesta rechazada: ${motivos.join('; ')}`));
  return { api, version: version || versionArchivo, vigente, salto, aprobable, motivos, lint: l, cambios, rompe, textoVersion, versionOk, yaAprobada, gates };
}

/** Resumen de un solo chequeo (--solo), para la página del job. */
function reporteSolo(resultados, solo) {
  const nombre = { spectral: 'Contrato mínimo (Spectral)', oasdiff: 'Cambios que rompen (oasdiff)', versionado: 'Regla de versionado' }[solo];
  const partes = [`## ${nombre}`];
  if (resultados.length === 0) partes.push('Este pull request no agrega ni cambia contratos en `apis/`.');
  for (const r of resultados) {
    partes.push(`### ${r.gates[solo] ? '✅' : '❌'} ${r.api} ${r.version}`);
    if (solo === 'spectral') {
      partes.push(r.lint.errores.length
        ? tablaMd(r.lint.errores.map((e) => [e.code, e.message, e.path.join('.')]), ['Regla', 'Mensaje', 'Dónde'])
        : `Sin errores${r.lint.advertencias.length ? ` (${r.lint.advertencias.length} advertencias)` : ''}.`);
    } else if (solo === 'oasdiff') {
      if (!r.vigente) partes.push('Primera versión: no hay con qué comparar.');
      else {
        partes.push(`${r.cambios.length} cambio(s) contra ${r.vigente}; ${r.rompe.length ? `${r.rompe.length} rompen` : 'ninguno rompe'}${r.rompe.length && r.salto === 'mayor' ? ', y la propuesta sube la versión mayor' : ''}.`);
        if (r.cambios.length) partes.push(tablaMd(r.cambios.map((c) => [ICONO[NIVEL[c.level]], `${c.operation || ''} ${c.path || ''}`.trim(), c.text]), ['Efecto', 'Operación', 'Cambio']));
      }
    } else {
      partes.push(r.textoVersion);
    }
  }
  return partes.join('\n\n');
}

function reporteMd(resultados) {
  const partes = ['<!-- chequeo-contratos -->', '## Chequeo automático del contrato'];
  if (resultados.length === 0) {
    partes.push('Este pull request no agrega ni cambia contratos en `apis/`.');
    return partes.join('\n\n');
  }
  for (const r of resultados) {
    partes.push(`### ${r.aprobable ? '✅' : '❌'} ${r.api} ${r.version}`);
    partes.push(r.aprobable
      ? `**Lista para la revisión de Gobierno de APIs.** Al aprobar el despliegue al ambiente \`gobierno-apis\` y hacer merge, se publica la versión ${r.version}.`
      : `**Rechazada:** ${r.motivos.join('; ')}. Corrige la propuesta y vuelve a hacer push.`);
    const filas = [
      ['Lint (Spectral)', r.lint.errores.length ? `❌ ${r.lint.errores.length} error(es)` : `✅ sin errores${r.lint.advertencias.length ? ` (${r.lint.advertencias.length} advertencias)` : ''}`],
      ['Cambios (oasdiff)', r.vigente ? `${r.cambios.length} cambio(s) contra ${r.vigente}; ${r.rompe.length ? `❌ ${r.rompe.length} rompen` : '✅ ninguno rompe'}` : 'primera versión'],
      ['Regla de versionado', `${r.versionOk ? '✅' : '❌'} ${r.textoVersion}`],
    ];
    partes.push(tablaMd(filas, ['Chequeo', 'Resultado']));
    if (r.lint.errores.length) {
      partes.push('**Errores de lint**\n\n' + tablaMd(r.lint.errores.map((e) => [e.code, e.message, e.path.join('.')]), ['Regla', 'Mensaje', 'Dónde']));
    }
    if (r.cambios.length) {
      partes.push(`**Cambios contra ${r.vigente}**\n\n` + tablaMd(
        r.cambios.map((c) => [ICONO[NIVEL[c.level]], `${c.operation || ''} ${c.path || ''}`.trim(), c.text]),
        ['Efecto', 'Operación', 'Cambio'],
      ));
    }
  }
  return partes.join('\n\n');
}

if (require.main === module) {
  correr(async () => {
    const args = leerArgs();
    if (!args.base) throw new Error('Uso: node scripts/verificar-contrato.js --base <copia de main> [--reporte r.md] apis/<api>/<versión>.yaml ...');
    const base = path.resolve(args.base);
    const reglas = path.resolve(args.reglas || '.spectral.yaml');
    const solo = typeof args.solo === 'string' ? args.solo : null;
    if (solo && !['spectral', 'oasdiff', 'versionado'].includes(solo)) throw new Error('--solo debe ser spectral, oasdiff o versionado');
    const resultados = [];
    for (const archivo of args._) resultados.push(await verificar(archivo, { base, reglas, solo }));
    if (args._.length === 0) info('Este pull request no cambia contratos en apis/');
    if (solo) {
      resumen(reporteSolo(resultados, solo));
      return resultados.every((r) => r.gates[solo]) ? 0 : 1;
    }
    const texto = reporteMd(resultados);
    if (args.reporte) fs.writeFileSync(path.resolve(args.reporte), texto + '\n', 'utf8');
    resumen(texto);
    return resultados.every((r) => r.aprobable) ? 0 : 1;
  });
}

module.exports = { verificar, reporteMd };
