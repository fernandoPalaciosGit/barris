import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TEMAS } from '@pobles/textos'
import { avisoDe } from '../consulta/avisos.ts'
import { type Aviso, type Busqueda } from '../consulta/protocolo.ts'
import { es } from '../idiomas/es.ts'
import { leerPalabra, olvidarPalabra } from '../palabra.ts'
import { useConsultas } from './useConsultas.ts'

const BUSQUEDA: Busqueda = { pueblo: 'Sineu', desde: '2027-01-02', hasta: '2027-01-03', compania: 'En pareja', andar: 'Un paseo', temas: [TEMAS[0]], hondura: 'A fondo', idioma: 'es' }
const lineas = (...avisos: Aviso[]) => avisos.map((a) => JSON.stringify(a) + '\n').join('')

beforeEach(() => {
  localStorage.clear()
  olvidarPalabra()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Busca con la palabra «muestra» y devuelve cómo queda. */
const buscar = async (respuesta: () => Response | Promise<Response>) => {
  vi.stubGlobal('fetch', async () => respuesta())
  const { result } = renderHook(() => useConsultas())
  act(() => void result.current.lanzar('Sineu', BUSQUEDA, { codigo: 'muestra', quien: '' }))
  await waitFor(() => expect(result.current.consultas.Sineu.error ?? (result.current.consultas.Sineu.respuesta.estado !== 'en-curso')).toBeTruthy())
  return result.current
}

it('si el móvil no deja guardar nada, la respuesta llega igual', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('lleno', 'QuotaExceededError')
  })
  const { consultas } = await buscar(() => new Response(lineas({ tipo: 'texto', texto: '## Uno' }, { tipo: 'fin' })))
  expect(consultas.Sineu).toMatchObject({ respuesta: { texto: '## Uno', estado: 'lista' } })
  expect(consultas.Sineu.error).toBeUndefined()
  // Al menos hasta cerrar la página.
  expect(leerPalabra()).toBe('muestra')
})

it('la palabra se recuerda cuando el servidor la acepta, y se olvida si deja de valer', async () => {
  await buscar(() => Response.json({ motivo: 'codigo' }, { status: 401 }))
  expect(leerPalabra()).toBe('')
  await buscar(() => new Response(lineas({ tipo: 'fin' })))
  expect(localStorage.getItem('barris:codigo')).toBe('muestra')
  const cuerpos: { codigo?: string }[] = []
  vi.stubGlobal('fetch', async (_: string, { body }: { body: string }) => (cuerpos.push(JSON.parse(body)), Response.json({ motivo: 'codigo' }, { status: 401 })))
  const { result } = renderHook(() => useConsultas())
  expect(result.current.conocida).toBe(true)
  act(() => void result.current.lanzar('Sineu', BUSQUEDA, { quien: '' }))
  await waitFor(() => expect(result.current.conocida).toBe(false))
  expect(cuerpos.map((c) => c.codigo)).toEqual(['muestra'])
})

it('una línea ilegible no se lleva las demás', async () => {
  const cuerpo = lineas({ tipo: 'texto', texto: '## Uno' }) + '{roto\n' + lineas({ tipo: 'texto', texto: ' y dos' }, { tipo: 'fin' })
  const { consultas } = await buscar(() => new Response(cuerpo))
  expect(consultas.Sineu.respuesta).toMatchObject({ texto: '## Uno y dos', estado: 'lista' })
})

it.each([
  ['sin red', () => Promise.reject(new TypeError('Failed to fetch')), 'red'],
  ['una página de error', () => new Response('<h1>1101</h1>', { status: 500 }), 'servicio'],
  ['el tope del día', () => Response.json({ motivo: 'tope' }, { status: 429 }), 'tope'],
])('%s se explica con su motivo', async (_, respuesta, motivo) => {
  expect((await buscar(respuesta)).consultas.Sineu.error).toBe(motivo)
})

it('una respuesta cortada recuerda por qué', async () => {
  const { consultas } = await buscar(() => new Response(lineas({ tipo: 'error', motivo: 'cuenta' })))
  expect(consultas.Sineu.respuesta).toMatchObject({ estado: 'cortada', motivo: 'cuenta' })
  expect(avisoDe('cuenta', es)).toContain('saldo')
})

const abierta = (texto: string) => new Response(new ReadableStream({ start: (c) => (c.enqueue(new TextEncoder().encode(texto)), setTimeout(() => c.error(new TypeError('Load failed')), 10)) }))

it('si se corta la conexión, vuelve a engancharse sin empezar otra', async () => {
  const pedidas: { recuperar?: boolean }[] = []
  const respuestas = [() => abierta(lineas({ tipo: 'texto', texto: '## A me' })), () => new Response(lineas({ tipo: 'texto', texto: '## A medias' }, { tipo: 'fin' }))]
  vi.stubGlobal('fetch', async (_: string, { body }: { body: string }) => {
    pedidas.push(JSON.parse(body))
    return respuestas.shift()!()
  })
  const { result } = renderHook(() => useConsultas())
  act(() => void result.current.lanzar('Sineu', BUSQUEDA, { codigo: 'muestra', quien: '' }))
  await waitFor(() => expect(result.current.consultas.Sineu.cerrada).toBe(true), { timeout: 3000 })
  expect(result.current.consultas.Sineu.respuesta).toMatchObject({ texto: '## A medias', estado: 'lista' })
  expect(pedidas.map((p) => p.recuperar)).toEqual([undefined, true])
  expect(localStorage.getItem('barris:busqueda')).toBeNull()
})

const pendiente = (hace: number) => {
  localStorage.setItem('barris:busqueda', JSON.stringify({ id: 'Sineu', busqueda: BUSQUEDA, empezada: Date.now() - hace }))
}

it('si el móvil cerró la página, al abrirla recupera la búsqueda aunque no sepa la palabra', async () => {
  pendiente(60_000)
  const fetch = vi.fn<(url: string, init: { body: string }) => Promise<Response>>(async () => new Response(lineas({ tipo: 'texto', texto: '## Uno' }, { tipo: 'fin' })))
  vi.stubGlobal('fetch', fetch)
  const { result } = renderHook(() => useConsultas())
  await waitFor(() => expect(result.current.consultas.Sineu?.cerrada).toBe(true))
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ ...BUSQUEDA, recuperar: true })
  expect(leerPalabra()).toBe('')
})

it('si ya no está, lo dice y no insiste', async () => {
  pendiente(60_000)
  const fetch = vi.fn(async () => Response.json({ motivo: 'corte' }, { status: 404 }))
  vi.stubGlobal('fetch', fetch)
  const { result } = renderHook(() => useConsultas())
  await waitFor(() => expect(result.current.consultas.Sineu?.error).toBe('corte'))
  expect(result.current.buscandoEn).toBeUndefined()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(localStorage.getItem('barris:busqueda')).toBeNull()
})

it('una de ayer no se retoma', () => {
  pendiente(13 * 3_600_000)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  renderHook(() => useConsultas())
  expect(fetch).not.toHaveBeenCalled()
})
