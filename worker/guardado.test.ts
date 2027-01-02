// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import Anthropic from '@anthropic-ai/sdk'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPlatformProxy } from 'wrangler'
import { hoyEnMallorca } from '../src/consulta/fechas.ts'
import { CABECERA_QUEDAN, type Aviso, type Busqueda } from '../src/consulta/protocolo.ts'
import { apuntar, archivar, clasificar, conocidos, publicados, quitar, reservar, sinComprobar, type Hallazgo } from './almacen.ts'
import { acabarPendientes, comprobar, cuantosSitios, separar } from './comprobar.ts'
import { Buscador } from './buscador.ts'
import worker, { type Entorno } from './index.ts'
import { grabado } from './grabado.ts'
import { enAvisos, revisarDudoso, soloRecorta } from './revisar.ts'
import { enTexto, traducirPendientes } from './traducir.ts'

// Una D1 local y vacía, con las migraciones de verdad.
const { env, dispose } = await getPlatformProxy<{ PREVIEW_DB: D1Database }>({ configPath: 'wrangler.preview-migrations.jsonc', persist: false })
const db = env.PREVIEW_DB
for (const archivo of readdirSync('migrations').sort()) {
  const sentencias = readFileSync(`migrations/${archivo}`, 'utf8').split(';').filter((s) => s.trim())
  await db.batch(sentencias.map((s) => db.prepare(s)))
}
beforeEach(() => db.batch([db.prepare('DELETE FROM hallazgos'), db.prepare('DELETE FROM consultas')]))
afterAll(dispose)

const HOY = '2026-12-27'
const PERE_GARAU = 'pere-garau'
const peticion: Busqueda = {
  pueblo: 'Pere Garau',
  desde: '2027-01-02',
  hasta: '2027-01-03',
  compania: 'Con mis padres',
  andar: 'Un paseo',
  temas: ['Raíces y linajes'],
  hondura: 'Con su historia',
  idioma: 'es',
}
const uso = { respuesta: { entrada: 1, salida: 1, busquedas: 1 } }
const firme: Hallazgo = {
  titulo: 'Muestra',
  avisos: [{ tipo: 'texto', texto: '## Muestra\nTexto.' }],
  temas: ['Raíces y linajes'],
  andar: 1,
  hondura: 1,
  compania: 'Con mis padres',
  idioma: 'es',
  vigencia: { tipo: 'siempre' },
  reparos: [],
  repetido: null,
}
const consultas = async () => (await db.prepare('SELECT estado, motivo, nuevos, dudosos, uso FROM consultas ORDER BY id').all()).results
const anotar = async (...hallazgos: Hallazgo[]) => {
  const id = (await reservar(db, HOY, PERE_GARAU, peticion, 100))!
  await apuntar(db, id, PERE_GARAU, peticion, HOY, hallazgos as never, uso)
  const fichas = (await sinComprobar(db, id))!.fichas
  await clasificar(db, id, PERE_GARAU, HOY, hallazgos.map((h, i) => ({ ...h, id: fichas[i].id })), uso.respuesta)
  return (await consultas()).at(-1)!.nuevos
}

it('el tope aguanta consultas simultáneas y se renueva cada día', async () => {
  const ids = await Promise.all(Array.from({ length: 25 }, () => reservar(db, HOY, PERE_GARAU, peticion, 10)))
  expect(ids.filter((id) => id !== null)).toHaveLength(10)
  expect(await reservar(db, '2026-12-28', PERE_GARAU, peticion, 10)).not.toBeNull()
})

it('calcula la caducidad según la vigencia', async () => {
  await anotar(
    firme,
    { ...firme, vigencia: { tipo: 'temporada', meses: [11, 12] } },
    { ...firme, vigencia: { tipo: 'fechas', desde: '2027-01-16', hasta: '2027-01-17' } },
  )
  expect((await conocidos(db, PERE_GARAU)).map((h) => h.caduca).sort()).toEqual(['2027-01-17', '2027-12-27', '2028-06-27'])
})

const DELICADO = 'No se puede publicar así: cruza una finca'
const titulos = async () => (await publicados(db, PERE_GARAU, 'es', HOY)).map((h) => h.texto.split('\n')[0].slice(3))
const con = (titulo: string, cambio: Partial<Hallazgo> = {}): Hallazgo => ({ ...firme, titulo, avisos: [{ tipo: 'texto', texto: `## ${titulo}\nTexto.` }], ...cambio })

