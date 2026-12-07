# Registro de versiones

Lo escriben los pipelines (no se edita a mano). Lo lee el control antes de desplegar (can-i-deploy).

## Qué hay en QA

| Componente | Papel | Build | Contrato | Fecha | Ejecución |
| --- | --- | --- | --- | --- | --- |
| pagos-api | provider | 1280d62 | implementa pagos-api 2.0.0 | 2026-12-04T04:44:31Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/47268667387) |
| conciliacion-api | consumer | f4f88e8 | probó contra pagos-api 2.0.0 | 2026-12-07T21:27:12Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47922892402) |
| portal-pagos | consumer | 1e9c214 | probó contra pagos-api 2.0.0 | 2026-12-07T20:44:45Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/47914849925) |

## Qué hay en Producción

_Sin registros._

## Contratos aprobados

| Contrato | Salto | Etiqueta | Aprobó | Fecha |
| --- | --- | --- | --- | --- |
| pagos-api 2.0.0 | inicial | pagos-api-v2.0.0 | heliam2 | 2026-12-01T20:52:17Z |

## Mocks publicados

| Contrato | Herramienta | Operaciones | Fecha |
| --- | --- | --- | --- |
| pagos-api 2.0.0 | Microcks | GET /pagos, POST /pagos, GET /pagos/{id} | 2026-12-01T20:52:19Z |

## Qué usa cada consumer

| Consumer | Build | Contrato | Operaciones | Fecha |
| --- | --- | --- | --- | --- |
| conciliacion-api | d73f2a8 | pagos-api 2.0.0 | obtenerPago, listarPagos | 2026-12-01T21:27:29Z |
| portal-pagos | febb217 | pagos-api 2.0.0 | obtenerPago, listarPagos, crearPago | 2026-12-01T21:35:45Z |
| portal-pagos | 7805c7f | pagos-api 2.0.0 | obtenerPago, listarPagos, crearPago | 2026-12-01T21:54:38Z |
| conciliacion-api | c6eec3c | pagos-api 2.0.0 | obtenerPago, listarPagos | 2026-12-02T03:42:56Z |
| portal-pagos | 81c560a | pagos-api 2.0.0 | obtenerPago, listarPagos, crearPago | 2026-12-02T03:43:10Z |
| portal-pagos | 3a8fde3 | pagos-api 2.0.0 | obtenerPago, listarPagos, crearPago | 2026-12-02T04:21:06Z |
| conciliacion-api | 5709432 | pagos-api 2.0.0 | obtenerPago, listarPagos | 2026-12-02T04:21:20Z |
| conciliacion-api | f88708b | pagos-api 2.0.0 | obtenerPago, listarPagos | 2026-12-04T04:41:45Z |
| conciliacion-api | f924f6c | pagos-api 2.0.0 | obtenerPago, listarPagos | 2026-12-07T20:43:16Z |
| portal-pagos | 1e9c214 | pagos-api 2.0.0 | obtenerPago, listarPagos, crearPago | 2026-12-07T20:44:15Z |
| conciliacion-api | f63c010 | pagos-api 2.0.0 | obtenerPago, listarPagos | 2026-12-07T21:21:23Z |
| conciliacion-api | f4f88e8 | pagos-api 2.0.0 | obtenerPago, listarPagos | 2026-12-07T21:26:11Z |
| portal-pagos | 640b3e9 | pagos-api 2.0.0 | obtenerPago, listarPagos, crearPago | 2026-12-07T21:52:34Z |
| portal-pagos | cee4086 | pagos-api 2.0.0 | obtenerPago, listarPagos, crearPago | 2026-12-07T21:55:12Z |

## Últimas verificaciones

|  | Componente | Papel | Build | Contrato | Motivo | Fecha | Ejecución |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ✅ | portal-pagos | consumer | cee4086 | pagos-api 2.0.0 |  | 2026-12-07T21:55:11Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/47927983422) |
| ✅ | portal-pagos | consumer | 640b3e9 | pagos-api 2.0.0 |  | 2026-12-07T21:52:33Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/47927554584) |
| ✅ | conciliacion-api | consumer | f4f88e8 | pagos-api 2.0.0 |  | 2026-12-07T21:26:10Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47922560813) |
| ✅ | conciliacion-api | consumer | f63c010 | pagos-api 2.0.0 |  | 2026-12-07T21:21:21Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47921639958) |
| ❌ | conciliacion-api | consumer | 6ab0a71 | pagos-api 2.0.0 | Prueba de contrato del consumer: falló | 2026-12-07T21:11:51Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47919861674) |
| ❌ | conciliacion-api | consumer | 56fd5e9 | pagos-api 2.0.0 | Pruebas unitarias: falló; Pruebas de componente: no corrió; Prueba de contrato del consumer: no corrió | 2026-12-07T21:08:29Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47919330882) |
| ❌ | portal-pagos | consumer | facece4 | pagos-api 2.0.0 | Prueba de contrato del consumer: falló | 2026-12-07T21:02:08Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/47917933670) |
| ✅ | portal-pagos | consumer | 1e9c214 | pagos-api 2.0.0 |  | 2026-12-07T20:44:13Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/47914433437) |
| ✅ | conciliacion-api | consumer | f924f6c | pagos-api 2.0.0 |  | 2026-12-07T20:43:15Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47914422025) |
| ❌ | conciliacion-api | consumer | 60cc509 | pagos-api 2.0.0 | Prueba de contrato del consumer: falló | 2026-12-04T17:40:42Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47389278430) |
| ❌ | pagos-api | provider | f2f5f78 | pagos-api 2.0.0 | Verificación del provider: falló | 2026-12-04T17:19:12Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/47385224848) |
| ❌ | portal-pagos | consumer | 74e3e7c | pagos-api 2.0.0 | Prueba de contrato del consumer: falló | 2026-12-04T05:43:18Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/47275770872) |
| ❌ | pagos-api | provider | ee22dd3 | pagos-api 2.0.0 | Verificación del provider: falló | 2026-12-04T05:31:21Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/47274092833) |
| ❌ | conciliacion-api | consumer | 1cc3503 | pagos-api 2.0.0 | Prueba de contrato del consumer: falló | 2026-12-04T05:20:19Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47272941005) |
| ✅ | pagos-api | provider | 1280d62 | pagos-api 2.0.0 |  | 2026-12-04T04:43:27Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/47268240619) |

