'use strict';
// Provider: la API levantada declara en el header X-Contract-Version la misma versión que su build.
// Uso: node header-version.js --url http://localhost:8080/pagos/pag-001 --version 2.0.0
const { leerArgs, paso, ok, falla, resumen, correr } = require('./lib/util');

correr(async () => {
  const { url, version } = leerArgs();
  if (!url || !version) throw new Error('Uso: node header-version.js --url <url> --version <versión>');
  paso('Automático', 'Pipeline', 'La API declara la versión del contrato que implementa (header X-Contract-Version)');
  const r = await fetch(url);
  const declarada = r.headers.get('x-contract-version');
  if (declarada === version) {
    ok(`X-Contract-Version: ${declarada}`);
    resumen(`✅ La API declara \`X-Contract-Version: ${declarada}\``);
    return 0;
  }
  falla(`X-Contract-Version: ${declarada || '(ausente)'}; se esperaba ${version}`);
  resumen(`❌ La API declara \`X-Contract-Version: ${declarada || 'ausente'}\`; el build declara ${version}`);
  return 1;
});
