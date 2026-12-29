import { createHash } from 'node:crypto'
import { beforeEach, expect, it, vi } from 'vitest'
import codigo from '../../public/sw.js?raw'
import { bajar, limpiar, pendientes, type Lista } from './copia.ts'

const huella = (texto: string) => createHash('sha256').update(texto).digest('hex')
const listaDe = (web: Record<string, string>): Lista => ({
  archivos: Object.fromEntries(Object.entries(web).map(([ruta, texto]) => [ruta, [huella(texto), texto.length]])),
})

/** Lo que hay publicado; null es estar sin red. */
let web: Record<string, string> | null
let guardadas: Map<string, Response>
const nada = () => {}

beforeEach(() => {
  web = { '/': 'pagina 1', '/assets/a-1.js': 'codigo 1', '/mapa/x.bin': 'mapa 1' }
  guardadas = new Map()
  const url = (clave: string) => new URL(clave, location.origin).href
  const almacen = {
    keys: async () => [...guardadas.keys()].map((url) => ({ url })),
    put: async (clave: string, r: Response) => void guardadas.set(url(clave), r),
    delete: async ({ url }: { url: string }) => guardadas.delete(url),
    match: async (clave: string, { ignoreSearch = false } = {}) =>
      [...guardadas].find(([k]) => (ignoreSearch ? k.split('?')[0] : k) === url(clave))?.[1].clone(),
  }
  vi.stubGlobal('caches', { open: async () => almacen, has: async () => true })
  vi.stubGlobal('fetch', async (pedido: string | { url: string }) => {
    if (!web) throw new TypeError('sin red')
    const texto = web[new URL(typeof pedido === 'string' ? pedido : pedido.url, location.origin).pathname]
    return new Response(texto ?? 'no está', { status: texto === undefined ? 404 : 200 })
  })
})

/** Pide algo a través del service worker. Null si lo deja pasar directo al servidor. */
const montar = () => {
  const oyentes: Record<string, (e: unknown) => void> = {}
  const self = { location, addEventListener: (tipo: string, f: (e: unknown) => void) => (oyentes[tipo] = f), skipWaiting: nada }
  new Function('self', codigo)(self)
  return async (ruta: string, pedido: object = {}) => {
    let respuesta: Promise<Response> | null = null
    const request = { method: 'GET', mode: ruta === '/' ? 'navigate' : 'cors', cache: 'default', url: location.origin + ruta, ...pedido }
    oyentes.fetch({ request, clientId: 'c', resultingClientId: 'c', respondWith: (r: Promise<Response>) => (respuesta = r) })
    return respuesta && (await respuesta as Response).text()
  }
}

it('sin red, la copia responde entera', async () => {
  await bajar(listaDe(web!), nada)
  web = null
  const pedir = montar()
  expect([await pedir('/'), await pedir('/assets/a-1.js'), await pedir('/mapa/x.bin')]).toEqual(['pagina 1', 'codigo 1', 'mapa 1'])
})

it('con red, lo publicado gana a la copia', async () => {
  await bajar(listaDe(web!), nada)
  web = { '/': 'pagina 2', '/mapa/x.bin': 'mapa 2' }
  const pedir = montar()
  expect([await pedir('/'), await pedir('/mapa/x.bin')]).toEqual(['pagina 2', 'mapa 2'])
})

it('la API y lo que escribe nunca pasan por la copia', async () => {
  const pedir = montar()
  expect(await pedir('/api/consulta', { method: 'POST' })).toBeNull()
  expect(await pedir('/api/hallazgos')).toBeNull()
  expect(await pedir('/mapa/x.bin', { method: 'PUT' })).toBeNull()
})

it('una página que salió de la copia no mezcla versiones aunque vuelva la red', async () => {
  await bajar(listaDe(web!), nada)
  const pedir = montar()
  web = null
  await pedir('/')
  web = { '/': 'pagina 2', '/mapa/x.bin': 'mapa 2' }
  expect(await pedir('/mapa/x.bin')).toBe('mapa 1')
})

it('la versión nueva solo entra cuando está entera, y baja solo lo que cambia', async () => {
  await bajar(listaDe(web!), nada)
  const nueva = { ...web!, '/': 'pagina 2', '/mapa/x.bin': 'mapa 2' }
  const lista = listaDe(nueva)
  // La publicación va a medias: la lista ya es la nueva y el mapa aún no.
  web = { ...nueva, '/mapa/x.bin': 'mapa 1' }
  await expect(bajar(lista, nada)).rejects.toThrow()
  web = null
  expect(await montar()('/')).toBe('pagina 1')

  web = nueva
  expect((await pendientes(lista)).map(({ ruta }) => ruta)).toContain('/mapa/x.bin')
  expect((await pendientes(lista)).map(({ ruta }) => ruta)).not.toContain('/assets/a-1.js')
  await bajar(lista, nada)
  await limpiar(lista)
  expect(guardadas.size).toBe(4)
  web = null
  const pedir = montar()
  expect([await pedir('/'), await pedir('/mapa/x.bin')]).toEqual(['pagina 2', 'mapa 2'])
})
