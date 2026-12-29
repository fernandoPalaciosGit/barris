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

it('ningún contorno se cruza consigo mismo, que GBIF lo rechaza', () => {
  type Punto = [number, number]
  const giro = (a: Punto, b: Punto, c: Punto) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  for (const { nombre } of mapa.pueblos) {
    const r = contorno(nombre)
    const lados = r.slice(1).map((b, i) => [r[i], b])
    expect(new Set(r.map(String)).size, nombre).toBe(lados.length)
    const cruces = lados.flatMap(([a, b], i) =>
      lados.slice(i + 2).filter(([c, d], j) => !(i === 0 && i + 2 + j === lados.length - 1) && giro(a, b, c) * giro(a, b, d) <= 0 && giro(c, d, a) * giro(c, d, b) <= 0),
    )
    expect(cruces, nombre).toEqual([])
  }
})

it('busca nombres dentro de la barriada, en el callejero y en el nomenclátor', async () => {
  const pedidas: { ruta: string; datos: URLSearchParams }[] = []
  vi.stubGlobal('fetch', async (url: string, { body }: { body: URLSearchParams }) => {
    pedidas.push({ ruta: url, datos: body })
    if (url.includes('NGIB')) return Response.json({ features: [{ attributes: { GRAFIA: "Molí d'en Prova", TIPUS_LOCAL: 1407 }, geometry: { x: 2.66, y: 39.57 } }] })
    const larga = [[[2.6, 39.5], [2.6633, 39.5745], [2.7, 39.6]]]
    const deAlLado = [[[2.6, 39.5], [2.61, 39.51]]]
    return Response.json({ features: [{ attributes: { TIPUS: 'CARRER', NOM: 'MOLÍ' }, geometry: { paths: larga } }, { attributes: { TIPUS: 'CARRER', NOM: 'MOLINERS' }, geometry: { paths: deAlLado } }] })
  })
  const { content } = await buscarPistas('buscar_toponimos', { valores: ['molí', "n'Arb"] }, 'Pere Garau', senal)
  expect(content).toMatchObject([
    // De una calle larga, el punto que cae en la barriada; la que solo toca el linde no sale.
    { title: expect.stringContaining('Callejero'), content: [{ text: 'CARRER MOLÍ: 39.5745, 2.6633' }] },
    { title: expect.stringContaining('Nomenclàtor'), content: [{ text: "Molí d'en Prova (construcción agrícola): 39.5700, 2.6600" }] },
  ])
  const de = (parte: string) => pedidas.find((p) => p.ruta.includes(parte))!.datos
  expect(de('NGIB').get('where')).toBe("MUNICIPI='Palma' AND (UPPER(GRAFIA) LIKE '%MOLÍ%' OR UPPER(GRAFIA) LIKE '%N''ARB%')")
  expect(de('Adreces').get('where')).toContain("NOM LIKE '%MOLÍ%' OR NOM_INE LIKE '%MOLI%'")
  expect(JSON.parse(de('Adreces').get('geometry')!).rings[0]).toHaveLength(contorno('Pere Garau').length)
})

it('si cae una de las dos fuentes de nombres, vale la otra', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes('NGIB') ? Response.json({ features: [{ attributes: { GRAFIA: 'es Pou', TIPUS_LOCAL: 1250 }, geometry: { x: 2.66, y: 39.57 } }] }) : Response.json({}, { status: 503 }),
  )
  expect((await buscarPistas('buscar_toponimos', { valores: ['pou'] }, 'Pere Garau', senal)).content).toHaveLength(1)
})

it('no consulta con valores raros', async () => {
  const urls = responde({})
  for (const valores of [[], ["%' OR 1=1"], ['a'], 'alzin', Array(7).fill('alzin')]) {
    expect((await buscarPistas('buscar_toponimos', { valores }, 'Pere Garau', senal)).is_error).toBe(true)
  }
  expect((await buscarPistas('buscar_especies', { valores: ['todo'] }, 'Pere Garau', senal)).is_error).toBe(true)
  expect((await buscarPistas('otra', { valores: ['alzin'] }, 'Pere Garau', senal)).is_error).toBe(true)
  expect(urls).toHaveLength(0)
})

it('agrupa observaciones y calla las especies amenazadas y las imprecisas', async () => {
  const en = (key: number, decimalLatitude: number, extra = {}) => ({ key, decimalLatitude, decimalLongitude: 2.9, year: 2020 + key, ...extra })
  responde({
    results: [en(1, 39.55), en(2, 39.5005), en(3, 39.5015), en(4, 39.6, { iucnRedListCategory: 'EN' }), en(5, 39.6, { coordinateUncertaintyInMeters: 5000 })],
  })
  const { content } = await buscarPistas('buscar_especies', { valores: ['Arbutus unedo'] }, 'Pere Garau', senal)
  expect(content).toMatchObject([
    {
      source: 'https://www.gbif.org/occurrence/2',
      content: [
        { text: '2 observaciones de Arbutus unedo en torno a 39.5010, 2.9000, con margen de unos 400 m' },
        { text: '1 observación de Arbutus unedo en torno a 39.5500, 2.9000, con margen de unos 400 m' },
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
