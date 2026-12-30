// @vitest-environment node
import Anthropic from '@anthropic-ai/sdk'
import { afterEach, expect, it, vi } from 'vitest'
import type { Aviso, Busqueda } from '../src/consulta/protocolo.ts'
import { BARRIADAS } from '../src/pueblos/pueblos.ts'
import { consultar } from './consultar.ts'
import { BUSQUEDAS_WEB, mensaje, SISTEMA } from './prompt.ts'

const peticion: Busqueda = {
  pueblo: 'Pere Garau',
  desde: '2027-01-02',
  hasta: '2027-01-03',
  compania: 'Con mis padres',
  andar: 'Un paseo',
  temas: ['Raíces y linajes'],
  hondura: 'Con su historia', idioma: 'es',
}

const sse = (eventos: { type: string }[]) =>
  new Response(eventos.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  })
const inicio = {
  type: 'message_start',
  message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } },
}
const final = (stop_reason: string) => [
  { type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 1 } },
  { type: 'message_stop' },
]
const busqueda = [
  { type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 's', name: 'web_search', input: {} } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"Pere Garau molins"}' } },
  { type: 'content_block_stop', index: 0 },
]
const texto = [
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: [] } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '## Molinos' } },
  {
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'citations_delta', citation: { type: 'web_search_result_location', url: 'https://a.es', title: 'A', encrypted_index: 'z', cited_text: 'c' } },
  },
  { type: 'content_block_stop', index: 0 },
]

const recoger = async (gasto = { entrada: 0, salida: 0, busquedas: 0 }) => {
  const avisos: Aviso[] = []
  const opciones = {
    cliente: new Anthropic({ apiKey: 'prueba' }),
    modelo: 'claude-opus-5-6',
    hoy: '2026-12-27',
    senal: new AbortController().signal,
    sabido: ['Algo conocido'],
    gasto,
  }
  for await (const aviso of consultar(peticion, opciones)) avisos.push(aviso)
  return avisos
}

afterEach(() => vi.unstubAllGlobals())

it('sigue tras una pausa y cuenta búsquedas, texto y citas', async () => {
  const cuerpos: { messages: { role: string }[]; model: string }[] = []
  const respuestas = [sse([inicio, ...busqueda, ...final('pause_turn')]), sse([inicio, ...texto, ...final('end_turn')])]
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    cuerpos.push(JSON.parse(init.body))
    return respuestas.shift()
  })
  expect(await recoger()).toEqual([
    { tipo: 'busca', consulta: 'Pere Garau molins' },
    { tipo: 'texto', texto: '## Molinos' },
    { tipo: 'cita', url: 'https://a.es', titulo: 'A', fragmento: 'c' },
    { tipo: 'fin' },
  ])
  expect(cuerpos.map((c) => c.messages.map((m) => m.role))).toEqual([['user'], ['user', 'assistant']])
})

it('guarda en caché lo que reenvía y apunta su gasto', async () => {
  const usage = { input_tokens: 3, output_tokens: 1, cache_creation_input_tokens: 20, cache_read_input_tokens: 100 }
  const conCache = { ...inicio, message: { ...inicio.message, usage } }
  const cuerpos: { cache_control?: unknown }[] = []
  const respuestas = [sse([conCache, ...busqueda, ...final('pause_turn')]), sse([conCache, ...texto, ...final('end_turn')])]
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    cuerpos.push(JSON.parse(init.body))
    return respuestas.shift()
  })
  const gasto = { entrada: 0, salida: 0, busquedas: 0 }
  await recoger(gasto)
  expect(cuerpos.map((c) => c.cache_control)).toEqual([{ type: 'ephemeral' }, { type: 'ephemeral' }])
  expect(gasto).toEqual({ entrada: 6, salida: 2, busquedas: 0, cacheEscrita: 40, cacheLeida: 200 })
})

it('avisa si la respuesta se rechaza o se corta', async () => {
  vi.stubGlobal('fetch', async () => sse([inicio, ...final('refusal')]))
  expect(await recoger()).toEqual([{ tipo: 'error', motivo: 'rechazo' }])
  vi.stubGlobal('fetch', async () => sse([inicio, ...texto, ...final('max_tokens')]))
  expect((await recoger()).at(-1)).toEqual({ tipo: 'error', motivo: 'corte' })
})

