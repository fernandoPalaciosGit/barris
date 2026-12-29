import { PUEBLOS, type Pueblo } from '../pueblos/pueblos.ts'

/** Cómo se llaman en castellano los que no se encontrarían por parecido. Mucha gente mayor los recuerda así. */
const EN_CASTELLANO: Record<string, string> = {
  Andratx: 'Andraitx',
  Banyalbufar: 'Bañalbufar',
  Bunyola: 'Buñola',
  Deià: 'Deyá',
  'Lloret de Vistalegre': 'Llorito',
  Llucmajor: 'Lluchmayor',
  'Mancor de la Vall': 'Mancor del Valle',
  'Maria de la Salut': 'María de la Salud',
  Marratxí: 'Marrachí',
  Pollença: 'Pollensa',
  Puigpunyent: 'Puigpuñent',
  'Sa Pobla': 'La Puebla',
  'Sant Joan': 'San Juan',
  'Sant Llorenç des Cardassar': 'San Lorenzo',
  'Santa Margalida': 'Santa Margarita',
  'Santa Maria del Camí': 'Santa María del Camino',
  Santanyí: 'Santañy',
  Sencelles: 'Sancellas',
  'Ses Salines': 'Las Salinas',
  'Vilafranca de Bonany': 'Villafranca',
}

/** Sin tildes, mayúsculas ni signos. */
const llano = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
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
  .map((pueblo) => ({ pueblo, nombres: [pueblo.nombre, EN_CASTELLANO[pueblo.nombre] ?? ''].map(llano).filter(Boolean) }))

/** Puesto de cada pueblo en la lista entera. No cambia al escribir. */
export const PUESTOS = new Map(FICHAS.map(({ pueblo }, i) => [pueblo.id, i + 1]))

/** Pueblos que pueden ser el que se escribe. Las erratas solo cuentan si nada encaja tal cual. */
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
