import Anthropic from '@anthropic-ai/sdk'
import { hoyEnMallorca } from '../src/consulta/fechas.ts'
import { CABECERA_QUEDAN, type MotivoHttp } from '../src/consulta/protocolo.ts'
import { publicados, quedanConsultas, quitar } from './almacen.ts'
import type { Encargo } from './buscador.ts'
import { leerCodigo, normalizar } from './codigo.ts'
import { acabarPendientes } from './comprobar.ts'
import { anotarFallo } from './fallos.ts'
import { revisarDudoso } from './revisar.ts'
import { traducirPendientes } from './traducir.ts'
import { esIdioma, esPueblo, idDe, leerQuien, validar } from './validar.ts'

export { Buscador } from './buscador.ts'

export type Entorno = {
  DB: D1Database
  ASSETS: Fetcher
  BUSCADOR: DurableObjectNamespace
  LIMITE: RateLimit
  LIMITE_FALLOS: RateLimit
  LIMITE_LECTURA: RateLimit
  MODELO: string
  CONSULTAS_AL_DIA: number
  /** «grabado» responde con una muestra, sin clave ni gasto, y «grabado-lento» tarda en hacerlo. Solo en local y en las vistas previas. */
  CLAUDE?: string
  ANTHROPIC_API_KEY?: string
  CODIGO_FAMILIAR?: string
}

export const fallo = (status: number, motivo: MotivoHttp) => Response.json({ motivo }, { status })
export const esDeMuestra = ({ CLAUDE }: Entorno) => CLAUDE === 'grabado' || CLAUDE === 'grabado-lento'

const huella = async (texto: string) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)))
const coincide = async (a: string, b: string) => crypto.subtle.timingSafeEqual(await huella(a), await huella(b))

/**
 * Aquí solo llega lo que no existe. _headers le pone la misma caché que a lo demás, y un archivo que falta mientras se
 * publica se quedaría perdido un año.
 */
const noExiste = async (request: Request, web: Fetcher) => {
  const respuesta = await web.fetch(request)
  if (respuesta.status !== 404) return respuesta
  const { body, headers } = await web.fetch(new URL('/404', request.url))
  const pagina = new Response(body, { status: 404, headers })
  pagina.headers.set('cache-control', 'no-store')
  return pagina
}

/** Con la palabra buena. En las vistas previas vale cualquiera. */
const esDeLaFamilia = async (cuerpo: unknown, env: Entorno) => esDeMuestra(env) || (await coincide(leerCodigo(cuerpo), normalizar(env.CODIGO_FAMILIAR!)))
const hayClaves = (env: Entorno) => esDeMuestra(env) || Boolean(env.ANTHROPIC_API_KEY && env.CODIGO_FAMILIAR)

/** Deja pasar solo a la familia y con una petición válida. La búsqueda la hace un objeto aparte, que no depende de esta conexión. */
async function responder(request: Request, env: Entorno): Promise<Response> {
  if (!hayClaves(env)) return fallo(503, 'sin-configurar')

  const { success } = await env.LIMITE.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })
  if (!success) return fallo(429, 'limite')
  const cuerpo: unknown = await request.json().catch(() => null)
  // Volver a una búsqueda que ya empezó no gasta nada, así que no hace falta la palabra.
  const recuperar = (cuerpo as { recuperar?: unknown } | null)?.recuperar === true
  if (!recuperar && !(await esDeLaFamilia(cuerpo, env))) return fallo(401, 'codigo')

  const peticion = validar(cuerpo, hoyEnMallorca())
  if (!peticion) return fallo(400, 'peticion')
  const encargo: Encargo = { peticion, recuperar, quien: leerQuien(cuerpo) }
  // `validar` devuelve siempre los campos en el mismo orden: a peticiones iguales, el mismo objeto.
  return env.BUSCADOR.getByName(JSON.stringify(peticion)).fetch(request.url, { method: 'POST', body: JSON.stringify(encargo) })
}

/** Quita un hallazgo de la lista de todos. */
async function retirar(request: Request, env: Entorno): Promise<Response> {
  if (!hayClaves(env)) return fallo(503, 'sin-configurar')
  const { success } = await env.LIMITE.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })
  if (!success) return fallo(429, 'limite')
  const cuerpo: unknown = await request.json().catch(() => null)
  if (!(await esDeLaFamilia(cuerpo, env))) return fallo(401, 'codigo')
  const { id } = (cuerpo ?? {}) as { id?: unknown }
  if (!Number.isSafeInteger(id)) return fallo(400, 'peticion')
  await quitar(env.DB, id as number)
  return new Response(null, { status: 204 })
}

/** Lo que otras búsquedas ya encontraron en un pueblo. Lo ve cualquiera, sin palabra y sin preguntar a Claude. */
async function leer(request: Request, env: Entorno): Promise<Response> {
  const { searchParams } = new URL(request.url)
  const pueblo = searchParams.get('pueblo')
  const idioma = searchParams.get('idioma')
  if (!esPueblo(pueblo) || !esIdioma(idioma)) return fallo(400, 'peticion')
  // Si alguien agota las lecturas gratuitas de D1, la búsqueda también se para.
  const { success } = await env.LIMITE_LECTURA.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })
  if (!success) return fallo(429, 'limite')
  const hoy = hoyEnMallorca()
  const [lista, quedan] = await Promise.all([publicados(env.DB, idDe(pueblo), idioma, hoy), quedanConsultas(env.DB, hoy, Number(env.CONSULTAS_AL_DIA))])
  return Response.json(lista, { headers: { 'cache-control': 'no-store', [CABECERA_QUEDAN]: quedan ? 'si' : 'no' } })
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    try {
      if (pathname === '/api/consulta' && request.method === 'POST') return await responder(request, env)
      if (pathname === '/api/hallazgos' && request.method === 'GET') return await leer(request, env)
      if (pathname === '/api/quitar' && request.method === 'POST') return await retirar(request, env)
      if (pathname === '/api/fallo' && request.method === 'POST') return await anotarFallo(request, env.LIMITE_FALLOS)
    } catch (error) {
      console.error('api', pathname, error)
      return fallo(500, 'servicio')
    }
    return pathname.startsWith('/api/') ? new Response(null, { status: 404 }) : noExiste(request, env.ASSETS)
  },
  async scheduled(_, env) {
    if (!env.ANTHROPIC_API_KEY) return
    const cliente = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })
    const hoy = hoyEnMallorca()
    // En este orden, lo que se comprueba se revisa y se traduce en la misma pasada.
    await acabarPendientes(env.DB, cliente, hoy).catch((error: unknown) => console.error('comprobar', error))
    await revisarDudoso(env.DB, cliente, hoy).catch((error: unknown) => console.error('revisar', error))
    await traducirPendientes(env.DB, cliente, hoy).catch((error: unknown) => console.error('traducir', error))
  },
} satisfies ExportedHandler<Entorno>