it('busca pistas cuando Claude las pide y devuelve el resultado citable', async () => {
  const pide = [
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't', name: 'buscar_toponimos', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"valores":["alzin"]}' } },
    { type: 'content_block_stop', index: 0 },
  ]
  const cita = [
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: [] } },
    {
      type: 'content_block_delta',
      index: 0,
      delta: {
        type: 'citations_delta',
        citation: { type: 'search_result_location', source: 'https://n.es', title: 'N', cited_text: 'c', search_result_index: 0, start_block_index: 0, end_block_index: 1 },
      },
    },
    { type: 'content_block_stop', index: 0 },
  ]
  const respuestas = [sse([inicio, ...pide, ...final('tool_use')]), sse([inicio, ...cita, ...final('end_turn')])]
  const cuerpos: { messages: { role: string; content: unknown }[] }[] = []
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    if (new URL(url).host === 'ideib.caib.es') {
      if (!url.includes('NGIB')) return Response.json({ features: [] })
      return Response.json({ features: [{ attributes: { GRAFIA: "s'Alzinar", TIPUS_LOCAL: 3009 }, geometry: { x: 3.1, y: 39.6 } }] })
    }
    cuerpos.push(JSON.parse(init.body))
    return respuestas.shift()
  })
  expect(await recoger()).toEqual([
    { tipo: 'busca', consulta: 'Nombres de lugar: alzin' },
    { tipo: 'cita', url: 'https://n.es', titulo: 'N', fragmento: 'c' },
    { tipo: 'fin' },
  ])
  expect(cuerpos[1].messages.at(-1)).toMatchObject({
    role: 'user',
    content: [{ type: 'tool_result', tool_use_id: 't', content: [{ content: [{ text: "s'Alzinar (paraje): 39.6000, 3.1000" }] }] }],
  })
})

it('al gastar las búsquedas web se lo dice a Claude, con las mismas herramientas para no perder la caché', async () => {
  const pide = [
    // Sin valores válidos no sale a la red.
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't', name: 'buscar_toponimos', input: {} } },
    { type: 'content_block_stop', index: 0 },
  ]
  const respuestas = [sse([inicio, ...pide, ...final('tool_use')]), sse([inicio, ...texto, ...final('end_turn')])]
  const cuerpos: { tools: unknown; messages: { content: unknown }[] }[] = []
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    cuerpos.push(JSON.parse(init.body))
    return respuestas.shift()
  })
  await recoger({ entrada: 0, salida: 0, busquedas: BUSQUEDAS_WEB })
  expect(cuerpos[1].messages.at(-1)!.content).toMatchObject([{ type: 'tool_result' }, { type: 'text', text: expect.stringContaining('No busques más en la web') }])
  expect(cuerpos[1].tools).toEqual(cuerpos[0].tools)
})

it('las instrucciones hablan de barriadas de Palma, no de pueblos', () => {
  for (const { nombre } of BARRIADAS) expect(SISTEMA).toContain(nombre)
  expect(SISTEMA).not.toMatch(/pueblo|municipios|Aeroport/)
  const texto = mensaje({ ...peticion, pueblo: 'Bons Aires i Arxiduc' }, '2026-12-27', [])
  expect(texto).toContain('Barriada: Bons Aires i Arxiduc\nZonas que la forman: Bons Aires; Plaça de Toros; Arxiduc\n')
})

it('busca en la web sin código de por medio, para que los datos lleguen con cita', async () => {
  const cuerpos: { tools: unknown[] }[] = []
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    cuerpos.push(JSON.parse(init.body))
    return sse([inicio, ...texto, ...final('end_turn')])
  })
  await recoger()
  expect(cuerpos[0].tools).toContainEqual(expect.objectContaining({ name: 'web_search', allowed_callers: ['direct'], max_uses: BUSQUEDAS_WEB }))
})

it('con una búsqueda web a medias devuelve solo las pistas, sin texto añadido', async () => {
  const mezcla = [
    ...busqueda,
    { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 't', name: 'buscar_toponimos', input: {} } },
    { type: 'content_block_stop', index: 1 },
  ]
  const respuestas = [sse([inicio, ...mezcla, ...final('tool_use')]), sse([inicio, ...texto, ...final('end_turn')])]
  const cuerpos: { messages: { content: { type: string }[] }[] }[] = []
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    cuerpos.push(JSON.parse(init.body))
    return respuestas.shift()
  })
  await recoger({ entrada: 0, salida: 0, busquedas: BUSQUEDAS_WEB })
  expect(cuerpos[1].messages.at(-1)!.content.map((b) => b.type)).toEqual(['tool_result'])
})

it('pone cada cita detrás de su frase, aunque llegue antes', async () => {
  const [abre, frase, cita, cierra] = texto
  vi.stubGlobal('fetch', async () => sse([inicio, abre, cita, frase, cierra, ...final('end_turn')]))
  expect((await recoger()).map((a) => a.tipo)).toEqual(['texto', 'cita', 'fin'])
})