it('se publica todo menos lo delicado, que queda guardado', async () => {
  expect(await anotar(con('Firme'), con('Sin respaldo', { reparos: ['el año'] }), con('Delicado', { reparos: [DELICADO] }))).toBe(2)
  expect((await titulos()).sort()).toEqual(['Firme', 'Sin respaldo'])
  expect(await conocidos(db, PERE_GARAU)).toHaveLength(3)
})

it('lo que tiene reparos no pisa a lo que no los tiene', async () => {
  const dudoso = { reparos: ['Sin cita'] }
  expect(await anotar(con('Primero', dudoso))).toBe(1)
  let [guardado] = await conocidos(db, PERE_GARAU)
  expect(await anotar(con('Confirmado', { repetido: guardado }))).toBe(0)
  ;[guardado] = await conocidos(db, PERE_GARAU)
  await anotar(con('Peor', { ...dudoso, repetido: guardado }), con('Al día', { repetido: guardado }))
  await anotar(con('Peor', { ...dudoso, repetido: guardado }))
  expect((await conocidos(db, PERE_GARAU)).map((h) => h.titulo)).toEqual(['Al día'])
})

it('lo quitado deja de verse, no vuelve y se cuenta como sabido', async () => {
  await anotar(con('Uno'), con('Dos'))
  const uno = (await conocidos(db, PERE_GARAU)).find((h) => h.titulo === 'Uno')!
  await quitar(db, uno.id)
  expect(await titulos()).toEqual(['Dos'])
  expect(await anotar(con('Uno otra vez', { repetido: { ...uno, quitado: true } }))).toBe(0)
  expect(await titulos()).toEqual(['Dos'])
  expect((await conocidos(db, PERE_GARAU)).filter((h) => h.quitado).map((h) => h.titulo)).toEqual(['Uno'])
})

it('una lengua no pisa a otra mientras lo guardado siga valiendo', async () => {
  await anotar(firme)
  let [guardado] = await conocidos(db, PERE_GARAU)
  const enCatalan: Hallazgo = { ...firme, titulo: 'Mostra', idioma: 'ca', repetido: guardado }
  await anotar(enCatalan)
  expect((await conocidos(db, PERE_GARAU)).map((h) => h.titulo)).toEqual(['Muestra'])
  await db.prepare("UPDATE hallazgos SET caduca = '2026-01-01'").run()
  ;[guardado] = await conocidos(db, PERE_GARAU)
  expect(await anotar({ ...enCatalan, repetido: guardado })).toBe(1)
  expect(await db.prepare('SELECT titulo, idioma FROM hallazgos').all()).toMatchObject({ results: [{ titulo: 'Mostra', idioma: 'ca' }] })
})

it('si algo falla al guardar, no queda nada a medias', async () => {
  const id = (await reservar(db, HOY, PERE_GARAU, peticion, 100))!
  await apuntar(db, id, PERE_GARAU, peticion, HOY, [con('Uno'), con('Dos')] as never, uso)
  const fichas = (await sinComprobar(db, id))!.fichas
  await expect(clasificar(db, id, PERE_GARAU, HOY, fichas.map((f, i) => ({ ...con('Otro', { andar: i ? 9 : 1 }), id: f.id })), uso.respuesta)).rejects.toThrow()
  expect((await sinComprobar(db, id))!.fichas.map((f) => f.titulo)).toEqual(['Uno', 'Dos'])
})

it('guarda el identificador y no el nombre, y las coordenadas en columnas cuando las hay', async () => {
  await anotar(firme, { ...firme, avisos: [{ tipo: 'texto', texto: '## Muestra\nTexto.\n- Dónde: la plaza (39.6123, 3.1141)' }] })
  const { results } = await db.prepare('SELECT barriada, latitud, longitud FROM hallazgos ORDER BY id').all()
  expect(results).toEqual([
    { barriada: PERE_GARAU, latitud: null, longitud: null },
    { barriada: PERE_GARAU, latitud: 39.6123, longitud: 3.1141 },
  ])
})

it('cuenta como dudoso lo que queda guardado sin enseñarse', async () => {
  await anotar(con('Uno'), con('Dos', { reparos: ['el año'] }), con('Tres', { reparos: [DELICADO] }))
  expect((await consultas()).at(-1)).toMatchObject({ nuevos: 2, dudosos: 1 })
})

const cita = (url: string): Aviso => ({ tipo: 'cita', url, titulo: 'F', fragmento: 'f' })
const texto = (t: string): Aviso => ({ tipo: 'texto', texto: t })

