import Anthropic from '@anthropic-ai/sdk'
import { hoyEnMallorca } from '../src/consulta/fechas.ts'
import { HORAS_PARA_RECUPERAR, type Aviso, type Busqueda, type MotivoCorte } from '../src/consulta/protocolo.ts'
import { archivar, archivada, conocidos, cortar, guardar, reservar, vigente, type Gasto, type MotivoSinGuardar, type Uso } from './almacen.ts'
import { comprobar, resumir, separar } from './comprobar.ts'
import { consultar } from './consultar.ts'
import { grabado, grabadoLento } from './grabado.ts'
import { esDeMuestra, fallo, type Entorno } from './index.ts'
import { idDe } from './validar.ts'
import visitas from './visitas.json' with { type: 'json' }

/** `recuperar`: solo si ya está en marcha o terminada. Nunca empieza otra, que costaría dinero. */
export type Encargo = { peticion: Busqueda; recuperar: boolean }

/** Mientras Claude piensa no hay nada que enviar, y algunas redes cierran una conexión callada en pocos segundos. */
const LATIDO_MS = 2000
/** Sin nadie conectado, Cloudflare deja seguir 15 minutos. Antes de eso hay que dar la búsqueda por perdida y apuntarla. */
const MAXIMO_MS = 14 * 60_000
const PLAZO_MS = HORAS_PARA_RECUPERAR * 3_600_000

const codificador = new TextEncoder()
const enLinea = (aviso: Aviso) => `${JSON.stringify(aviso)}\n`
const responder = (cuerpo: BodyInit) => new Response(cuerpo, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } })

/** Con la clave mala o sin saldo, repetir no sirve: hay que decirlo. */
const motivoDe = (error: unknown): MotivoCorte =>
  error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError || error instanceof Anthropic.PaymentRequiredError
    ? 'cuenta'
    : 'servicio'

/** Comprueba y guarda lo encontrado, o anota que la consulta se cortó. Nunca lanza: la persona ya tiene su respuesta. */
async function anotar(db: D1Database, cliente: Anthropic, consulta: number, peticion: Busqueda, hoy: string, avisos: Aviso[] | MotivoSinGuardar, gasto: Gasto) {
  const uso: Uso = { respuesta: gasto }
  const barriada = idDe(peticion.pueblo)
  try {
    if (typeof avisos === 'string') return void (await cortar(db, consulta, uso, avisos))
    // Lo primero: aunque falle la comprobación, la respuesta ya está pagada.
    await archivar(db, consulta, avisos, Date.now(), PLAZO_MS).catch((error: unknown) => console.error('archivar', error))
    const borradores = separar(avisos)
    if (!borradores.length) return await guardar(db, consulta, barriada, hoy, [], uso)
    const { hallazgos, gasto: comprobacion } = await comprobar(cliente, borradores, peticion, hoy, await conocidos(db, barriada))
    await guardar(db, consulta, barriada, hoy, hallazgos, { ...uso, comprobacion })
  } catch (error) {
    console.error('guardar', error)
    await cortar(db, consulta, uso, 'comprobacion').catch((otro) => console.error('cortar', otro))
  }
}

type Marcha = {
  avisos: Aviso[]
  oyentes: Set<ReadableStreamDefaultController<Uint8Array>>
  /** Ya está guardada, o apuntada como cortada. */
  acabada: boolean
}

/**
 * Un objeto por búsqueda distinta. Sigue aunque el móvil se vaya, y quien pide lo mismo se engancha a ella
 * en vez de pagar otra. Lo terminado vive en D1: aquí solo está lo que corre.
 */
export class Buscador implements DurableObject {
  #ctx: DurableObjectState
  #env: Entorno
  #marcha: Marcha | null = null
  /** De una en una: dos móviles a la vez no empiezan dos. */
  #turno: Promise<unknown> = Promise.resolve()

  constructor(ctx: DurableObjectState, env: Entorno) {
    this.#ctx = ctx
    this.#env = env
  }

  async fetch(request: Request): Promise<Response> {
    const encargo = (await request.json()) as Encargo
    const respuesta = this.#turno.then(() => this.#atender(encargo))
    this.#turno = respuesta.catch(() => {})
    return respuesta
  }

