// Catálogo de los escudos. Cada dibujo es un SVG completo en escudos/<código de municipio>.svg:
// para cambiar uno basta con editar o sustituir su archivo.

const imagenes = import.meta.glob<string>('./escudos/*.svg', { eager: true, query: '?url', import: 'default' })

/** Dirección del dibujo de cada municipio. Qué se ve en él está en @pobles/textos. */
export const ESCUDOS: Record<string, string> = Object.fromEntries(Object.entries(imagenes).map(([ruta, imagen]) => [ruta.slice('./escudos/'.length, -'.svg'.length), imagen]))
