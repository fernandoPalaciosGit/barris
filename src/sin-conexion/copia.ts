// La copia de la app que se guarda en el móvil. La sirve public/sw.js, que comparte el nombre del almacén y las claves.

const LISTA = '/sin-conexion.json'
/** Descargas a la vez: pocas, para no quitarle la red al mapa. */
const A_LA_VEZ = 6

/** Todo lo publicado: huella SHA-256 y bytes de cada ruta. La escribe scripts/lista-sin-conexion.ts. */
export type Lista = { archivos: Record<string, [huella: string, bytes: number]> }
export type Pendiente = { ruta: string; huella: string; bytes: number }

/** La huella va en la clave: la versión nueva se baja al lado de la vieja, que sirve hasta que la nueva está entera. */
const claveDe = (ruta: string, huella: string) => `${ruta}?h=${huella}`
const claves = ({ archivos }: Lista) => Object.entries(archivos).map(([ruta, [huella]]) => claveDe(ruta, huella))
const almacen = () => caches.open('barris')

export const hayCopia = async () => (await caches.has('barris')) && !!(await (await almacen()).match(LISTA))

export const publicada = async (): Promise<Lista> => {
  const respuesta = await fetch(LISTA, { cache: 'no-store' })
  if (!respuesta.ok) throw new Error('No llega la lista')
  return respuesta.json()
}

export const pendientes = async ({ archivos }: Lista): Promise<Pendiente[]> => {
  const tiene = new Set((await (await almacen()).keys()).map(({ url }) => url.slice(location.origin.length)))
  return Object.entries(archivos)
    .map(([ruta, [huella, bytes]]) => ({ ruta, huella, bytes }))
    .filter(({ ruta, huella }) => !tiene.has(claveDe(ruta, huella)))
}

const huellaDe = async (datos: ArrayBuffer) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', datos))].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Baja lo que falta y, solo si llega todo, cambia de versión. Si se corta, lo bajado vale para la próxima. */
export const bajar = async (lista: Lista, alAvanzar: (bytes: number) => void) => {
  const donde = await almacen()
  const cola = await pendientes(lista)
  const tirar = async () => {
    for (let uno = cola.shift(); uno; uno = cola.shift()) {
      const respuesta = await fetch(uno.ruta, { cache: 'no-store' })
      const copia = respuesta.clone()
      // Recién publicada, la web puede servir un rato archivos de la versión anterior.
      if (!respuesta.ok || (await huellaDe(await respuesta.arrayBuffer())) !== uno.huella) throw new Error(`No llega ${uno.ruta}`)
      await donde.put(claveDe(uno.ruta, uno.huella), copia)
      alAvanzar(uno.bytes)
    }
  }
  try {
    await Promise.all(Array.from({ length: A_LA_VEZ }, tirar))
  } catch (causa) {
    cola.length = 0
    throw causa
  }
  await donde.put(LISTA, new Response(JSON.stringify(lista)))
}

/** Quita lo que no es de la copia en uso ni de la publicada, que puede estar a medio bajar. */
export const limpiar = async (nueva: Lista) => {
  const donde = await almacen()
  const enUso: Lista | undefined = await (await donde.match(LISTA))?.json()
  const valen = new Set([LISTA, ...claves(nueva), ...(enUso ? claves(enUso) : [])])
  for (const peticion of await donde.keys()) if (!valen.has(peticion.url.slice(location.origin.length))) await donde.delete(peticion)
}

export const instalar = () => navigator.serviceWorker.register('/sw.js')

export const quitar = async () => {
  await (await navigator.serviceWorker.getRegistration())?.unregister()
  await caches.delete('barris')
}
