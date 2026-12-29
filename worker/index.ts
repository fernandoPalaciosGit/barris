import Anthropic from '@anthropic-ai/sdk'
import type { Aviso, Busqueda, MotivoCorte, MotivoHttp } from '../src/consulta/protocolo.ts'
import { conocidos, cortar, guardar, publicados, reservar, vigente, type Gasto, type MotivoSinGuardar, type Uso } from './almacen.ts'
import { leerCodigo, normalizar } from './codigo.ts'
import { comprobar, resumir, separar } from './comprobar.ts'
import { consultar } from './consultar.ts'
import { anotarFallo } from './fallos.ts'
import { hoyEnMallorca } from '../src/consulta/fechas.ts'
import { grabado, grabadoLento } from './grabado.ts'
import { revisarDudoso } from './revisar.ts'
import { traducirPendientes } from './traducir.ts'
import { esIdioma, esPueblo, idDe, validar } from './validar.ts'
import visitas from './visitas.json' with { type: 'json' }

export type Entorno = {
  DB: D1Database
  ASSETS: Fetcher
  LIMITE: RateLimit
  LIMITE_FALLOS: RateLimit
  LIMITE_LECTURA: RateLimit
  MODELO: string
  CONSULTAS_AL_DIA: number
  CONSULTAS_SIN_NOVEDAD: number
  DIAS_DE_DESCANSO: number
  /** «grabado» responde con una muestra, sin clave ni gasto, y «grabado-lento» tarda en hacerlo. Solo en local y en las vistas previas. */
  CLAUDE?: string
  ANTHROPIC_API_KEY?: string
  CODIGO_FAMILIAR?: string
}

const HORAS_EN_CACHE = 12
/** Mientras Claude piensa no hay nada que enviar, y algunas redes cierran una conexión callada en pocos segundos. */
const LATIDO_MS = 2000
const CABECERAS = { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' }
const fallo = (status: number, motivo: MotivoHttp) => Response.json({ motivo }, { status })

const huella = async (texto: string) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)))
const coincide = async (a: string, b: string) => crypto.subtle.timingSafeEqual(await huella(a), await huella(b))

/** Con la clave mala o sin saldo, repetir no sirve: hay que decirlo. */
const motivoDe = (error: unknown): MotivoCorte =>
  error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError || error instanceof Anthropic.PaymentRequiredError
    ? 'cuenta'
    : 'servicio'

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

const enLinea = (aviso: Aviso) => `${JSON.stringify(aviso)}\n`

/** Comprueba y guarda lo encontrado, o anota que la consulta se cortó. Nunca lanza: la persona ya tiene su respuesta. */
async function anotar(db: D1Database, cliente: Anthropic, consulta: number, peticion: Busqueda, hoy: string, avisos: Aviso[] | MotivoSinGuardar, gasto: Gasto) {
  const uso: Uso = { respuesta: gasto }
  const barriada = idDe(peticion.pueblo)
  try {
    if (typeof avisos === 'string') return void (await cortar(db, consulta, uso, avisos))
    const borradores = separar(avisos)
    if (!borradores.length) return await guardar(db, consulta, barriada, hoy, [], uso)
    const { hallazgos, gasto: comprobacion } = await comprobar(cliente, borradores, peticion, hoy, await conocidos(db, barriada))
    await guardar(db, consulta, barriada, hoy, hallazgos, { ...uso, comprobacion })
  } catch (error) {
    console.error('guardar', error)
    await cortar(db, consulta, uso, 'comprobacion').catch((otro) => console.error('cortar', otro))
  }
}

