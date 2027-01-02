import type { Busqueda } from '../src/consulta/protocolo.ts'

/**
 * Hace de API de Claude en local y en las vistas previas: responde siempre lo mismo, con el formato real
 * y sin gastar. El texto es de muestra a propósito.
 */
const bloque = (texto: string, url?: string) => ({ texto, url })
const RESPUESTA = [
  bloque('## Hallazgo de muestra\n- En breve: una ficha inventada para probar cómo se ve\n'),
  bloque('Texto de muestra con una fuente', 'https://example.com/uno'),
  bloque(' y con otra distinta.', 'https://example.org/dos'),
  bloque('\n- Dónde: un lugar inventado\n- Andar: 1 km, llano\n- Vigencia: todo el año\n- Cuándo: el primer día por la mañana\n- Certeza: es una muestra\n\n'),
  bloque('## Segunda muestra\n- En breve: otra ficha inventada, con una sola fuente\n'),
  bloque('Este solo tiene una fuente, así que se publica y se revisa después.', 'https://example.com/tres'),
  bloque('\n- Dónde: otro lugar inventado\n- Vigencia: de noviembre a enero\n- Cuándo: el último día\n- Certeza: es una muestra'),
]

const uso = { input_tokens: 1000, output_tokens: 200 }
const mensaje = { id: 'msg_muestra', type: 'message', role: 'assistant', model: 'muestra', content: [], stop_reason: null, stop_sequence: null, usage: uso }

const eventos = [
  { type: 'message_start', message: mensaje },
  ...RESPUESTA.flatMap(({ texto, url }, index) => [
    { type: 'content_block_start', index, content_block: { type: 'text', text: '', citations: [] } },
    { type: 'content_block_delta', index, delta: { type: 'text_delta', text: texto } },
    ...(url
      ? [
          {
            type: 'content_block_delta',
            index,
            delta: { type: 'citations_delta', citation: { type: 'web_search_result_location', url, title: 'Fuente de muestra', encrypted_index: '', cited_text: 'Fragmento de muestra' } },
          },
        ]
      : []),
    { type: 'content_block_stop', index },
  ]),
  { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: uso },
  { type: 'message_stop' },
]

const ficha = { temas: ['Naturaleza escondida'] satisfies Busqueda['temas'], andar: 'Casi nada', desde: '', hasta: '', sin_respaldo: [], problemas: [], repetido: 0 }
const FICHAS = {
  hallazgos: [
    { ...ficha, numero: 1, vigencia: 'siempre', meses: [] },
    { ...ficha, numero: 2, vigencia: 'temporada', meses: [11, 12, 1] },
  ],
}

export const grabado = async (_url: unknown, init?: { body?: unknown }): Promise<Response> => {
  const { stream } = JSON.parse(String(init?.body)) as { stream?: boolean }
  if (!stream) return Response.json({ ...mensaje, content: [{ type: 'text', text: JSON.stringify(FICHAS) }], stop_reason: 'end_turn' })
  return new Response(eventos.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  })
}

/** Más de lo que aguanta callada cualquier conexión: comprueba en un móvil de verdad que la búsqueda no se corta. */
const SILENCIO_MS = 40_000

export const grabadoLento: typeof grabado = async (url, init) => {
  if (String(init?.body).includes('"stream":true')) await new Promise((listo) => setTimeout(listo, SILENCIO_MS))
  return grabado(url, init)
}