it('separa los hallazgos, sin «Cuándo» y con cada cita en su sitio', () => {
  const avisos = [
    texto('## U'),
    texto('no\nCuerpo'),
    cita('https://a.es'),
    texto('.\n- Vigencia: todo el año\n'),
    cita('https://b.es'),
    texto('- Cuándo: el sábado'),
    cita('https://c.es'),
    texto('\n- Certeza: alta\n\n## Sin datos\nCuerpo\n\n## Esta vez no\nNada.'),
    { tipo: 'fin' } as const,
  ]
  expect(separar(avisos)).toEqual([
    {
      titulo: 'Uno',
      avisos: [texto('## Uno\nCuerpo'), cita('https://a.es'), texto('.\n- Vigencia: todo el año'), cita('https://b.es'), texto('\n- Certeza: alta')],
    },
  ])
})

it('reconoce las etiquetas aunque lleguen traducidas', () => {
  const [uno] = separar([texto('## U\nCos.\n- Vigència: tot l’any\n- Quan: dissabte\n- Certeza: alta')])
  expect(uno.avisos).toEqual([texto('## U\nCos.\n- Vigència: tot l’any\n- Certeza: alta')])
})

it('duda si las fuentes son del mismo sitio, falta respaldo o no se sabe cuándo es', async () => {
  const ficha = { temas: [], andar: 'Un paseo', vigencia: 'siempre', meses: [], desde: '', hasta: '', sin_respaldo: [], problemas: [], repetido: 7 }
  const fichas = [ficha, { ...ficha, repetido: 99 }, { ...ficha, sin_respaldo: ['el año'] }, { ...ficha, vigencia: 'temporada', meses: [13] }, { ...ficha, problemas: ['invita a saltar una barrera'] }]
  const fetch = async () =>
    Response.json({
      type: 'message',
      content: [{ type: 'text', text: JSON.stringify({ hallazgos: fichas.map((f, i) => ({ ...f, numero: i + 1 })) }) }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 5, output_tokens: 6 },
    })
  const con = (...urls: string[]) => ({ titulo: 'T', avisos: [{ tipo: 'texto' as const, texto: '## T' }, ...urls.map((u) => cita(u) as Extract<Aviso, { tipo: 'cita' }>)] })
  const dos = con('https://a.es/1', 'https://b.es')
  const guardado = { id: 7, titulo: 'T', firme: true, quitado: false, caduca: HOY, avisos: [] }
  const { hallazgos, gasto } = await comprobar(
    new Anthropic({ apiKey: 'x', fetch }),
    [dos, con('https://a.es/1', 'https://www.a.es/2'), dos, dos, dos],
    peticion,
    HOY,
    [guardado],
  )
  expect(hallazgos.map((h) => h.reparos)).toEqual([[], ['Cita menos de dos sitios: hay que leer la página entera'], ['el año'], ['No queda claro cuándo es'], ['No se puede publicar así: invita a saltar una barrera']])
  expect(hallazgos.map((h) => h.repetido)).toEqual([guardado, null, guardado, guardado, guardado])
  expect(hallazgos[0].temas).toEqual(peticion.temas)
  expect(gasto).toEqual({ entrada: 5, salida: 6, busquedas: 0 })
})

it('un nombre de lugar o una planta no son una fuente de la historia', () => {
  const datos = ['https://www.gbif.org/occurrence/2', 'https://intranet.caib.es/opendatacataleg/en/dataset/lloc_anomenat', 'https://ideib.caib.es/geoserveis/rest/services/public/GOIB_Adreces_IB/MapServer/2']
  expect(cuantosSitios(['https://a.es/1', ...datos].map((u) => cita(u) as Extract<Aviso, { tipo: 'cita' }>))).toBe(1)
})

/** Cloudflare mantiene un objeto por nombre. Aquí duran lo que la prueba. */
const objetos = new Map<string, Buscador>()
beforeEach(() => objetos.clear())
let tareas: Promise<unknown>[] = []

const llamar = (cambio: Partial<Entorno> = {}, recuperar = false) => {
  const entorno = { DB: db, CLAUDE: 'grabado', MODELO: 'x', CONSULTAS_AL_DIA: 1, LIMITE: { limit: async () => ({ success: true }) }, ...cambio } as unknown as Entorno
  const ctx = { waitUntil: (p: Promise<unknown>) => tareas.push(p) } as unknown as DurableObjectState
  const getByName = (nombre: string) => {
    if (!objetos.has(nombre)) objetos.set(nombre, new Buscador(ctx, entorno))
    return { fetch: (url: string, init: RequestInit) => objetos.get(nombre)!.fetch(new Request(url, init) as never) }
  }
  entorno.BUSCADOR = { getByName } as unknown as DurableObjectNamespace
  const manana = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  const request = new Request('https://x.es/api/consulta', { method: 'POST', body: JSON.stringify({ ...peticion, desde: manana, hasta: manana, codigo: 'muestra', recuperar }) })
  return worker.fetch(request as Parameters<typeof worker.fetch>[0], entorno, {} as ExecutionContext)
}
const pedir = async (cambio: Partial<Entorno> = {}, recuperar = false) => {
  const respuesta = await llamar(cambio, recuperar)
  const cuerpo = await respuesta.text()
  await Promise.all(tareas.splice(0))
  return { estado: respuesta.status, cuerpo }
}

