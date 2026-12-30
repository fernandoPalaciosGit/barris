import type Anthropic from '@anthropic-ai/sdk'
import type { Aviso, Busqueda } from '../src/consulta/protocolo.ts'
import type { Gasto } from './almacen.ts'
import { buscarPistas, HERRAMIENTAS, rotulo } from './pistas.ts'
import { BUSQUEDAS_WEB, mensaje, SISTEMA } from './prompt.ts'

/** Peticiones a la API por consulta. */
const MAX_VUELTAS = 7

type Opciones = {
  cliente: Anthropic
  modelo: string
  hoy: string
  senal: AbortSignal
  /** Lo que ya se conoce de la barriada, para no repetirlo. */
  sabido: string[]
  /** Se va sumando aquí, para saber lo gastado aunque la consulta se corte. */
  gasto: Gasto
}

/** Pregunta a Claude con búsqueda web y fuentes con coordenadas, y va contando lo que hace. */
export async function* consultar(peticion: Busqueda, { cliente, modelo, hoy, senal, sabido, gasto }: Opciones): AsyncGenerator<Aviso> {
  const mensajes: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: 'user', content: mensaje(peticion, hoy, sabido) }]

  for (let vuelta = 1; vuelta <= MAX_VUELTAS; vuelta++) {
    const flujo = cliente.beta.messages.stream(
      {
        model: modelo,
        max_tokens: 16_000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        // Cada vuelta reenvía todo lo anterior: leído de la caché cuesta una pequeña parte.
        cache_control: { type: 'ephemeral' },
        system: SISTEMA,
        tools: [
          ...HERRAMIENTAS,
          {
            type: 'web_search_20260318',
            name: 'web_search',
            // Al llamarla sin código de por medio, la cuenta sigue de una vuelta a otra: es el tope de toda la consulta.
            max_uses: BUSQUEDAS_WEB,
            // Por defecto Claude filtra los resultados con código, y lo que lee así puede llegar sin cita. Sin cita no se publica.
            allowed_callers: ['direct'],
            user_location: { type: 'approximate', city: 'Palma', region: 'Illes Balears', country: 'ES', timezone: 'Europe/Madrid' },
          },
        ],
        messages: mensajes,
      },
      { signal: senal },
    )

    // La API puede mandar las citas antes que la frase a la que pertenecen: se dicen al cerrar el bloque, detrás de su texto.
    let citas: Aviso[] = []
    for await (const evento of flujo) {
      if (evento.type === 'content_block_delta') {
        if (evento.delta.type === 'text_delta') yield { tipo: 'texto', texto: evento.delta.text }
        if (evento.delta.type === 'citations_delta') {
          const { citation } = evento.delta
          const url = citation.type === 'web_search_result_location' ? citation.url : citation.type === 'search_result_location' ? citation.source : null
          if (url) citas.push({ tipo: 'cita', url, titulo: ('title' in citation && citation.title) || url, fragmento: ('cited_text' in citation && citation.cited_text) || '' })
        }
      }
      if (evento.type === 'content_block_stop') {
        yield* citas
        citas = []
        const bloque = flujo.currentMessage?.content[evento.index]
        if (bloque?.type === 'server_tool_use' && bloque.name === 'web_search') {
          const { query } = bloque.input as { query?: unknown }
          if (typeof query === 'string') yield { tipo: 'busca', consulta: query }
        }
        if (bloque?.type === 'tool_use') {
          const consulta = rotulo(bloque.name, bloque.input, peticion.idioma)
          if (consulta) yield { tipo: 'busca', consulta }
        }
      }
    }

    const final = await flujo.finalMessage()
    gasto.entrada += final.usage.input_tokens
    gasto.salida += final.usage.output_tokens
    gasto.busquedas += final.usage.server_tool_use?.web_search_requests ?? 0
    gasto.cacheEscrita = (gasto.cacheEscrita ?? 0) + (final.usage.cache_creation_input_tokens ?? 0)
    gasto.cacheLeida = (gasto.cacheLeida ?? 0) + (final.usage.cache_read_input_tokens ?? 0)
    if (final.stop_reason === 'end_turn') return yield { tipo: 'fin' }
    if (final.stop_reason === 'refusal') return yield { tipo: 'error', motivo: 'rechazo' }
    if (final.stop_reason !== 'pause_turn' && final.stop_reason !== 'tool_use') return yield { tipo: 'error', motivo: 'corte' }
    mensajes.push({ role: 'assistant', content: final.content })
    if (final.stop_reason === 'pause_turn') continue

    // Una búsqueda pedida a la vez que una pista se hace en la petición siguiente, y la API solo la admite sin texto añadido.
    const pendiente = final.content.some((b) => b.type === 'server_tool_use' && !final.content.some((r) => 'tool_use_id' in r && r.tool_use_id === b.id))
    // Se avisa en las dos últimas, por si en la primera quedaba una búsqueda pendiente.
    const ultima = vuelta >= MAX_VUELTAS - 2
    const resultados = await Promise.all(
      final.content
        .filter((b) => b.type === 'tool_use')
        .map(async ({ id, name, input }) => ({
          type: 'tool_result' as const,
          tool_use_id: id,
          ...(await buscarPistas(name, input, peticion.pueblo, senal)),
        })),
    )
    const aviso = { type: 'text' as const, text: 'No quedan más búsquedas. Escribe ya la respuesta con lo que tienes.' }
    // Se le dice, y no se le quita la herramienta: cambiarla obligaría a pagar otra vez todo lo que ya está en la caché.
    const sinWeb = { type: 'text' as const, text: 'No busques más en la web. Te quedan los nombres de lugar y las especies.' }
    const extra = pendiente ? [] : ultima ? [aviso] : gasto.busquedas >= BUSQUEDAS_WEB ? [sinWeb] : []
    mensajes.push({ role: 'user', content: [...resultados, ...extra] })
  }
  yield { tipo: 'error', motivo: 'corte' }
}
