# barris

La app de los barrios de Palma. Nace de una copia de [pobles](https://github.com/fernandoPalaciosGit/pobles) (f2acb08). El mapa ya es el de las 36 barriadas; la consulta ya pregunta por barriadas; las 36 barriadas tienen presentación y visitas en los seis idiomas. Todavía no se indexa (`noindex` en `index.html`).

Mapa en relieve de Palma que se recorre barrio a barrio, hasta sus calles. React, TypeScript, three.js y Vite, con un Worker de Cloudflare que pregunta a Claude.

## Desarrollo

Requiere Node 24 y pnpm 10.

```sh
pnpm install
pnpm build && pnpm api   # Worker en :8787
pnpm dev                 # web en :5173, usa el Worker para /api
pnpm test && pnpm lint && pnpm build
```

Para probar las consultas, copia `.dev.vars.example` como `.dev.vars`. Viene con respuestas grabadas, que no gastan; para preguntar de verdad, quita `CLAUDE` y rellena la clave y el código.

## Dónde está cada cosa

- `src/mapa/`: el mapa. `camara.ts` (geometría) y `Navegador.ts` (gestos) no dependen de React ni de three. `Guia.ts` decide cuándo y qué pueblo toca el dedo flotante que enseña a usar el mapa. `Maqueta.ts` mueve las piezas y `materiales.ts` las pinta.
- `src/mapa/Lienzo3D.tsx`: el lienzo de React Three Fiber, sin su `<Canvas>`, que obliga a descargar three entero. Si la escena usa una etiqueta nueva (`<mesh>`…), hay que registrarla ahí.
- `src/mapa/relieve.ts`: lee `piezas.bin` en un hilo aparte (`relieve.worker.ts`); `piezas.ts` monta con eso las piezas de three.
- `src/mapa/Sombra.ts`: la sombra del pueblo levantado, que además flota unos segundos y se para (`VAIVEN` en `Maqueta.ts`).
- `paquetes/textos/`: lo que se cuenta de cada pueblo, en todos los idiomas. Es un paquete aparte (`@pobles/textos`) que no sabe nada de la app; tiene su propio README.
- `src/pueblos/`: catálogo de las 36 barriadas, el aeropuerto y el puerto (`pueblos.ts` y `pueblos.json`). Estos dos también se eligen, pero no son barrios.
- `src/mapa/Oleaje.ts`: el paso del oleaje, que pinta `materialMar`. Va a 20 fotogramas por segundo, se calma si nadie toca el mapa y se apaga en los móviles que no pueden con él.
- `src/nucleos/`: las zonas estadísticas de cada barriada, en `datos/<código>.json`. Se bajan al elegirla y las pinta `src/mapa/Nucleos.ts`.
- `src/visitas/`: junta los textos de un pueblo en el idioma elegido (`useFicha.ts`) y ordena sus visitas según la salida.
- `src/panel/`: panel del pueblo, que se abre con las visitas; las preguntas sobre la salida, que las ordenan y se recogen en etiquetas (`Preguntas.tsx`); brújula y resultados.
- `src/idiomas/`: el idioma elegido y las frases de la app. `es.ts` es el original y `ca.ts` y las demás, sus traducciones: si falta una, no compila. Las palabras que cambian con un número pasan por `enPlural`.
- `src/leyendas/`: las figuras del mar. Se empieza con dos, y con cada una que se descubre asoma otra. Todas responden a un toque. `leyendas.ts` dice cuáles, dónde, de qué tamaño y con qué gesto propio; `gestos.ts` lee el dedo; los textos y sus fuentes están en `@pobles/textos/leyendas`.
- `src/areas/`: los distritos, que salen al alejar el mapa entre los nombres de siempre y «sa Roqueta». `areas.ts` dice qué hay en cada uno y a qué distancia se ven (`nitidezPueblos`, `fuerzaAreas`); `Areas.tsx` pone los nombres y el pergamino. Dos barriadas caen en dos distritos: `PARTIDAS` dice por qué zona se cortan. Los lindes entre distritos son las `fronteras` de `relieve.ts`; se ven siempre, con una orla de color que mide `orla.ts` al abrir y pinta `materialPieza`. `vecinos.ts` busca sitio, a media altura y de cerca, para el nombre de los dos distritos que separa cada límite; al tocarlo, el mapa se aleja hasta él. los textos y sus fuentes están en `@pobles/textos/areas`.
- Los valores de los filtros («Con mis padres»…) son claves: se guardan en los móviles y en D1. No se traducen; lo que se lee está en `opciones`.
- `src/buscador/`: encuentra un pueblo por su nombre, también en castellano o con erratas. Los nombres en castellano están en `parecidos.ts`.
- `src/enlace.ts`: `/?ver=son-armadans` abre la app con esa barriada ya elegida. Lo usan los enlaces de fuera: si cambia, dejan de llevar a su sitio.
- `src/compartir/`: la pegatina de la esquina, que se despega y enseña el QR para compartir la app. Es la misma que en parada, com-estam y mi-rueda: un arreglo hay que llevarlo a todas. De cada app son solo `qr.ts`, los textos y los colores.
- `src/sin-conexion/` y `public/sw.js`: la copia para usar la app sin red. Solo se instala en los móviles que la piden, con red manda siempre el servidor y `/api/` nunca pasa por ella. `scripts/lista-sin-conexion.ts` apunta al compilar todo lo que hay en `dist/`, así que lo nuevo entra solo.
- `src/consulta/`: lectura de la respuesta. `protocolo.ts` es el contrato con el Worker y `avisos.ts`, lo que se dice cuando algo la impide.
- `src/fallos/`: qué pasa cuando algo falla. `Cortafuegos.tsx` aísla cada parte de la pantalla, `reintentar.ts` repite descargas y `registro.ts` manda los fallos al Worker (`worker/fallos.ts`).
- `src/memoria.ts`: único acceso a `localStorage`, que el navegador puede negar.
- `worker/buscador.ts`: el objeto (Durable Object) donde corre cada búsqueda, uno por petición distinta. Sigue aunque el móvil se vaya, y quien pide lo mismo se engancha a ella.
- `worker/prompt.ts`: el prompt. Si cambia el formato, cambia también `enPropuestas` y `trocear`.
- `worker/almacen.ts`: todo el SQL. `migrations/` tiene el esquema; una migración ya aplicada no se edita, se añade otra. La base guarda el identificador de la barriada (`idDe`), no su nombre. En `consultas`, `motivo` dice por qué se cortó una (`base`: falló al guardar) y `dudosos`, cuántos hallazgos se guardaron sin enseñarse.
- `worker/comprobar.ts`: separa los hallazgos de la respuesta y pide a Haiku que los clasifique y compruebe. Antes de eso ya están guardados (`apuntar`), ocultos. Se publican todos menos los que tienen un problema (`NO_PUBLICABLE`: portal o patio privado, nido, cueva, persona viva, o que esté en otra barriada). Si la comprobación falla, o una respuesta pagada no llegó a guardarse, `acabarPendientes` lo termina cada 5 minutos.
- `worker/revisar.ts`: lo que tiene reparos se revisa otra vez, esté publicado o no. Haiku abre las páginas citadas y quita lo que no respaldan ni ellas ni los fragmentos que se copiaron al buscar. Si queda historia y se ha abierto al menos una página de las que cita, o cita dos sitios distintos (el nomenclátor, el callejero y GBIF no cuentan), ese texto sustituye al de antes y queda publicado. Si no, sigue como estaba. Corre con la misma tarea que las traducciones, un hallazgo por pasada.
- `src/visitas/Quitar.tsx`: quita un hallazgo para todos. En la base queda con `quitado = 1`: no se vuelve a proponer, y para recuperarlo basta ponerlo a 0 en D1.
- `worker/traducir.ts`: traduce los hallazgos publicados a las demás lenguas, cuando ya no les queda revisión pendiente. Corre cada 5 minutos (`triggers` en `wrangler.jsonc`), hasta dos hallazgos por pasada, y no guarda una traducción que haya tocado etiquetas, citas, barrios o coordenadas.
- `src/visitas/hallados.ts`: junta en la lista de un pueblo las visitas fijas y los hallazgos.
- `worker/grabado.ts`: respuestas de muestra para local y vistas previas.
- `worker/visitas.json`: títulos de las visitas fijas, para que Claude no las repita. Lo escribe `pnpm test -u`.
- `worker/pistas.ts`: herramientas que Claude puede consultar: nombres de calles y parajes (callejero y nomenclátor NGIB, del Govern de les Illes Balears, CC BY) y especies (GBIF). Solo devuelven lo que cae dentro del contorno de la barriada (`zona.ts`).
- `src/mapa/teselas.ts` y `Detalle.ts`: el dibujo que aparece al acercarse. El primero elige qué teselas hacen falta y el segundo las pasa a la gráfica. Todo lo que se ve tiene que caber en los huecos: si no, el mapa parpadea al arrastrar, y hay una prueba que lo vigila.
- `scripts/palma/`: contornos de las barriadas y las zonas, y `celdas.py`, que junta calles, edificios y árboles en `public/mapa/celdas/` (los datos de origen se bajan con `datos/`).
- `src/mapa/Ciudad.ts`: carga las celdas cercanas y levanta edificios y árboles (`levantar.ts`). `dibujo.ts` pinta el suelo: lo usan las teselas al generarse y el móvil de cerca, en `suelo.worker.ts`.
- `src/calles/`: los nombres de las calles. `calles.ts` decide cuáles caben (`ASOMAN`: desde qué distancia, según su importancia) y en qué calle se está; `Calles.tsx` los escribe. Salen de `public/mapa/calles.bin`, que prepara `scripts/palma/calles.py`. Es un solo archivo para toda la ciudad a propósito: así, bajarlo no dice por dónde anda quien lo pide.
- `scripts/traer-limites.mjs`: aligera los límites de las barriadas.
- `scripts/generar-teselas.mjs`: dibuja las teselas y la hoja de fondo. Va después de `celdas.py`.
- `scripts/generar-mapa.mjs`: genera el relieve, la costa, la distancia a los lindes (`lindes.webp`, para la sombra de las juntas) y `pueblos.json` (`pnpm geo`). Solo hace falta si cambian los datos de origen.
- `scripts/traer-nucleos.mjs`: apoya las zonas en el relieve. Va después de `generar-mapa.mjs`.
- `scripts/generar-icono.mjs`: dibuja el icono de la app, que también sale al compartir (`pnpm icono`).
- `scripts/generar-figuras.mjs`: dibuja las figuras del mar (`src/leyendas/dibujos/`).
- `src/entrada.ts`: texto que va en el HTML para buscadores. Lo que ven buscadores y WhatsApp está en `index.html`, `robots.txt`, `sitemap.xml` y `llms.txt`; nada de eso menciona la búsqueda.

## Coste y seguridad

- La clave de la API vive solo en el Worker. El navegador nunca la ve.
- A la consulta se llega por la entrada del final de las visitas, que pide la palabra de paso. Quitar un hallazgo también. Se escribe una sola vez, en cualquiera de los dos sitios, y ese navegador la recuerda (`src/palabra.ts`) hasta que deje de valer. La protegen la palabra de paso y el tope de 5 consultas por minuto, en el Worker.
- El Worker solo acepta barriadas y opciones conocidas, y durante 12 horas (`HORAS_PARA_RECUPERAR`) devuelve desde D1 la misma respuesta a la misma petición, sin gastar.
- Si el móvil pierde la conexión o cierra la página, la búsqueda sigue y la app se vuelve a enganchar con `recuperar: true`, que nunca empieza otra y por eso no pide la palabra. Publicar una versión nueva a mitad sí puede cortarla.
- Lo publicado y vigente lo lee cualquiera, sin palabra y con la firma de quien buscó si la puso, en `GET /api/hallazgos?pueblo=…&idioma=…`. No pregunta a Claude.
- La palabra viaja en el cuerpo de la petición: las cabeceras quedan escritas en el registro de Cloudflare.
- Mientras Claude piensa, el Worker manda una línea vacía cada 2 segundos, porque algunas redes cierran una conexión callada. Se prueba sin gastar con `CLAUDE=grabado-lento`, que calla 40 segundos.
- Entre toda la familia hay `CONSULTAS_AL_DIA` consultas diarias, contadas en D1. Con todas gastadas, la app no ofrece la búsqueda hasta el día siguiente: lo sabe por la cabecera `x-quedan-busquedas` de la lista de la barriada. No hay límite por barriada. Si D1 no responde, no se consulta.
- Cada consulta hace como mucho 7 peticiones a la API y unas 10 búsquedas web (`BUSQUEDAS_WEB`). Claude lee los resultados directamente (`allowed_callers`), sin filtrarlos con código, para que lo que cuenta llegue con su cita. El modelo se cambia en `wrangler.jsonc` (`MODELO`).

## Fallos

En el panel de Cloudflare, el Worker `barris` > Observability guarda 7 días de registro:

- `"tipo":"navegador"`: un fallo en el móvil de alguien, con la parte de la app, la versión y el navegador. No lleva el pueblo, la salida ni la palabra.
- `"tipo":"consulta"`: una línea por búsqueda, con cómo acabó (`completa`, `cuenta`, `servicio`, `rechazo` o `corte`), los segundos, cuántos la estaban mirando al acabar (`conectados`), las citas que trae (`citas`) y el gasto en tokens (`entrada`, `salida`, `cacheEscrita` y `cacheLeida`, cada uno con su precio) y en búsquedas. `cuenta` es que la clave no vale o no queda saldo.
- `"tipo":"revision"`: una línea por hallazgo con reparos revisado, con lo que pasó al abrir cada página (`visitas`), si se abrió alguna de las que siguen citadas (`abierta`), los sitios que quedan citados, los datos quitados y los tokens.
- `"tipo":"traduccion"`: una línea por hallazgo traducido, con las lenguas que faltaban, las hechas y los tokens.

## Publicación

Cada push a `main` se publica en https://barris.estoyenello.app con Cloudflare Workers Builds.

- Nombre del proyecto en Cloudflare: `barris`, igual que `name` en `wrangler.jsonc`.
- Build command: `pnpm test && pnpm build`. Deploy command: `pnpm publicar`. Aplica las migraciones antes de publicar.
- Preview command: `pnpm publicar:rama`. Se pone en Previews Base, que es una plantilla: solo la copian las vistas previas nuevas. En una que ya existe hay que cambiarlo en sus propios Settings.
- Bases D1: `barris` y, para las vistas previas, `barris-pruebas`. El token de Workers Builds necesita el permiso «D1: Edit».
- Secretos, una sola vez, en Settings > Variables and Secrets: `ANTHROPIC_API_KEY` y `CODIGO_FAMILIAR`. Sin ellos el mapa funciona, pero la consulta responde `sin-configurar`.

## Datos

- Relieve: EU-DEM, a través de Terrain Tiles (Mapzen, en AWS). Producido con datos de Copernicus financiados por la Unión Europea.
- Límites, costa y detalle: obra derivada de las unidades administrativas, la BTIB 2021 y el modelo de sombras LIDAR, CC BY icgib.org.
- Núcleos de población: delimitación aproximada y no oficial de los núcleos del INE, de IBESTAT e IDEIB, CC BY. Marca lo poblado; ningún organismo publica hasta dónde llega cada pedanía.
- La cita de estas fuentes y de las figuras de los escudos, que piden sus licencias, está al final de la lista del buscador.
- Los escudos son dibujos propios a partir de la heráldica de cada pueblo, no los oficiales. Autores y licencias de las figuras: `src/pueblos/escudos/LICENCIAS.md`.
- Las figuras del mar y el pergamino son dibujos propios. Las fuentes de cada leyenda están en `paquetes/textos/leyendas.ts` y no se enseñan en la app.