it('de punta a punta con la respuesta grabada: contesta, guarda y corta al llegar al tope', async () => {
  const { estado, cuerpo } = await pedir()
  expect(estado).toBe(200)
  expect(cuerpo.trimEnd().endsWith('{"tipo":"fin"}')).toBe(true)
  expect((await conocidos(db, PERE_GARAU)).map((h) => h.firme)).toEqual([true, true])
  expect(await consultas()).toEqual([
    {
      estado: 'hecha',
      motivo: null,
      nuevos: 2,
      dudosos: 0,
      uso: JSON.stringify({ respuesta: { entrada: 1000, salida: 200, busquedas: 0, cacheEscrita: 0, cacheLeida: 0 }, comprobacion: { entrada: 1000, salida: 200, busquedas: 0 } }),
    },
  ])
  // Lo mismo otra vez sale de la base, aunque ya no queden consultas y el objeto se haya apagado.
  objetos.clear()
  expect((await pedir()).cuerpo).toBe(cuerpo.replace(/^\n+/gm, ''))
  expect(await consultas()).toHaveLength(1)
  await db.prepare('UPDATE consultas SET terminada = terminada - ?').bind(12 * 3_600_000).run()
  expect(await pedir({}, true)).toEqual({ estado: 404, cuerpo: '{"motivo":"corte"}' })
  expect(await pedir()).toEqual({ estado: 429, cuerpo: '{"motivo":"tope"}' })
  expect((await pedir({ CONSULTAS_AL_DIA: '1' as unknown as number })).estado).toBe(429)
})

it('sigue aunque el móvil se vaya, y quien vuelve se engancha sin pagar otra', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  const lento = { CLAUDE: 'grabado-lento' as const }
  const avanzar = async (hasta: () => boolean) => {
    while (!hasta()) {
      await vi.advanceTimersByTimeAsync(1000)
      await new Promise(setImmediate)
    }
  }
  const lector = (await llamar(lento)).body!.getReader()
  await vi.advanceTimersByTimeAsync(5000)
  await lector.cancel()
  // Dos a la vez, además de la que se fue.
  const vueltas = await Promise.all([llamar(lento, true), llamar(lento)])
  const cuerpos = vueltas.map((r) => r.text())
  let listas = false
  void Promise.all([...cuerpos, ...tareas]).then(() => (listas = true))
  await avanzar(() => listas)
  vi.useRealTimers()
  for (const cuerpo of await Promise.all(cuerpos)) expect(cuerpo.trimEnd().endsWith('{"tipo":"fin"}')).toBe(true)
  expect((await consultas()).map((c) => c.estado)).toEqual(['hecha'])
  expect(await conocidos(db, PERE_GARAU)).toHaveLength(2)
  tareas = []
})

it('recuperar nunca empieza una búsqueda', async () => {
  expect(await pedir({}, true)).toEqual({ estado: 404, cuerpo: '{"motivo":"corte"}' })
  expect(await consultas()).toEqual([])
})

it('mientras Claude piensa, la conexión no se queda callada', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  let lista = false
  const respuesta = pedir({ CLAUDE: 'grabado-lento' }).finally(() => (lista = true))
  while (!lista) {
    await vi.advanceTimersByTimeAsync(1000)
    // La base y las huellas no usan estos relojes: hay que dejarles paso.
    await new Promise(setImmediate)
  }
  vi.useRealTimers()
  const { cuerpo } = await respuesta
  expect(/^\n*/.exec(cuerpo)![0].length).toBeGreaterThan(15)
  expect(cuerpo.trimEnd().endsWith('{"tipo":"fin"}')).toBe(true)
})

it('la búsqueda siguiente sabe todo lo guardado del pueblo', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.assign(crypto.subtle, { timingSafeEqual: () => true })
  await anotar({ ...firme, titulo: 'La mina' }, { ...firme, titulo: 'El pozo', reparos: [DELICADO] })
  const cuerpos: string[] = []
  vi.stubGlobal('fetch', async (_: unknown, init?: { body?: unknown }) => {
    cuerpos.push(String(init?.body))
    return Response.json({ type: 'error', error: { type: 'authentication_error', message: 'x' } }, { status: 401 })
  })
  await pedir({ CLAUDE: undefined, ANTHROPIC_API_KEY: 'x', CODIGO_FAMILIAR: 'muestra', CONSULTAS_AL_DIA: 100 })
  vi.unstubAllGlobals()
  const { content } = JSON.parse(cuerpos[0]).messages[0] as { content: string }
  expect(content).toContain('- La mina. Texto.')
  expect(content).toContain('- El pozo. Texto.')
})

