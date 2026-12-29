import type Anthropic from '@anthropic-ai/sdk'
import type { Idioma } from '@pobles/textos'
import { TEXTOS } from '../src/idiomas/idiomas.ts'
import { contorno } from './zona.ts'

// Fuentes con coordenadas para encontrar parajes que las guías no cuentan. Las dos son públicas y sin clave.
const NGIB = 'https://ideib.caib.es/geoserveis/rest/services/public/NGIB/MapServer/0/query'
const FICHA_NGIB = 'https://intranet.caib.es/opendatacataleg/en/dataset/lloc_anomenat'
const GBIF = 'https://api.gbif.org/v1/occurrence/search'
const ESPERA_MS = 8_000
const MAX_TOPONIMOS = 60
const MAX_GRUPOS = 5

/** Tipos del nomenclátor que sirven para orientarse; el resto llega como «lugar». */
const TIPOS: Record<number, string> = {
  970: 'edificio singular',
  952: 'edificio religioso',
  943: 'monumento',
  1407: 'construcción agrícola',
  1469: 'mina o cantera',
  1232: 'fuente',
  1250: 'pozo o depósito',
  933: 'camino',
  3020: 'puente',
  3037: 'paso',
  905: 'torrente',
  989: 'acequia o acueducto',
  1206: 'balsa',
  906: 'salto de agua',
  3002: 'elevación',
  3023: 'cima',
  3024: 'cima',
  3026: 'collado',
  3036: 'cueva',
  3008: 'paraje',
  3009: 'paraje',
  3014: 'finca o posesión',
}
const CALLE = 992

type Bloque = Anthropic.Beta.Messages.BetaSearchResultBlockParam
const bloque = (source: string, title: string, lineas: string[]): Bloque => ({
  type: 'search_result',
  source,
  title,
  content: lineas.map((text) => ({ type: 'text', text })),
  citations: { enabled: true },
})

const lista = (descripcion: string, max: number) => ({
  type: 'object' as const,
  properties: { valores: { type: 'array', items: { type: 'string' }, description: `${descripcion} De 1 a ${max}.` } },
  required: ['valores'],
  additionalProperties: false,
})

const MAX_RAICES = 6
const MAX_ESPECIES = 4

export const HERRAMIENTAS: Anthropic.Beta.Messages.BetaTool[] = [
  {
    name: 'buscar_toponimos',
    description:
      'Busca en el nomenclátor oficial de las Illes Balears los nombres de lugar del término municipal consultado que contienen una raíz, con su tipo y coordenadas. ' +
      'Un topónimo suele guardar lo que hubo allí: un bosque, un oficio, una fuente, una familia, una leyenda. ' +
      'Distingue tildes, así que da raíces cortas en catalán y, si dudas, las dos grafías. No dice si se puede entrar ni qué queda hoy.',
    input_schema: lista('Raíces de palabra en catalán, de 3 a 20 letras.', MAX_RAICES),
    strict: true,
  },
  {
    name: 'buscar_especies',
    description:
      'Busca en GBIF dónde se han observado unas especies dentro del término municipal consultado y agrupa las observaciones por kilómetro cuadrado. ' +
      'Sirve para situar un bosque, una floración o un árbol poco común para la época. ' +
      'Muchas citas en un punto pueden indicar abundancia o solo que allí hubo más observadores. Que no haya citas no significa que no exista. No dice si se puede entrar.',
    input_schema: lista('Nombres científicos, género y especie.', MAX_ESPECIES),
    strict: true,
  },
]

const pedir = async <T>(url: string, parametros: Record<string, string>, senal: AbortSignal): Promise<T> => {
  const respuesta = await fetch(`${url}?${new URLSearchParams(parametros)}`, {
    headers: { 'user-agent': 'barris/1.0' },
    signal: AbortSignal.any([senal, AbortSignal.timeout(ESPERA_MS)]),
  })
  if (!respuesta.ok) throw new Error(`${new URL(url).host} ${respuesta.status}`)
  return respuesta.json()
}

const punto = (lat: number, lon: number) => `${lat.toFixed(4)}, ${lon.toFixed(4)}`

type Toponimos = {
  error?: { message: string }
  features?: { attributes: { GRAFIA: string; TIPUS_LOCAL: number | null }; geometry?: { x: number; y: number } }[]
}

const toponimos = async (pueblo: string, raices: string[], senal: AbortSignal): Promise<Bloque[]> => {
  // El servicio falla con una tilde al final del texto comparado; «_» vale por cualquier letra y no confunde a ningún municipio.
  const municipio = pueblo.replace(/^S(a|es) /, 's$1 ').replace(/[^ -~]/g, '_')
  const contiene = raices.map((r) => `UPPER(GRAFIA) LIKE '%${r.toUpperCase().replaceAll("'", "''")}%'`).join(' OR ')
  const { features, error } = await pedir<Toponimos>(
    NGIB,
    {
      where: `MUNICIPI LIKE '${municipio}' AND (TIPUS_LOCAL IS NULL OR TIPUS_LOCAL<>${CALLE}) AND (${contiene})`,
      outFields: 'GRAFIA,TIPUS_LOCAL',
      outSR: '4326',
      resultRecordCount: String(MAX_TOPONIMOS),
      f: 'json',
    },
    senal,
  )
  // El servicio responde 200 también cuando falla.
  if (error || !features) throw new Error(`ngib ${error?.message}`)
  const lineas = features.flatMap(({ attributes: a, geometry: g }) =>
    g ? [`${a.GRAFIA} (${TIPOS[a.TIPUS_LOCAL ?? 0] ?? 'lugar'}): ${punto(g.y, g.x)}`] : [],
  )
  return lineas.length ? [bloque(FICHA_NGIB, `Nomenclàtor Geogràfic de les Illes Balears: ${pueblo}`, lineas)] : []
}

