// Sirve la copia guardada cuando no hay red. Solo se instala en los móviles que la piden (src/sin-conexion/).
// Con red manda siempre el servidor: nada de lo publicado se queda viejo por culpa de la copia.

const LISTA = '/sin-conexion.json'
/** Con la red a medias, la página no espera más que esto si hay copia. */
const PACIENCIA = 4000
/** Páginas que salieron de la copia: el resto de sus archivos también, para no mezclar versiones. */
const deCopia = new Set()

const guardado = async (ruta) => {
  const almacen = await caches.open('barris')
  const lista = await (await almacen.match(LISTA))?.json()
  const huella = lista?.archivos[ruta]?.[0]
  const copia = huella && (await almacen.match(`${ruta}?h=${huella}`, { ignoreVary: true }))
  // El nombre de los de /assets/ cambia con su contenido, así que vale cualquiera que coincida.
  return copia || (ruta.startsWith('/assets/') ? almacen.match(ruta, { ignoreSearch: true, ignoreVary: true }) : undefined)
}

const pagina = async ({ request, resultingClientId }) => {
  const copia = await guardado('/')
  if (!copia) return fetch(request)
  const red = fetch(request).then((r) => (r.status < 500 ? r : null), () => null)
  const respuesta = await Promise.race([red, new Promise((listo) => setTimeout(listo, PACIENCIA, null))])
  if (respuesta) return respuesta
  deCopia.add(resultingClientId)
  return copia
}

const archivo = async ({ request, clientId }, ruta) => {
  if (ruta.startsWith('/assets/') || deCopia.has(clientId)) return (await guardado(ruta)) ?? fetch(request)
  try {
    return await fetch(request)
  } catch (causa) {
    const copia = await guardado(ruta)
    if (copia) return copia
    throw causa
  }
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('fetch', (evento) => {
  const { method, url, mode, cache } = evento.request
  const { origin, pathname } = new URL(url)
  // La API y todo lo que escribe van directos al servidor. Con `no-store` se baja la propia copia.
  if (method !== 'GET' || origin !== self.location.origin || pathname.startsWith('/api/') || cache === 'no-store') return
  evento.respondWith(mode === 'navigate' ? pagina(evento) : archivo(evento, pathname))
})
