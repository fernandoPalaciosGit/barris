import type Anthropic from '@anthropic-ai/sdk'
import type { Idioma } from '@pobles/textos'
import { TEXTOS } from '../src/idiomas/idiomas.ts'
import { contorno, dentro } from './zona.ts'

// Fuentes con coordenadas para encontrar lo que las guías no cuentan. Todas son públicas y sin clave.
const NGIB = 'https://ideib.caib.es/geoserveis/rest/services/public/NGIB/MapServer/0'
const FICHA_NGIB = 'https://intranet.caib.es/opendatacataleg/en/dataset/lloc_anomenat'
/** Callejero oficial. En el casco antiguo, donde el nomenclátor casi no tiene parajes, la historia está en los nombres de las calles. */
const CALLEJERO = 'https://ideib.caib.es/geoserveis/rest/services/public/GOIB_Adreces_IB/MapServer/2'
const GBIF = 'https://api.gbif.org/v1/occurrence/search'
/** Las fichas de estas fuentes no cuentan nada del lugar: solo valen los datos que ya trajo la herramienta. */
export const esDeDatos = (url: string) => url === FICHA_NGIB || url === CALLEJERO || url.startsWith('https://www.gbif.org/')
const ESPERA_MS = 8_000
const MAX_TOPONIMOS = 60
const MAX_CALLES = 60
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
  3012: 'casas',
  993: 'barrio',
  1338: 'parque o jardín',
  1253: 'cala o entrante de la costa',
  1254: 'cala o entrante de la costa',
  1025: 'muelle',
  1024: 'cementerio',
  3008: 'paraje',
  3009: 'paraje',
  3014: 'finca o posesión',
}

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
      'Busca las calles, plazas y parajes de la barriada consultada cuyo nombre contiene una raíz, con su tipo y coordenadas. Usa el callejero y el nomenclátor oficiales de las Illes Balears. ' +
      'Un nombre suele guardar lo que hubo allí: un gremio, un convento, una fuente, una posesión, una familia, una leyenda. ' +
      'Distingue tildes, así que da raíces cortas en catalán y, si dudas, las dos grafías. No dice si se puede entrar ni qué queda hoy.',
    input_schema: lista('Raíces de palabra en catalán, de 3 a 20 letras.', MAX_RAICES),
    strict: true,
  },
  {
    name: 'buscar_especies',
    description:
      'Busca en GBIF dónde se han observado unas especies dentro de la barriada consultada y agrupa las observaciones cercanas, en cuadros de unos 400 metros. ' +
      'Sirve para situar un árbol poco común, una floración o un ave de paso en un parque, un torrente, la costa o el campo. ' +
      'Muchas citas en un punto pueden indicar abundancia o solo que allí hubo más observadores. Que no haya citas no significa que no exista. No dice si se puede entrar.',
    input_schema: lista('Nombres científicos, género y especie.', MAX_ESPECIES),
    strict: true,
  },
]

const pedir = async <T>(url: string, senal: AbortSignal, body?: URLSearchParams): Promise<T> => {
  const respuesta = await fetch(url, {
    ...(body && { method: 'POST', body }),
    headers: { 'user-agent': 'barris/1.0' },
    signal: AbortSignal.any([senal, AbortSignal.timeout(ESPERA_MS)]),
  })
  if (!respuesta.ok) throw new Error(`${new URL(url).host} ${respuesta.status}`)
  return respuesta.json()
}

const punto = (lat: number, lon: number) => `${lat.toFixed(4)}, ${lon.toFixed(4)}`

type Respuesta<A, G> = { error?: { message: string }; features?: { attributes: A; geometry?: G }[] }

const consultarIdeib = async <A, G>(url: string, pueblo: string, condicion: string, campos: string, max: number, senal: AbortSignal) => {
  const { features, error } = await pedir<Respuesta<A, G>>(
    `${url}/query`,
    senal,
    // En el cuerpo: con el contorno en la dirección, el servicio responde 404 a las barriadas de costa.
    new URLSearchParams({
      where: `MUNICIPI='Palma' AND (${condicion})`,
      geometry: JSON.stringify({ rings: [contorno(pueblo).toReversed()] }),
      geometryType: 'esriGeometryPolygon',
      spatialRel: 'esriSpatialRelIntersects',
      inSR: '4326',
      outSR: '4326',
      geometryPrecision: '5',
      outFields: campos,
      resultRecordCount: String(max),
      f: 'json',
    }),
  )
  // El servicio responde 200 también cuando falla.
  if (error || !features) throw new Error(`${url.split('/').at(-3)} ${error?.message}`)
  return features
}

const contiene = (campo: string, raiz: string) => `${campo} LIKE '%${raiz.toUpperCase().replaceAll("'", "''")}%'`
const sinTildes = (texto: string) => texto.normalize('NFD').replace(/[\u0300\u0301\u0308]/g, '').normalize('NFC')