type Observacion = {
  key: number
  decimalLatitude?: number
  decimalLongitude?: number
  coordinateUncertaintyInMeters?: number
  year?: number
  iucnRedListCategory?: string
}
const AMENAZADA = new Set(['CR', 'EN', 'VU'])

const especie = async (pueblo: string, nombre: string, senal: AbortSignal): Promise<Bloque[]> => {
  const { results } = await pedir<{ results: Observacion[] }>(
    GBIF,
    {
      scientificName: nombre,
      geometry: `POLYGON((${contorno(pueblo).map((p) => p.join(' ')).join(',')}))`,
      hasGeospatialIssue: 'false',
      limit: '300',
    },
    senal,
  )
  const grupos = new Map<string, Required<Pick<Observacion, 'key' | 'decimalLatitude' | 'decimalLongitude'>>[]>()
  let ultimo = 0
  for (const o of results) {
    const { key, decimalLatitude, decimalLongitude, year = 0 } = o
    if (decimalLatitude === undefined || decimalLongitude === undefined) continue
    if ((o.coordinateUncertaintyInMeters ?? 0) > 1000) continue
    // No se publica dónde vive una especie amenazada.
    if (AMENAZADA.has(o.iucnRedListCategory ?? '')) continue
    const celda = `${decimalLatitude.toFixed(2)},${decimalLongitude.toFixed(2)}`
    grupos.set(celda, [...(grupos.get(celda) ?? []), { key, decimalLatitude, decimalLongitude }])
    ultimo = Math.max(ultimo, year)
  }
  if (!grupos.size) return []
  const mayores = [...grupos.values()].sort((a, b) => b.length - a.length).slice(0, MAX_GRUPOS)
  const media = (valores: number[]) => valores.reduce((a, b) => a + b, 0) / valores.length
  const lineas = mayores.map((g) => {
    const donde = punto(media(g.map((o) => o.decimalLatitude)), media(g.map((o) => o.decimalLongitude)))
    return `${g.length} ${g.length === 1 ? 'observación' : 'observaciones'} de ${nombre} en torno a ${donde}, con margen de hasta 1 km`
  })
  if (ultimo) lineas.push(`Observación más reciente de ${nombre} en ${pueblo}: ${ultimo}`)
  return [bloque(`https://www.gbif.org/occurrence/${mayores[0][0].key}`, `GBIF: ${nombre} en ${pueblo}`, lineas)]
}

const FORMAS: Record<string, { forma: RegExp; max: number; rotulo: 'toponimos' | 'especies' }> = {
  buscar_toponimos: { forma: /^[\p{L}'’· -]{3,20}$/u, max: MAX_RAICES, rotulo: 'toponimos' },
  buscar_especies: { forma: /^\p{Lu}\p{Ll}+ \p{Ll}[\p{Ll}-]+$/u, max: MAX_ESPECIES, rotulo: 'especies' },
}

const leer = (nombre: string, entrada: unknown): string[] | null => {
  const { valores } = (entrada ?? {}) as { valores?: unknown }
  const reglas = FORMAS[nombre]
  if (!reglas || !Array.isArray(valores) || !valores.length || valores.length > reglas.max) return null
  return valores.every((v) => typeof v === 'string' && reglas.forma.test(v)) ? valores : null
}

/** Lo que la web enseña mientras se busca. */
export const rotulo = (nombre: string, entrada: unknown, idioma: Idioma): string | null => {
  const valores = leer(nombre, entrada)
  return valores && `${TEXTOS[idioma].busqueda[FORMAS[nombre].rotulo]}: ${valores.join(', ')}`
}

export type Resultado = Pick<Anthropic.Beta.Messages.BetaToolResultBlockParam, 'content' | 'is_error'>

/** Nunca lanza por un fallo de la fuente: sin pistas, la consulta sigue solo con la web. */
export const buscarPistas = async (nombre: string, entrada: unknown, pueblo: string, senal: AbortSignal): Promise<Resultado> => {
  const valores = leer(nombre, entrada)
  if (!valores) return { is_error: true, content: 'Valores no válidos. Revisa la descripción de la herramienta.' }
  try {
    const bloques =
      nombre === 'buscar_toponimos'
        ? await toponimos(pueblo, valores, senal)
        : (await Promise.all(valores.map((v) => especie(pueblo, v, senal)))).flat()
    return { content: bloques.length ? bloques : `Sin resultados en ${pueblo}.` }
  } catch (error) {
    if (senal.aborted) throw error
    console.error('pistas', nombre, error)
    return { is_error: true, content: 'La fuente no responde. Sigue con lo que tengas y no repitas la llamada.' }
  }
}
