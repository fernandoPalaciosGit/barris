import { expect, it } from 'vitest'
import { leerAvisos } from './preguntar.ts'
import { enPropuestas, sumar, VACIA } from './respuesta.ts'

it('recompone las líneas partidas por la red', async () => {
  const bytes = new TextEncoder().encode('{"tipo":"texto","texto":"Artà"}\n{"tipo":"fin"}\n')
  const cuerpo = new ReadableStream<Uint8Array>({
    start(c) {
      // 29 cae en medio de la «à», que ocupa dos bytes.
      c.enqueue(bytes.slice(0, 29))
      c.enqueue(bytes.slice(29))
      c.close()
    },
  })
  const avisos = []
  for await (const aviso of leerAvisos(cuerpo)) avisos.push(aviso)
  expect(avisos).toEqual([{ tipo: 'texto', texto: 'Artà' }, { tipo: 'fin' }])
})

it('lee las propuestas y numera cada fuente una vez', () => {
  const cita = { tipo: 'cita', url: 'https://a.es', titulo: 'A', fragmento: 'a' } as const
  const r = [
    { tipo: 'texto', texto: '## Título\nUn párrafo.' } as const,
    cita,
    cita,
    { tipo: 'texto', texto: '\n- Andar: 2 km' } as const,
    { tipo: 'cita', url: 'javascript:alert(1)', titulo: 'mala', fragmento: '' } as const,
    { tipo: 'fin' } as const,
  ].reduce(sumar, VACIA)
  expect(r.fuentes).toHaveLength(1)
  expect(r.estado).toBe('lista')
  expect(enPropuestas(r.texto)).toEqual([{ titulo: 'Título', parrafos: ['Un párrafo.[1]'], datos: [['Andar', '2 km']] }])
})
