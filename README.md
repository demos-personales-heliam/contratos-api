# contratos-api

Repositorio de contratos de la demo de contract testing. Lo que está en `main` es lo aprobado por Gobierno de APIs.

| Carpeta o rama | Qué hay |
| --- | --- |
| `apis/<api>/<versión>.yaml` | Contratos OpenAPI aprobados, uno por versión. Una versión aprobada no se modifica: los cambios van en una versión nueva |
| `.spectral.yaml` | Contrato mínimo del banco: lo que Spectral exige a cada propuesta |
| `.ci/` | Herramientas del pipeline (las mantiene Plataforma): chequeo de contratos, Microcks, cobertura, registro de versiones y can-i-deploy. Los pipelines de los otros repositorios las usan desde aquí |
| rama `registro` | Registro de versiones: `registro.json` (lo leen los pipelines) y `REGISTRO.md` (para leerlo en GitHub). No se edita a mano |
| ramas `propuesta/*` | Propuestas de contrato para la demo |

## Pipeline del contrato (`.github/workflows/pipeline.yml`)

| Cuándo | Job | Qué hace | Herramientas |
| --- | --- | --- | --- |
| Pull request | 1. Chequeo del contrato | Contrato mínimo, cambios contra la versión vigente y regla de versionado. Deja el reporte como comentario en el pull request | Spectral, oasdiff |
| Pull request | 2. Aprobación de Gobierno de APIs | Espera la aprobación en el ambiente `gobierno-apis` | Ambientes de GitHub |
| Merge a main | 3. Publicación del contrato | Etiqueta la versión (`pagos-api-v2.1.0`), publica su mock en Microcks y la registra | Git, Microcks, registro |

Con `main` protegida, los jobs 1 y 2 son chequeos obligatorios: no entra una propuesta que no pasó el chequeo o que
Gobierno no aprobó.

## Propuestas para la demo

| Rama | Qué cambia | Resultado esperado |
| --- | --- | --- |
| `propuesta/2.1.0` | Campo opcional `canal` en Pago y CrearPago | Pasa: oasdiff sin cambios que rompen, versión menor |
| `propuesta/2.1.0-rompe` | Renombra `monto` a `importe` y lo publica como 2.1.0 | Falla: oasdiff marca 3 cambios que rompen y la regla exige 3.0.0 |
| `propuesta/2.1.0-incompleta` | Agrega `canal` sin descripción y deja la respuesta 422 sin ejemplo | Falla: Spectral (contrato mínimo) |

## Casuísticas del mock de pagos-api 2.0.0

Cada respuesta trae un ejemplo y Microcks responde según la petición:

| Operación | Petición | Respuesta del mock |
| --- | --- | --- |
| obtenerPago | `GET /pagos/pag-001` | 200, pago aprobado |
| obtenerPago | `GET /pagos/pag-999` | 404, PAGO_NO_ENCONTRADO |
| listarPagos | `GET /pagos?estado=APROBADO` | 200, un pago |
| listarPagos | `GET /pagos?estado=RECHAZADO` | 200, lista vacía |
| crearPago | `POST /pagos` con monto 50000 | 201, pago pendiente |
| crearPago | `POST /pagos` con monto -10 | 400, MONTO_INVALIDO |
| crearPago | `POST /pagos` con monto 9999999 | 422, FONDOS_INSUFICIENTES |

Las peticiones POST se despachan por el monto con la extensión `x-microcks-operation` (reglas JSON_BODY), que va en
el mismo contrato: la escribe el QE del provider junto con los ejemplos.