it('sin base no se consulta', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const rota = { prepare: () => { throw new Error('caída') } } as unknown as D1Database
  expect(await pedir({ DB: rota })).toEqual({ estado: 503, cuerpo: '{"motivo":"sin-base"}' })
})

it('si falla la clave o el saldo, la web lo sabe', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  // Solo existe en Cloudflare.
  Object.assign(crypto.subtle, { timingSafeEqual: () => true })
  vi.stubGlobal('fetch', async () => Response.json({ type: 'error', error: { type: 'authentication_error', message: 'x' } }, { status: 401 }))
  const respuesta = await pedir({ CLAUDE: undefined, ANTHROPIC_API_KEY: 'x', CODIGO_FAMILIAR: 'muestra' })
  vi.unstubAllGlobals()
  expect(respuesta).toEqual({ estado: 200, cuerpo: '{"tipo":"error","motivo":"cuenta"}\n' })
  expect(await consultas()).toMatchObject([{ estado: 'cortada', motivo: 'cuenta', nuevos: 0, dudosos: 0 }])
})

it('un fallo inesperado contesta con su motivo, no con una página de error', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const roto = { limit: async () => Promise.reject(new Error('roto')) } as unknown as RateLimit
  const respuesta = await worker.fetch(
    new Request('https://x.es/api/consulta', { method: 'POST' }) as never,
    { CLAUDE: 'grabado', LIMITE: roto } as Entorno,
    {} as ExecutionContext,
  )
  expect([respuesta.status, await respuesta.json()]).toEqual([500, { motivo: 'servicio' }])
})

it('lo que no existe no se guarda, aunque _headers lo mande', async () => {
  const web = { fetch: async () => new Response('', { status: 404, headers: { 'cache-control': 'immutable' } }) } as unknown as Fetcher
  const respuesta = await worker.fetch(new Request('https://x.es/assets/a.js') as never, { ASSETS: web } as Entorno, {} as ExecutionContext)
  expect(respuesta.headers.get('cache-control')).toBe('no-store')
})

/** Hace de Claude: «traduce» añadiendo la lengua al título. */
const traductor = (responder = (texto: string, lengua: string) => texto.replace('## ', `## ${lengua} `)) => {
  const pedidas: string[] = []
  const fetch = async (_: unknown, init?: { body?: unknown }) => {
    const { content } = JSON.parse(String(init?.body)).messages[0] as { content: string }
    const [, lengua, texto] = /^Traduce al (\S+?),? [^]*?<ficha>\n([^]*)\n<\/ficha>$/.exec(content)!
    pedidas.push(lengua)
    return Response.json({ type: 'message', content: [{ type: 'text', text: responder(texto, lengua) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } })
  }
  return { pedidas, cliente: new Anthropic({ apiKey: 'x', fetch: fetch as typeof globalThis.fetch }) }
}
const titulo = async (idioma: 'es' | 'ca' | 'de') => (await publicados(db, PERE_GARAU, idioma, HOY)).map((h) => h.texto.split('\n')[0])

it('cualquiera lee lo firme y vigente, en su lengua cuando está traducido', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await anotar(firme, { ...firme, titulo: 'Delicado', reparos: [DELICADO] }, { ...firme, titulo: 'Pasado', vigencia: { tipo: 'fechas', desde: '2026-12-01', hasta: '2026-12-02' } })
  expect(await titulo('es')).toEqual(['## Muestra'])
  expect(await titulo('de')).toEqual([])
  const { pedidas, cliente } = traductor()
  await traducirPendientes(db, cliente, HOY)
  expect(pedidas).toHaveLength(5)
  expect(await titulo('de')).toEqual(['## alemán Muestra'])
  // Hecho una vez, no se vuelve a pagar.
  await traducirPendientes(db, cliente, HOY)
  expect(pedidas).toHaveLength(5)

  // Si otra búsqueda lo cambia, la traducción de antes se va y se hace otra.
  const [guardado] = (await conocidos(db, PERE_GARAU)).filter((h) => h.titulo === 'Muestra')
  await anotar({ ...firme, avisos: [{ tipo: 'texto', texto: '## Al día\nTexto.' }], repetido: guardado })
  expect(await titulo('de')).toEqual([])
  await traducirPendientes(db, cliente, HOY)
  expect(await titulo('de')).toEqual(['## alemán Al día'])
})

