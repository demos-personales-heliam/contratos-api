'use strict';
// Control antes de desplegar (can-i-deploy) y registro del despliegue.
//   Consumer: su verificación pasó, y el provider desplegado en el ambiente implementa una versión compatible
//             con la que el consumer probó (misma versión mayor, igual o posterior).
//   Provider: su verificación pasó, y cada consumer desplegado en el ambiente probó contra una versión
//             compatible con la que el provider implementa.
//   Producción: además, el mismo build tiene que estar en QA (se promueve, no se salta ambientes) y haber pasado
//               ahí la prueba de integración con los componentes reales.
// Si pasa, registra qué build y qué contrato quedan en el ambiente. En la demo el despliegue es ese registro;
// en el banco aquí va el despliegue real.
// Uso: node scripts/desplegar.js --componente <nombre> --ambiente qa|produccion [--build <id>] [--solo-control]
const registro = require('./lib/registro');
const {
  config, buildId, titulo, paso, ok, falla, aviso, tabla, tablaMd, resumen, color, esCompatible, leerArgs, correr,
} = require('./lib/util');

function evaluar(r, componente, ambiente, build) {
  const v = registro.ultimaVerificacion(r, componente, build);
  const chequeos = [];
  const agregar = (okk, que, detalle) => chequeos.push({ ok: okk, que, detalle });
  if (!v) {
    agregar(false, 'Verificación del build', `no hay verificaciones de ${componente} build ${build}`);
    return { componente, ambiente, build, puede: false, chequeos };
  }
  agregar(v.resultado === 'ok', `Verificación del build ${v.build}`,
    v.resultado === 'ok' ? `pasó contra ${v.api} ${v.versionContrato}` : `falló (${((v.detalle || {}).motivos || ['ver pipeline']).join('; ')})`);

  if (ambiente !== 'qa') {
    const enQa = (r.despliegues.qa || {})[componente];
    agregar(!!enQa && enQa.build === v.build, 'Promoción desde QA',
      enQa ? (enQa.build === v.build ? `el build ${v.build} está en QA` : `en QA está el build ${enQa.build}, no el ${v.build}`) : `${componente} no está en QA`);
    const integ = r.integraciones.filter((i) => i.componente === componente && i.build === v.build && i.ambiente === 'qa');
    const ultimaPorContra = new Map();
    for (const i of integ) ultimaPorContra.set(i.contra, i);
    const fallidas = [...ultimaPorContra.values()].filter((i) => i.resultado !== 'ok');
    if (ultimaPorContra.size === 0) {
      agregar(v.rol === 'provider', 'Prueba de integración en QA',
        v.rol === 'provider' ? 'no había consumers en QA con qué integrar' : `el build ${v.build} no tiene prueba de integración en QA`);
    } else {
      agregar(fallidas.length === 0, 'Prueba de integración en QA', fallidas.length
        ? `falló con ${fallidas.map((i) => i.contra).join(', ')}`
        : `pasó con ${[...ultimaPorContra.keys()].join(', ')}`);
    }
  }

  const desplegados = r.despliegues[ambiente] || {};
  if (v.rol === 'consumer') {
    const prov = desplegados[v.api];
    if (!prov) agregar(false, `Provider ${v.api} en ${ambiente}`, `no hay ningún ${v.api} desplegado en ${ambiente}`);
    else {
      const c = esCompatible(v.versionContrato, prov.versionContrato);
      agregar(c.ok, `Provider ${v.api} en ${ambiente}`,
        `build ${prov.build} implementa ${prov.versionContrato}; ${componente} probó contra ${v.versionContrato}: ${c.ok ? 'compatible' : c.motivo}`);
    }
  } else {
    const consumidores = Object.entries(desplegados).filter(([n, d]) => d.rol === 'consumer' && d.api === v.api && n !== componente);
    if (consumidores.length === 0) agregar(true, `Consumers en ${ambiente}`, 'no hay consumers desplegados que dependan de esta API');
    for (const [n, d] of consumidores) {
      const c = esCompatible(d.versionContrato, v.versionContrato);
      agregar(c.ok, `Consumer ${n} en ${ambiente}`,
        `build ${d.build} probó contra ${d.versionContrato}; el nuevo provider implementa ${v.versionContrato}: ${c.ok ? 'compatible' : c.motivo}`);
    }
  }
  return { componente, rol: v.rol, ambiente, build: v.build, versionContrato: v.versionContrato, api: v.api, puede: chequeos.every((x) => x.ok), chequeos };
}

correr(async () => {
  const args = leerArgs();
  const cfg = config(args);
  const componente = args.componente;
  const ambiente = args.ambiente || 'qa';
  const build = buildId(args);
  if (!componente) throw new Error('Uso: node scripts/desplegar.js --componente <nombre> --ambiente qa|produccion [--build <id>]');

  titulo(`can-i-deploy · ${componente} build ${build} → ${ambiente}`);
  paso('Automático', 'can-i-deploy', 'Compara la versión probada con lo que está desplegado en el ambiente');
  const e = evaluar(registro.cargar(), componente, ambiente, build);
  tabla(e.chequeos.map((c) => [c.ok ? color.verde('sí') : color.rojo('no'), c.que, c.detalle]), ['¿Pasa?', 'Chequeo', 'Detalle']);
  registro.registrarControl({ componente, build, ambiente, versionContrato: e.versionContrato || null, resultado: e.puede ? 'puede' : 'no puede', chequeos: e.chequeos });
  const tablaChequeos = tablaMd(e.chequeos.map((c) => [c.ok ? '✅' : '❌', c.que, c.detalle]), ['Pasa', 'Chequeo', 'Detalle']);

  console.log('');
  const avisar = !e.puede && cfg.modoControl === 'avisar';
  if (!e.puede && !avisar) {
    falla(color.negrita(`No se puede desplegar ${componente} build ${build} en ${ambiente}`));
    resumen(`## ❌ can-i-deploy: ${componente} ${build} no se despliega en ${ambiente}\n\n${tablaChequeos}`);
    return 1;
  }
  if (avisar) aviso('Modo piloto (CT_MODO_CONTROL = avisar): se despliega igual y queda registrada la advertencia.');
  else ok(color.negrita(`Se puede desplegar ${componente} build ${build} en ${ambiente}`));
  if (args['solo-control']) return 0;

  paso('Automático', 'Registro de versiones', `Registra el despliegue en ${ambiente}`);
  const v = registro.ultimaVerificacion(registro.cargar(), componente, build);
  registro.registrarDespliegue(ambiente, componente, { rol: e.rol, api: e.api, build: e.build, versionContrato: e.versionContrato, commit: v && v.commit, repo: v && v.repo });
  const r = registro.cargar();
  const filas = Object.entries(r.despliegues[ambiente]).map(([n, d]) => [n, d.rol, d.build, d.versionContrato]);
  tabla(filas, ['Componente', 'Papel', 'Build', 'Contrato']);
  ok(`${componente} build ${e.build} desplegado en ${ambiente}`);
  resumen(`## ✅ ${componente} ${build} desplegado en ${ambiente}\n\n${tablaChequeos}\n\n**Qué queda en ${ambiente}**\n\n${tablaMd(filas, ['Componente', 'Papel', 'Build', 'Contrato'])}`);
  return 0;
});
