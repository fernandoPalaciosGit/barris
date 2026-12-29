// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import mapa from '../src/pueblos/pueblos.json' with { type: 'json' }
import { buscarPistas } from './pistas.ts'
import { contorno } from './zona.ts'

const senal = new AbortController().signal
afterEach(() => vi.unstubAllGlobals())

const responde = (cuerpo: object, status = 200) => {
  const urls: URL[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(new URL(url))
    return Response.json(cuerpo, { status })
  })
  return urls
}

it('cada contorno cae en Palma, cerrado, antihorario y con tamaño admitido por GBIF', () => {
  for (const { nombre } of mapa.pueblos) {
    const anillo = contorno(nombre)
    expect(anillo.at(-1)).toEqual(anillo[0])
    const area = anillo.slice(1).reduce((s, [x, y], i) => s + anillo[i][0] * y - x * anillo[i][1], 0)
    expect(area).toBeGreaterThan(0)
    for (const [lon, lat] of anillo) {
      expect(lon > 2.55 && lon < 2.86 && lat > 39.47 && lat < 39.68).toBe(true)
    }
    expect(anillo.join(',').length).toBeLessThan(1500)
  }
  // La plaza de Pere Garau queda dentro de su barriada.
  const [lons, lats] = [0, 1].map((i) => contorno('Pere Garau').map((p) => p[i]))
  expect(Math.min(...lons) < 2.6633 && Math.max(...lons) > 2.6633 && Math.min(...lats) < 39.5745 && Math.max(...lats) > 39.5745).toBe(true)
})

it('escapa el apóstrofo y usa la grafía del nomenclátor', async () => {
  const urls = responde({ features: [] })
  expect(await buscarPistas('buscar_toponimos', { valores: ["n'Arb"] }, 'Sa Pobla', senal)).toEqual({ content: 'Sin resultados en Sa Pobla.' })
  expect(urls[0].searchParams.get('where')).toMatch(/^MUNICIPI LIKE 'sa Pobla' .*LIKE '%N''ARB%'\)$/)
  await buscarPistas('buscar_toponimos', { valores: ['molí'] }, 'Santanyí', senal)
  expect(urls[1].searchParams.get('where')).toMatch(/^MUNICIPI LIKE 'Santany_' .*'%MOLÍ%'\)$/)
})

it('no consulta con valores raros', async () => {
  const urls = responde({})
  for (const valores of [[], ["%' OR 1=1"], ['a'], 'alzin', Array(7).fill('alzin')]) {
    expect((await buscarPistas('buscar_toponimos', { valores }, 'Petra', senal)).is_error).toBe(true)
  }
  expect((await buscarPistas('buscar_especies', { valores: ['todo'] }, 'Petra', senal)).is_error).toBe(true)
  expect((await buscarPistas('otra', { valores: ['alzin'] }, 'Petra', senal)).is_error).toBe(true)
  expect(urls).toHaveLength(0)
})

it('agrupa observaciones y calla las especies amenazadas y las imprecisas', async () => {
  const en = (key: number, decimalLatitude: number, extra = {}) => ({ key, decimalLatitude, decimalLongitude: 2.9, year: 2020 + key, ...extra })
  responde({
    results: [en(1, 39.55), en(2, 39.501), en(3, 39.502), en(4, 39.6, { iucnRedListCategory: 'EN' }), en(5, 39.6, { coordinateUncertaintyInMeters: 5000 })],
  })
  const { content } = await buscarPistas('buscar_especies', { valores: ['Arbutus unedo'] }, 'Pere Garau', senal)
  expect(content).toMatchObject([
    {
      source: 'https://www.gbif.org/occurrence/2',
      content: [
        { text: '2 observaciones de Arbutus unedo en torno a 39.5015, 2.9000, con margen de hasta 1 km' },
        { text: '1 observación de Arbutus unedo en torno a 39.5500, 2.9000, con margen de hasta 1 km' },
        { text: 'Observación más reciente de Arbutus unedo en Pere Garau: 2023' },
      ],
    },
  ])
})

it('si la fuente falla, la consulta puede seguir', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  responde({}, 503)
  expect((await buscarPistas('buscar_especies', { valores: ['Arbutus unedo'] }, 'Pere Garau', senal)).is_error).toBe(true)
  responde({ error: { message: 'mal' } })
  expect((await buscarPistas('buscar_toponimos', { valores: ['alzin'] }, 'Pere Garau', senal)).is_error).toBe(true)
})
