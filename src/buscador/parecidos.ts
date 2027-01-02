import { AREAS, type Area } from '../areas/areas.ts'
import { PUEBLOS, type Pueblo } from '../pueblos/pueblos.ts'

/** Cómo se llaman en castellano las que no se encontrarían por parecido. */
const EN_CASTELLANO: Record<string, string[]> = {
  aeroport: ['Aeropuerto', 'Son Sant Joan'],
  port: ['Puerto', 'Muelle'],
  'cort-i-la-seu': ['Catedral', 'Ayuntamiento'],
  'la-llotja-i-el-puig-de-sant-pere': ['La Lonja', 'Puig de San Pedro'],
  'sant-jaume-i-sant-nicolau': ['San Jaime', 'San Nicolás', 'Jaime III'],
  'sindicat-mercat-i-missio': ['Sindicato', 'Mercado', 'Misión'],
  'cala-major-i-portopi': ['San Agustín', 'Cala Mayor'],
  'bons-aires-i-arxiduc': ['Buenos Aires', 'Archiduque', 'Plaza de Toros'],
  'el-forti-i-el-camp-d-en-serralta': ['Plaza de los Patines'],
  'son-sardina-i-son-espanyol': ['Son Español'],
  'son-espanyolet': ['Son Españolet'],
  'els-hostalets': ['Los Hostalets', 'Marqués de la Fuensanta'],
  'l-arenal-i-les-meravelles': ['El Arenal', 'Las Maravillas'],
  'el-viver-i-son-cladera': ['El Vivero', 'Virgen de Lluc'],
  'el-pillari': ['El Pilar'],
  'sant-jordi': ['San Jorge', 'La Aranjasa'],
  'pere-garau': ['Pedro Garau'],
  'la-soledat': ['La Soledad'],
}

/** Sin tildes, mayúsculas ni signos. El apóstrofo separa: «arenal» encuentra «l'Arenal». */
const llano = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’-]/g, ' ')
    .replace(/[^a-z ]/g, '')
    .replace(/ +/g, ' ')
    .trim()

/** Letras que hay que cambiar, quitar o poner para que `texto` sea el principio de `nombre`. */
const erratas = (texto: string, nombre: string) => {
  let fila = Array.from({ length: nombre.length + 1 }, (_, j) => j)
  for (let i = 1; i <= texto.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= nombre.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (texto[i - 1] === nombre[j - 1] ? 0 : 1))
    }
    fila = nueva
  }
  return Math.min(...fila)
}

const FICHAS = [...PUEBLOS]
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'ca'))
  .map((pueblo) => ({ pueblo, nombres: [pueblo.nombre, ...pueblo.zonas, ...(EN_CASTELLANO[pueblo.id] ?? [])].map(llano).filter(Boolean) }))

/** Puesto de cada barriada en la lista entera. No cambia al escribir. */
export const PUESTOS = new Map(FICHAS.map(({ pueblo }, i) => [pueblo.id, i + 1]))

/** Barriadas que pueden ser la que se escribe, por su nombre o por el de una de sus zonas. Las erratas solo cuentan si nada encaja tal cual. */
export const parecidos = (texto: string): Pueblo[] => {
  const t = llano(texto)
  const los = (vale: (nombre: string) => boolean) => FICHAS.filter(({ nombres }) => nombres.some(vale)).map(({ pueblo }) => pueblo)
  if (!t) return texto.trim() ? [] : los(() => true)
  const empiezan = los((n) => n.startsWith(t))
  const dentro = los((n) => n.includes(` ${t}`)).filter((p) => !empiezan.includes(p))
  if (empiezan.length + dentro.length || t.length < 4) return [...empiezan, ...dentro]
  const margen = t.length < 7 ? 1 : 2
  return los((n) => erratas(t, n) <= margen)
}

const AREAS_EN_CASTELLANO: Partial<Record<Area['id'], string>> = { centre: 'Centro', ponent: 'Poniente', nord: 'Norte', llevant: 'Levante', platja: 'Playa de Palma' }

/** Distritos con una palabra que empiece así. Sin escribir nada no sale ninguna: la lista es de barriadas. */
export const areasParecidas = (texto: string): Area[] => {
  const t = llano(texto)
  if (t.length < 2) return []
  return AREAS.filter(({ id, nombre }) => [nombre, AREAS_EN_CASTELLANO[id] ?? ''].some((n) => ` ${llano(n)}`.includes(` ${t}`)))
}