it('una traducción rota no se enseña ni se paga sin fin, y una caída no gasta intentos', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await anotar(firme)
  const caido = new Anthropic({ apiKey: 'x', fetch: async () => new Response('{}', { status: 529 }) })
  for (let i = 0; i < 4; i++) await expect(traducirPendientes(db, caido, HOY)).rejects.toThrow()
  const { pedidas, cliente } = traductor((texto, lengua) => (lengua === 'alemán' ? `Aquí va: ${texto}` : texto))
  for (let i = 0; i < 5; i++) await traducirPendientes(db, cliente, HOY)
  expect(await titulo('de')).toEqual([])
  expect(await titulo('ca')).toEqual(['## Muestra'])
  // Las cinco la primera vez; después, solo la que falta.
  expect(pedidas).toHaveLength(7)
})

it('lo que no se pudo comprobar sigue guardado y se comprueba después; lo que no se guardó, se rescata', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const espia = vi.spyOn(Anthropic.Messages.prototype, 'parse').mockRejectedValue(new Error('plazo agotado'))
  expect((await pedir()).estado).toBe(200)
  espia.mockRestore()
  expect((await conocidos(db, PERE_GARAU)).map((h) => h.firme)).toEqual([false, false])
  const cliente = new Anthropic({ apiKey: 'x', fetch: grabado as typeof globalThis.fetch })
  const hoy = hoyEnMallorca()
  const visibles = async () => (await publicados(db, PERE_GARAU, 'es', hoy)).length
  // Recién terminada, la deja en paz.
  await acabarPendientes(db, cliente, hoy)
  expect(await visibles()).toBe(0)
  const luego = Date.now() + 6 * 60_000
  await acabarPendientes(db, cliente, hoy, luego)
  expect(await visibles()).toBe(2)

  // Como quedaban antes las cortadas al comprobar: la respuesta, y ningún hallazgo.
  await db.batch([db.prepare('DELETE FROM hallazgos'), db.prepare("UPDATE consultas SET estado = 'cortada'")])
  await acabarPendientes(db, cliente, hoy, luego)
  expect(await visibles()).toBe(2)
  await acabarPendientes(db, cliente, hoy, luego)
  expect(await visibles()).toBe(2)
})

it('una respuesta sin guardar no se borra al pasar el plazo', async () => {
  const id = (await reservar(db, HOY, PERE_GARAU, peticion, 9))!
  await archivar(db, id, [{ tipo: 'fin' }], 1000, 0)
  await archivar(db, (await reservar(db, HOY, PERE_GARAU, peticion, 9))!, [{ tipo: 'fin' }], 9000, 10)
  expect(await db.prepare('SELECT respuesta FROM consultas WHERE id = ?').bind(id).first('respuesta')).toBe('[{"tipo":"fin"}]')
})

it('quitar pide la palabra, y recuperar una búsqueda no', async () => {
  Object.assign(crypto.subtle, { timingSafeEqual: (a: Uint8Array, b: Uint8Array) => a.every((x, i) => x === b[i]) })
  await anotar(con('Uno'))
  const [{ id }] = await conocidos(db, PERE_GARAU)
  const entorno = { DB: db, ANTHROPIC_API_KEY: 'x', CODIGO_FAMILIAR: 'Muestra', LIMITE: { limit: async () => ({ success: true }) } } as unknown as Entorno
  const retirar = async (cuerpo: object) => (await worker.fetch(new Request('https://x.es/api/quitar', { method: 'POST', body: JSON.stringify(cuerpo) }) as never, entorno, {} as ExecutionContext)).status
  expect(await retirar({ id })).toBe(401)
  expect(await retirar({ id, codigo: 'otra' })).toBe(401)
  expect(await retirar({ id: 'x', codigo: 'muestra' })).toBe(400)
  expect(await titulos()).toEqual(['Uno'])
  expect(await retirar({ id, codigo: 'muestra' })).toBe(204)
  expect(await titulos()).toEqual([])
  const real = { CLAUDE: undefined, ANTHROPIC_API_KEY: 'x', CODIGO_FAMILIAR: 'otra' }
  expect((await pedir(real, true)).estado).toBe(404)
  expect((await pedir(real)).estado).toBe(401)
})