async function responder(request: Request, env: Entorno, ctx: ExecutionContext): Promise<Response> {
  const deMuestra = env.CLAUDE === 'grabado' || env.CLAUDE === 'grabado-lento'
  if (!deMuestra && (!env.ANTHROPIC_API_KEY || !env.CODIGO_FAMILIAR)) return fallo(503, 'sin-configurar')

  const { success } = await env.LIMITE.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })
  if (!success) return fallo(429, 'limite')
  const cuerpo: unknown = await request.json().catch(() => null)
  if (!deMuestra && !(await coincide(leerCodigo(cuerpo), normalizar(env.CODIGO_FAMILIAR!)))) return fallo(401, 'codigo')

  const hoy = hoyEnMallorca()
  const peticion = validar(cuerpo, hoy)
  if (!peticion) return fallo(400, 'peticion')

  const claveCache = new URL('/api/cache', request.url)
  claveCache.search = new URLSearchParams({ ...peticion, temas: peticion.temas.join('|'), hoy, modelo: env.MODELO }).toString()
  const guardada = await caches.default.match(claveCache)
  if (guardada) return new Response(guardada.body, { headers: CABECERAS })

  let consulta: number | null
  let sabido: string[]
  try {
    const { pueblo, ...resto } = peticion
    const guardados = await conocidos(env.DB, idDe(pueblo))
    sabido = [...visitas[pueblo as keyof typeof visitas], ...guardados.filter((g) => vigente(g, hoy)).map(resumir)]
    // Puede llegar como texto desde .dev.vars o el panel, y para SQLite cualquier número es menor que un texto.
    consulta = await reservar(env.DB, hoy, idDe(pueblo), resto, Number(env.CONSULTAS_AL_DIA))
  } catch (error) {
    // Sin base no hay tope, así que no se gasta.
    console.error('base', error)
    return fallo(503, 'sin-base')
  }
  if (consulta === null) return fallo(429, 'tope')
  const reserva = consulta

  const cliente = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY ?? 'grabado', ...(deMuestra && { fetch: env.CLAUDE === 'grabado' ? grabado : grabadoLento }) })
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
  const corte = new AbortController()
  const inicio = Date.now()
  const escribir = async () => {
    const salida = writable.getWriter()
    // Si la persona cierra la web, se deja de gastar.
    salida.closed.catch(() => corte.abort())
    const codificador = new TextEncoder()
    const enviar = (aviso: Aviso) => salida.write(codificador.encode(enLinea(aviso)))
    // Una línea vacía, que la web se salta.
    const latido = setInterval(() => void salida.write(codificador.encode('\n')).catch(() => {}), LATIDO_MS)
    const avisos: Aviso[] = []
    const gasto = { entrada: 0, salida: 0, busquedas: 0, cacheEscrita: 0, cacheLeida: 0 }
    try {
      const opciones = { cliente, modelo: env.MODELO, hoy, senal: corte.signal, sabido, gasto }
      for await (const aviso of consultar(peticion, opciones)) {
        avisos.push(aviso)
        await enviar(aviso)
      }
    } catch (error) {
      if (!corte.signal.aborted) {
        console.error('consulta', error)
        const aviso: Aviso = { tipo: 'error', motivo: motivoDe(error) }
        avisos.push(aviso)
        await enviar(aviso).catch(() => {})
      }
    }
    const ultimo = avisos.at(-1)
    const completa = ultimo?.tipo === 'fin'
    const motivo: MotivoSinGuardar = corte.signal.aborted ? 'abandonada' : ultimo?.tipo === 'error' ? ultimo.motivo : 'corte'
    console.log(JSON.stringify({ tipo: 'consulta', consulta: reserva, final: completa ? 'completa' : motivo, segundos: Math.round((Date.now() - inicio) / 1000), ...gasto }))
    // La respuesta ya está entera en la web. Se guarda antes de cerrar, porque al cerrar Cloudflare solo deja 30 segundos.
    await anotar(env.DB, cliente, reserva, peticion, hoy, completa ? avisos : motivo, gasto)
    clearInterval(latido)
    await salida.close().catch(() => {})
    if (completa) {
      const copia = new Response(avisos.map(enLinea).join(''), { headers: { 'cache-control': `max-age=${HORAS_EN_CACHE * 3600}` } })
      await caches.default.put(claveCache, copia)
    }
  }
  ctx.waitUntil(escribir())
  return new Response(readable, { headers: CABECERAS })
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
  return Response.json(await publicados(env.DB, idDe(pueblo), idioma, hoyEnMallorca()), { headers: { 'cache-control': 'no-store' } })
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    try {
      if (pathname === '/api/consulta' && request.method === 'POST') return await responder(request, env, ctx)
      if (pathname === '/api/hallazgos' && request.method === 'GET') return await leer(request, env)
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
    // En este orden, lo que se confirma se traduce en la misma pasada.
    await revisarDudoso(env.DB, cliente, hoy).catch((error: unknown) => console.error('revisar', error))
    await traducirPendientes(env.DB, cliente, hoy).catch((error: unknown) => console.error('traducir', error))
  },
} satisfies ExportedHandler<Entorno>