  async #atender({ peticion, recuperar }: Encargo): Promise<Response> {
    // Quien vuelve también quiere saber cómo se cortó.
    if (this.#marcha && (recuperar || !this.#marcha.acabada)) return this.#escuchar(this.#marcha)
    const { DB: db, CONSULTAS_AL_DIA } = this.#env
    const hoy = hoyEnMallorca()
    const { pueblo, ...resto } = peticion
    const barriada = idDe(pueblo)
    try {
      const previa = await archivada(db, barriada, resto, Date.now() - PLAZO_MS)
      if (previa) return responder(previa.map(enLinea).join(''))
      if (recuperar) return fallo(404, 'corte')
      const guardados = await conocidos(db, barriada)
      const sabido = [...visitas[pueblo as keyof typeof visitas], ...guardados.filter((g) => vigente(g, hoy)).map(resumir)]
      // Puede llegar como texto desde .dev.vars o el panel, y para SQLite cualquier número es menor que un texto.
      const consulta = await reservar(db, hoy, barriada, resto, Number(CONSULTAS_AL_DIA))
      if (consulta === null) return fallo(429, 'tope')
      const marcha: Marcha = { avisos: [], oyentes: new Set(), acabada: false }
      this.#marcha = marcha
      this.#ctx.waitUntil(this.#buscar(marcha, consulta, peticion, hoy, sabido))
      return this.#escuchar(marcha)
    } catch (error) {
      // Sin base no hay tope, así que no se gasta.
      console.error('base', error)
      return fallo(503, 'sin-base')
    }
  }

  /** Lo que ya se ha dicho y lo que falte, hasta que quede guardado. */
  #escuchar({ avisos, oyentes, acabada }: Marcha): Response {
    let mio: ReadableStreamDefaultController<Uint8Array>
    return responder(
      new ReadableStream<Uint8Array>({
        start: (control) => {
          mio = control
          if (avisos.length) control.enqueue(codificador.encode(avisos.map(enLinea).join('')))
          if (acabada) control.close()
          else oyentes.add(control)
        },
        cancel: () => void oyentes.delete(mio),
      }),
    )
  }

  async #buscar(marcha: Marcha, consulta: number, peticion: Busqueda, hoy: string, sabido: string[]) {
    const { avisos, oyentes } = marcha
    const { CLAUDE, ANTHROPIC_API_KEY, MODELO, DB } = this.#env
    const cliente = new Anthropic({ apiKey: ANTHROPIC_API_KEY ?? 'grabado', ...(esDeMuestra(this.#env) && { fetch: CLAUDE === 'grabado' ? grabado : grabadoLento }) })
    const cadaUno = (hacer: (oyente: ReadableStreamDefaultController<Uint8Array>) => void) => {
      for (const oyente of oyentes) {
        try {
          hacer(oyente)
        } catch {
          // Se ha ido sin avisar.
          oyentes.delete(oyente)
        }
      }
    }
    const enviar = (texto: string) => cadaUno((o) => o.enqueue(codificador.encode(texto)))
    const decir = (aviso: Aviso) => {
      avisos.push(aviso)
      enviar(enLinea(aviso))
    }
    // Una línea vacía, que la web se salta.
    const latido = setInterval(() => enviar('\n'), LATIDO_MS)
    const inicio = Date.now()
    const gasto = { entrada: 0, salida: 0, busquedas: 0, cacheEscrita: 0, cacheLeida: 0 }
    try {
      for await (const aviso of consultar(peticion, { cliente, modelo: MODELO, hoy, senal: AbortSignal.timeout(MAXIMO_MS), sabido, gasto })) decir(aviso)
    } catch (error) {
      console.error('consulta', error)
      decir({ tipo: 'error', motivo: motivoDe(error) })
    }
    const ultimo = avisos.at(-1)
    const completa = ultimo?.tipo === 'fin'
    const motivo: MotivoSinGuardar = ultimo?.tipo === 'error' ? ultimo.motivo : 'corte'
    console.log(JSON.stringify({ tipo: 'consulta', consulta, final: completa ? 'completa' : motivo, segundos: Math.round((Date.now() - inicio) / 1000), conectados: oyentes.size, citas: avisos.filter((a) => a.tipo === 'cita').length, ...gasto }))
    await anotar(DB, cliente, consulta, peticion, hoy, completa ? avisos : motivo, gasto)
    clearInterval(latido)
    marcha.acabada = true
    cadaUno((o) => o.close())
    oyentes.clear()
  }
}