it('la firma sale en la ficha', async () => {
  const id = (await reservar(db, HOY, PERE_GARAU, peticion, 9, 'Ana'))!
  await apuntar(db, id, PERE_GARAU, peticion, HOY, [con('Uno')] as never, uso)
  const [{ id: ficha }] = (await sinComprobar(db, id))!.fichas
  await clasificar(db, id, PERE_GARAU, HOY, [{ ...con('Uno'), id: ficha }], uso.respuesta)
  expect((await publicados(db, PERE_GARAU, 'es', HOY))[0].quien).toBe('Ana')
})

it('la lista de un pueblo se pide sin palabra', async () => {
  await anotar(firme)
  const pedirLista = (consulta: string, success = true) =>
    worker.fetch(new Request(`https://x.es/api/hallazgos?${consulta}`) as never, { DB: db, CONSULTAS_AL_DIA: '2', LIMITE_LECTURA: { limit: async () => ({ success }) } } as unknown as Entorno, {} as ExecutionContext)
  const respuesta = await pedirLista('pueblo=Pere+Garau&idioma=es')
  const [uno] = (await respuesta.json()) as object[]
  expect(respuesta.headers.get(CABECERA_QUEDAN)).toBe('si')
  for (const n of [1, 2]) await reservar(db, hoyEnMallorca(), PERE_GARAU, { ...peticion, desde: `2027-01-0${n}` }, 9)
  expect((await pedirLista('pueblo=Pere+Garau&idioma=es')).headers.get(CABECERA_QUEDAN)).toBe('no')
  // Ni los reparos ni nada de quien buscó.
  expect(Object.keys(uno).sort()).toEqual(['andar', 'compania', 'fuentes', 'id', 'temas', 'texto'])
  expect((await pedirLista('pueblo=Otro&idioma=es')).status).toBe(400)
  expect((await pedirLista('pueblo=Pere+Garau&idioma=xx')).status).toBe(400)
  expect((await pedirLista('pueblo=Pere+Garau&idioma=es', false)).status).toBe(429)
})

const FICHA = '## La mina\nTiene 48 m de galería.[1] Paró en mayo de 2024.[1] La abrió Pere Puig cerca de [[Sineu]].[2]\n- Dónde: Es Pou\n- Vigencia: todo el año'
const citas = [cita('https://a.es/1'), cita('https://b.es/2')] as Extract<Aviso, { tipo: 'cita' }>[]
const FUENTES = citas.map(({ url, titulo }) => ({ url, titulo }))
const UNA_FUENTE = FICHA.replace(/ La abrió.*\[2\]/, '')
const NO_ABRE = { type: 'web_fetch_tool_result_error', error_code: 'url_not_accessible' }
const RECORTADA = FICHA.replace(' Paró en mayo de 2024.[1]', '')

it('quien revisa solo puede quitar', () => {
  expect(soloRecorta(FICHA, RECORTADA)).toBe(true)
  expect(soloRecorta(FICHA, RECORTADA.replace('48', '46'))).toBe(false)
  expect(soloRecorta(FICHA, RECORTADA.replace('Pere', 'Joan'))).toBe(false)
  expect(soloRecorta(FICHA, RECORTADA.replace('[[Sineu]]', '[[Mina]]'))).toBe(false)
  expect(soloRecorta(FICHA, RECORTADA.replace('[2]', '[3]'))).toBe(false)
  expect(soloRecorta(FICHA, RECORTADA.replace('- Vigencia: todo el año', ''))).toBe(false)
  expect(soloRecorta(FICHA, '## La mina\n- Vigencia: todo el año')).toBe(false)
})
it('las citas vuelven a su sitio', () => {
  expect(enTexto(enAvisos(FICHA, FUENTES, citas))).toEqual({ texto: FICHA, fuentes: FUENTES })
})

