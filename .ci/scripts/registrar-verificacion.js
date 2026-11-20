'use strict';
// Guarda en el registro de versiones el resultado de la verificación de un build, con sus versiones.
//   Provider: verificación del provider (Karate), cobertura y cumplimiento.
//   Consumer: prueba de contrato contra el mock de su versión, y qué usa (desde contrato.json).
// Cada paso deja su resultado en el pipeline; este script los junta. Si alguno falló, registra "falla".
// Uso:
//   node registrar-verificacion.js --rol provider --componente pagos-api --api pagos-api --version 2.0.0 \
//        --pasos "Verificación del provider=success,Cobertura=failure" [--cobertura build/cobertura.json]
//   node registrar-verificacion.js --rol consumer --pasos "Prueba de contrato=success"   (lee contrato.json)
const fs = require('fs');
const path = require('path');
const registro = require('./lib/registro');
const { leerArgs, buildId, paso, ok, falla, tabla, color, leerJson, correr } = require('./lib/util');

correr(async () => {
  const args = leerArgs();
  const rol = args.rol || 'provider';
  const build = buildId(args);
  let { componente, api, version } = args;
  let decl = null;
  if (rol === 'consumer') {
    decl = JSON.parse(fs.readFileSync('contrato.json', 'utf8'));
    componente = componente || decl.consumidor;
    api = api || decl.api;
    version = version || decl.versionContrato;
  }
  if (!componente || !api || !version) throw new Error('Faltan --componente, --api o --version');

  // "Nombre=success,Otro=failure": el resultado (outcome) de cada paso en GitHub Actions
  const pasos = String(args.pasos || '').split(',').filter(Boolean).map((p) => {
    const [nombre, estado] = p.split('=');
    return { nombre: nombre.trim(), estado: (estado || '').trim() || 'skipped' };
  });
  const motivos = pasos.filter((p) => p.estado !== 'success').map((p) => `${p.nombre}: ${p.estado === 'failure' ? 'falló' : 'no corrió'}`);
  const detalle = { pasos };
  const cob = args.cobertura ? leerJson(path.resolve(args.cobertura), null) : null;
  if (cob) detalle.cobertura = cob;
  const cum = args.cumplimiento ? leerJson(path.resolve(args.cumplimiento), null) : null;
  if (cum) detalle.cumplimientoMicrocks = cum.resultado;
  if (motivos.length) detalle.motivos = motivos;
  const resultado = motivos.length ? 'falla' : 'ok';

  paso('Automático', 'Registro de versiones', 'Guarda el resultado con la versión del contrato, el build y la ejecución');
  registro.registrarVerificacion({ componente, rol, api, build, versionContrato: version, resultado, detalle });
  if (rol === 'consumer' && resultado === 'ok') {
    registro.registrarUso({ consumidor: componente, api, build, versionContrato: version, operaciones: decl.operaciones, campos: decl.campos });
  }
  tabla([[componente, rol, build, `${api} ${version}`, resultado === 'ok' ? color.verde('ok') : color.rojo('falla')]],
    ['Componente', 'Papel', 'Build', 'Contrato', 'Resultado']);
  (resultado === 'ok' ? ok : falla)(resultado === 'ok' ? 'Registrado' : `Registrado como falla: ${motivos.join('; ')}`);
  return 0;
});