const parajes = async (pueblo: string, raices: string[], senal: AbortSignal): Promise<Bloque[]> => {
  const condicion = raices.map((r) => contiene('UPPER(GRAFIA)', r)).join(' OR ')
  type Atributos = { GRAFIA: string; TIPUS_LOCAL: number | null }
  const lugares = await consultarIdeib<Atributos, { x: number; y: number }>(NGIB, pueblo, condicion, 'GRAFIA,TIPUS_LOCAL', MAX_TOPONIMOS, senal)
  const lineas = lugares.flatMap(({ attributes: a, geometry: g }) => (g ? [`${a.GRAFIA} (${TIPOS[a.TIPUS_LOCAL ?? 0] ?? 'lugar'}): ${punto(g.y, g.x)}`] : []))
  return lineas.length ? [bloque(FICHA_NGIB, `Nomenclàtor Geogràfic de les Illes Balears: ${pueblo}`, lineas)] : []
}

const calles = async (pueblo: string, raices: string[], senal: AbortSignal): Promise<Bloque[]> => {
  // NOM_INE va sin tildes, y NOM a veces las lleva mal puestas.
  const condicion = raices.flatMap((r) => [contiene('NOM', r), contiene('NOM_INE', sinTildes(r))]).join(' OR ')
  type Atributos = { TIPUS: string; NOM: string }
  const vias = await consultarIdeib<Atributos, { paths: [lon: number, lat: number][][] }>(CALLEJERO, pueblo, condicion, 'TIPUS,NOM', MAX_CALLES, senal)
  const anillo = contorno(pueblo)
  const lineas = vias.flatMap(({ attributes: a, geometry: g }) => {
    // Una calle larga cruza varias barriadas: se señala su parte de aquí. Las columnas LON y LAT del servicio son las del municipio.
    const suyos = (g?.paths.flat() ?? []).filter((p) => dentro(anillo, p))
    const medio = suyos[Math.floor(suyos.length / 2)]
    return medio ? [`${a.TIPUS} ${a.NOM}: ${punto(medio[1], medio[0])}`] : []
  })
  return lineas.length ? [bloque(CALLEJERO, `Callejero oficial de las Illes Balears: ${pueblo}`, lineas)] : []
}

/** Si una de las dos fuentes falla, vale la otra. */
const toponimos = async (pueblo: string, raices: string[], senal: AbortSignal): Promise<Bloque[]> => {
  const partes = await Promise.allSettled([calles(pueblo, raices, senal), parajes(pueblo, raices, senal)])
  const caidas = partes.flatMap((p) => (p.status === 'rejected' ? [p.reason] : []))
  if (senal.aborted || caidas.length === partes.length) throw caidas[0]
  for (const error of caidas) console.error('pistas', 'buscar_toponimos', error)
  return partes.flatMap((p) => (p.status === 'fulfilled' ? p.value : []))
}

type Observacion = {
  key: number
  decimalLatitude?: number
  decimalLongitude?: number
  coordinateUncertaintyInMeters?: number
  year?: number
  iucnRedListCategory?: string
}
/** Una barriada del centro mide medio kilómetro: con cuadros mayores o citas imprecisas, todas caerían en el mismo sitio. */
const CUADROS = 250
const MAX_ERROR_M = 250
const AMENAZADA = new Set(['CR', 'EN', 'VU'])

const especie = async (pueblo: string, nombre: string, senal: AbortSignal): Promise<Bloque[]> => {
  const { results } = await pedir<{ results: Observacion[] }>(
    `${GBIF}?${new URLSearchParams({
      scientificName: nombre,
      geometry: `POLYGON((${contorno(pueblo).map((p) => p.join(' ')).join(',')}))`,
      hasGeospatialIssue: 'false',
      limit: '300',
    })}`,
    senal,
  )
  const grupos = new Map<string, Required<Pick<Observacion, 'key' | 'decimalLatitude' | 'decimalLongitude'>>[]>()
  let ultimo = 0
  for (const o of results) {
    const { key, decimalLatitude, decimalLongitude, year = 0 } = o
    if (decimalLatitude === undefined || decimalLongitude === undefined) continue
    if ((o.coordinateUncertaintyInMeters ?? 0) > MAX_ERROR_M) continue
    // No se publica dónde vive una especie amenazada.
    if (AMENAZADA.has(o.iucnRedListCategory ?? '')) continue
    const celda = `${Math.round(decimalLatitude * CUADROS)},${Math.round(decimalLongitude * CUADROS)}`
    grupos.set(celda, [...(grupos.get(celda) ?? []), { key, decimalLatitude, decimalLongitude }])
    ultimo = Math.max(ultimo, year)
  }
  if (!grupos.size) return []
  const mayores = [...grupos.values()].sort((a, b) => b.length - a.length).slice(0, MAX_GRUPOS)
  const media = (valores: number[]) => valores.reduce((a, b) => a + b, 0) / valores.length
  const lineas = mayores.map((g) => {
    const donde = punto(media(g.map((o) => o.decimalLatitude)), media(g.map((o) => o.decimalLongitude)))
    return `${g.length} ${g.length === 1 ? 'observación' : 'observaciones'} de ${nombre} en torno a ${donde}, con margen de unos 400 m`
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