## Últimas pruebas de integración

|  | Componente | Build | Con | Ambiente | Fecha | Ejecución |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | conciliacion-api | f4f88e8 | pagos-api 1280d62 | qa | 2026-12-07T21:28:16Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47922892402) |
| ✅ | portal-pagos | 1e9c214 | pagos-api 1280d62 | qa | 2026-12-07T20:45:57Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/47914849925) |
| ✅ | conciliacion-api | f924f6c | pagos-api 1280d62 | qa | 2026-12-07T20:45:31Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47914677987) |
| ✅ | pagos-api | 1280d62 | conciliacion-api f88708b | qa | 2026-12-04T04:45:43Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/47268667387) |
| ✅ | pagos-api | 1280d62 | portal-pagos 3a8fde3 | qa | 2026-12-04T04:45:35Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/47268667387) |
| ✅ | conciliacion-api | f88708b | pagos-api 64fe90b | qa | 2026-12-04T04:43:51Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47268462316) |
| ✅ | portal-pagos | 3a8fde3 | pagos-api 64fe90b | qa | 2026-12-02T04:51:20Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46809242120) |
| ✅ | pagos-api | 64fe90b | conciliacion-api 5709432 | qa | 2026-12-02T04:24:43Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/46809479507) |
| ✅ | pagos-api | 64fe90b | portal-pagos 3a8fde3 | qa | 2026-12-02T04:24:37Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/46809479507) |
| ✅ | conciliacion-api | 5709432 | pagos-api 0b1958c | qa | 2026-12-02T04:23:09Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/46809267169) |
| ✅ | pagos-api | 0b1958c | conciliacion-api c6eec3c | qa | 2026-12-02T03:47:04Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/46804811757) |
| ✅ | pagos-api | 0b1958c | portal-pagos 81c560a | qa | 2026-12-02T03:46:58Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/46804811757) |
| ✅ | portal-pagos | 81c560a | pagos-api 3067a0e | qa | 2026-12-02T03:45:08Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46804638922) |
| ✅ | conciliacion-api | c6eec3c | pagos-api 3067a0e | qa | 2026-12-02T03:44:57Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/46804606997) |
| ✅ | portal-pagos | 7805c7f | pagos-api 3067a0e | qa | 2026-12-01T21:56:06Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46753915067) |

## Últimos controles antes de desplegar

|  | Componente | Build | Ambiente | Resultado | Fecha | Ejecución |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | conciliacion-api | f4f88e8 | qa | puede | 2026-12-07T21:27:10Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47922892402) |
| ✅ | portal-pagos | 1e9c214 | qa | puede | 2026-12-07T20:44:42Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/47914849925) |
| ✅ | conciliacion-api | f924f6c | qa | puede | 2026-12-07T20:44:23Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47914677987) |
| ✅ | pagos-api | 1280d62 | qa | puede | 2026-12-04T04:44:29Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/47268667387) |
| ✅ | conciliacion-api | f88708b | qa | puede | 2026-12-04T04:42:43Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/47268462316) |
| ✅ | pagos-api | 64fe90b | qa | puede | 2026-12-02T04:23:46Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/46809479507) |
| ✅ | conciliacion-api | 5709432 | qa | puede | 2026-12-02T04:22:08Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/46809267169) |
| ✅ | portal-pagos | 3a8fde3 | qa | puede | 2026-12-02T04:21:44Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46809242120) |
| ✅ | pagos-api | 0b1958c | qa | puede | 2026-12-02T03:45:26Z | [ver](https://github.com/demos-personales-heliam/pagos-api/actions/runs/46804811757) |
| ✅ | conciliacion-api | c6eec3c | qa | puede | 2026-12-02T03:43:50Z | [ver](https://github.com/demos-personales-heliam/conciliacion-api/actions/runs/46804606997) |
| ✅ | portal-pagos | 81c560a | qa | puede | 2026-12-02T03:43:45Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46804638922) |
| ✅ | portal-pagos | 7805c7f | qa | puede | 2026-12-01T21:54:54Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46753915067) |
| ❌ | portal-pagos | 7805c7f | produccion | no puede | 2026-12-01T21:51:01Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46751973704) |
| ✅ | portal-pagos | 7805c7f | qa | puede | 2026-12-01T21:45:28Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46751973704) |
| ✅ | portal-pagos | febb217 | qa | puede | 2026-12-01T21:36:04Z | [ver](https://github.com/demos-personales-heliam/portal-pagos/actions/runs/46750439190) |

