'use strict';
// Guarda en el registro de versiones el resultado de una prueba de integración (componentes reales en QA).
// El control antes de desplegar en Producción exige que el build la haya pasado.
// Uso: node registrar-integracion.js --componente conciliacion-api --contra "pagos-api 1a2b3c4" \
//        --resultado success|failure [--ambiente qa] [--build <id>]
const registro = require('./lib/registro');
const { leerArgs, buildId, paso, ok, falla, correr } = require('./lib/util');

correr(async () => {
  const args = leerArgs();
  const { componente, contra } = args;
  if (!componente || !contra) throw new Error('Uso: node registrar-integracion.js --componente <c> --contra <otro> --resultado success|failure');
  const resultado = args.resultado === 'success' ? 'ok' : 'falla';
  const ambiente = args.ambiente || 'qa';
  const build = buildId(args);
  paso('Automático', 'Registro de versiones', `Prueba de integración de ${componente} ${build} con ${contra} en ${ambiente}`);
  registro.registrarIntegracion({ componente, build, contra, ambiente, resultado });
  (resultado === 'ok' ? ok : falla)(`Registrada: ${resultado}`);
  return 0;
});