describe('segunda revisión de lo dudoso', () => {
  const dudoso: Hallazgo = { ...firme, titulo: 'La mina', avisos: enAvisos(FICHA, FUENTES, citas), reparos: ['paró en mayo de 2024'] }
  const revisor = (veredicto: object, pagina: object = { type: 'web_fetch_result' }, url = 'https://a.es/1') => {
    const cuerpos: string[] = []
    const fetch = async (_: unknown, init?: { body?: unknown }) => {
      cuerpos.push(String(init?.body))
      const content = [{ type: 'server_tool_use', id: 'x', name: 'web_fetch', input: { url } }, { type: 'web_fetch_tool_result', tool_use_id: 'x', content: pagina }, { type: 'text', text: 'Leído.' }, { type: 'text', text: JSON.stringify(veredicto) }]
      return Response.json({ type: 'message', content, stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } })
    }
    return { cuerpos, cliente: new Anthropic({ apiKey: 'x', fetch: fetch as typeof globalThis.fetch }) }
  }
  const quedan = () => db.prepare('SELECT por_revisar FROM hallazgos').first('por_revisar')
  beforeEach(() => void vi.spyOn(console, 'log').mockImplementation(() => {}))

  it('lo delicado que se arregla al recortar se publica', async () => {
    await anotar({ ...dudoso, reparos: [DELICADO] })
    expect(await titulos()).toEqual([])
    await revisarDudoso(db, revisor({ sirve: true, quitado: ['x'], ficha: RECORTADA }).cliente, HOY)
    expect(await titulos()).toEqual(['La mina'])
  })
  it('deja lo que se sostiene al leer las páginas', async () => {
    await anotar(dudoso)
    const { cuerpos, cliente } = revisor({ sirve: true, quitado: ['paró en mayo de 2024'], ficha: RECORTADA }, { type: 'web_fetch_tool_result_error', error_code: 'url_not_accessible' })
    await revisarDudoso(db, cliente, HOY)
    // Los fragmentos también son prueba: hay páginas que no se dejan abrir.
    expect(JSON.parse(cuerpos[0]).messages[0].content).toContain('https://a.es/1\n  «f»\nhttps://b.es/2')
    expect((await publicados(db, PERE_GARAU, 'es', HOY)).map((h) => h.texto)).toEqual([RECORTADA])
    await revisarDudoso(db, cliente, HOY)
    expect(cuerpos).toHaveLength(1)
  })
  it.each([
    ['si no sirve, no se insiste', { sirve: false, quitado: [], ficha: '' }, undefined, 0],
    ['si se queda con un solo sitio y no se abrió, tampoco', { sirve: true, quitado: ['x'], ficha: UNA_FUENTE }, NO_ABRE, 0],
    ['si añade algo, se repite una vez', { sirve: true, quitado: [], ficha: RECORTADA.replace('48', '50') }, undefined, 1],
  ])('%s', async (_, veredicto, pagina, intentos) => {
    await anotar(dudoso)
    await revisarDudoso(db, revisor(veredicto, pagina).cliente, HOY)
    // Sigue publicado, tal como llegó.
    expect((await publicados(db, PERE_GARAU, 'es', HOY)).map((h) => h.texto)).toEqual([FICHA])
    expect(await quedan()).toBe(intentos)
  })
  it('basta una página citada si se ha abierto, y tiene que ser la que se cita', async () => {
    const veredicto = { sirve: true, quitado: ['x'], ficha: UNA_FUENTE }
    await anotar(dudoso)
    await revisarDudoso(db, revisor(veredicto, undefined, 'https://b.es/2').cliente, HOY)
    expect((await publicados(db, PERE_GARAU, 'es', HOY)).map((h) => h.texto)).toEqual([FICHA])
    await db.prepare('DELETE FROM hallazgos').run()
    await anotar({ ...dudoso, avisos: enAvisos(UNA_FUENTE, FUENTES, citas) })
    await revisarDudoso(db, revisor(veredicto).cliente, HOY)
    expect((await publicados(db, PERE_GARAU, 'es', HOY)).map((h) => h.texto)).toEqual([UNA_FUENTE])
  })
  it('no abre las fichas del nomenclátor, del callejero ni de GBIF', async () => {
    await anotar({ ...dudoso, avisos: [...enAvisos(UNA_FUENTE, FUENTES, citas), cita('https://www.gbif.org/occurrence/2'), cita('https://ideib.caib.es/geoserveis/rest/services/public/GOIB_Adreces_IB/MapServer/2')] })
    const { cuerpos, cliente } = revisor({ sirve: false, quitado: [], ficha: '' })
    await revisarDudoso(db, cliente, HOY)
    const { content } = JSON.parse(cuerpos[0]).messages[0] as { content: string }
    expect(content).toContain('occurrence/2 (no abrir)')
    expect(content).toContain('MapServer/2 (no abrir)')
  })
  it('si lo único citado es un PDF no gasta, y una caída no quita intentos', async () => {
    await anotar({ ...dudoso, avisos: [texto('## La mina\nTexto.'), cita('https://a.es/1.pdf'), texto('\n- Vigencia: todo el año')] })
    const { cuerpos, cliente } = revisor({})
    await revisarDudoso(db, cliente, HOY)
    expect([cuerpos.length, await quedan()]).toEqual([0, 0])

    await db.prepare('DELETE FROM hallazgos').run()
    await anotar(dudoso)
    const caido = new Anthropic({ apiKey: 'x', fetch: async () => new Response('{}', { status: 529 }) })
    await expect(revisarDudoso(db, caido, HOY)).rejects.toThrow()
    expect(await quedan()).toBe(2)
  })
})
