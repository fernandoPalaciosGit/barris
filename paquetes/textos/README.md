# @pobles/textos

Lo que se cuenta de los 53 municipios de Mallorca: lema, lectura, qué se ve en el escudo y visitas para todo el año, con sus coordenadas y fuentes. No depende de pobles ni de React.

- `original/pueblos.json`: lema, párrafos, figuras y fuentes, en castellano y por código de municipio.
- `original/visitas/<código>.json`: las visitas, en castellano.
- `traducciones/<idioma>/<código>.json`: solo los textos. Coordenadas, temas y fuentes se toman del original.
- `leyendas/<idioma>.json`: las leyendas del mar. Se piden aparte, en `@pobles/textos/leyendas`, que también guarda sus fuentes.
- `areas/<idioma>.json`: los distritos. Se piden aparte, en `@pobles/textos/areas`, con sus fuentes.
- `index.ts`: tipos y cómo se cargan. Los JSON se descargan de uno en uno, con `import()`; hace falta un empaquetador que lo admita, como Vite.

## Cambiar un texto

1. Cambia el castellano en `original/`. El `id` de una visita la une con sus traducciones: no lo cambies aunque cambie el título.
2. `pnpm test` dice qué traducciones hay que repasar y la `huella` nueva que lleva cada una.
3. Si ha cambiado una visita, `pnpm test -u` pone al día `worker/visitas.json`.

## Añadir un idioma

1. Crea `traducciones/<idioma>/` con los 53 archivos `leyendas/<idioma>.json` y `areas/<idioma>.json`, y añádelo a `IDIOMAS`, a `leyendas.ts` y a `areas.ts`.
2. En la app, `pnpm build` y las pruebas señalan lo que falta: `src/idiomas/<idioma>.ts`, su nombre y la lengua del prompt.

## Usarlo en otra app

Hoy solo se instala dentro de este repositorio. Cuando haya otra app que lo use, esta carpeta pasa a un repositorio propio; en pobles solo cambiaría la línea de `package.json`.
