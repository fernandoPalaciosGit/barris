// Los nombres de las calles: dónde cabe cada uno en la pantalla y en qué calle cae un sitio. Sin React ni three.
import { proyectar, suelo, type Camara, type Lienzo, type Punto } from '../mapa/camara.ts'
import { METROS, type Sitio } from '../ubicacion/tierra.ts'

/** Pasos por unidad del mapa: los de scripts/palma/calles.py. */
const PASO = 50
type Linea = { xs: number[]; zs: number[]; /** Lo andado hasta cada punto. */ s: number[] }
export type Calle = { nombre: string; /** Abreviado, como en los planos. */ rotulo: string; /** De 0, una avenida, a 4, un paseo. */ rango: number; lineas: Linea[]; caja: [number, number, number, number] }
/** Nombre, rango y trazos: cada uno, el primer punto y después saltos. */
export type Cruda = [string, number, ...number[][]]

const CORTOS: [RegExp, string][] = [
  [/^Carrer(?= )/, 'C.'], [/^Avinguda(?= )/, 'Av.'], [/^Plaça(?= )/, 'Pl.'], [/^Passeig(?= )/, 'Pg.'],
  [/^Passatge(?= )/, 'Ptge.'], [/^Carretera(?= )/, 'Ctra.'],
]
export const abreviar = (nombre: string) => CORTOS.reduce((n, [largo, corto]) => n.replace(largo, corto), nombre)

export const leer = (crudas: Cruda[]): Calle[] =>
  crudas.map(([nombre, rango, ...cadenas]) => {
    const caja: Calle['caja'] = [Infinity, Infinity, -Infinity, -Infinity]
    const lineas = cadenas.map((cadena) => {
      const linea: Linea = { xs: [], zs: [], s: [] }
      let [x, z, s] = [0, 0, 0]
      for (let i = 0; i < cadena.length; i += 2) {
        const [dx, dz] = [cadena[i] / PASO, cadena[i + 1] / PASO]
        x += dx
        z += dz
        if (i) s += Math.hypot(dx, dz)
        linea.xs.push(x)
        linea.zs.push(z)
        linea.s.push(s)
        caja[0] = Math.min(caja[0], x)
        caja[1] = Math.min(caja[1], z)
        caja[2] = Math.max(caja[2], x)
        caja[3] = Math.max(caja[3], z)
      }
      return linea
    })
    return { nombre, rotulo: abreviar(nombre), rango, lineas, caja }
  })

const RUTA = '/mapa/calles.bin'
let pedidas: Promise<Calle[]> | null = null
/** Un solo archivo para toda la ciudad: al bajarlo, nadie puede saber por qué calle se pregunta. */
export const traerCalles = () => {
  pedidas ??= fetch(RUTA)
    .then((r) => {
      if (!r.ok || !r.body) throw new Error(`calles: ${r.status}`)
      return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json() as Promise<Cruda[]>
    })
    .then(leer)
  // Si falla, el siguiente que pregunte lo intenta otra vez.
  pedidas.catch(() => (pedidas = null))
  return pedidas
}

/** Metros desde el eje de la calle: más allá se está en un patio, un parque o una plaza sin nombre. */
const AL_LADO = 25
/** Con peor señal, la calle sería una apuesta: se dice solo la barriada. */
export const SENAL_DE_CALLE = 35
/** Metros que tiene que ganar otra calle para cambiar de nombre: en un cruce, el GPS baila entre dos. */
const GANA = 6

const alTramo = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(px - ax - dx * t, pz - az - dz * t)
}
/** La calle más cercana a un sitio. `antes` es la que se decía: no cambia por unos metros. */
export const calleEn = (calles: Calle[], { x, z }: Sitio, antes: string | null): string | null => {
  const radio = AL_LADO / METROS
  let [mejor, lejos]: [string | null, number] = [null, radio]
  for (const { nombre, lineas, caja } of calles) {
    if (x < caja[0] - radio || z < caja[1] - radio || x > caja[2] + radio || z > caja[3] + radio) continue
    let suya = Infinity
    for (const { xs, zs } of lineas) for (let i = 1; i < xs.length; i++) suya = Math.min(suya, alTramo(x, z, xs[i - 1], zs[i - 1], xs[i], zs[i]))
    if (suya > radio) continue
    if (nombre === antes) suya -= GANA / METROS
    if (suya < lejos) [mejor, lejos] = [nombre, suya]
  }
  return mejor
}

/** Distancia de la cámara desde la que asoma cada rango. Los callejones, solo cuando ya se distinguen. */
export const ASOMAN = [230, 190, 150, 115, 70]
/** Ancho medio de una letra de .calle, en píxeles, y aire a cada lado. */
const LETRA = 6.3
const AIRE = 5
/** Medio alto que ocupa un nombre. */
const GRUESO = 9
/** Lo que puede separarse la calle de la línea recta en la que se escribe su nombre. */
const COMBA = 7
/** Parte del nombre que tiene que caber en la calle: en el casco antiguo casi ninguna es tan larga como el suyo. */
const CABE = 0.62
const MARGEN = 14

export type Recuadro = [number, number, number, number]
/** Un nombre puesto: sus dos puntas y su centro, en el mapa. */
export type Puesto = { calle: Calle; linea: Linea; s: number; en: Sitio; a: Sitio; b: Sitio }

const punto = ({ xs, zs, s }: Linea, donde: number): Sitio => {
  let [i, j] = [1, s.length - 1]
  while (i < j) {
    const medio = (i + j) >> 1
    if (s[medio] < donde) i = medio + 1
    else j = medio
  }
  const t = (donde - s[i - 1]) / (s[i] - s[i - 1] || 1)
  return { x: xs[i - 1] + (xs[i] - xs[i - 1]) * t, z: zs[i - 1] + (zs[i] - zs[i - 1]) * t }
}

const anchoDe = ({ rotulo }: Calle) => rotulo.length * LETRA + AIRE * 2

/** Centro del nombre: si la calle se curva, entre ella y la recta que une las puntas. */
export const centroEscrito = (en: Punto, a: Punto, b: Punto): Punto => ({ x: (en.x * 2 + a.x + b.x) / 4, y: (en.y * 2 + a.y + b.y) / 4 })

/** Intenta escribir el nombre centrado en `s`. Devuelve dónde queda, y los puntos de la pantalla que ocupa. */
const escribir = (calle: Calle, linea: Linea, s: number, alto: (s: Sitio) => number, camara: Camara, lienzo: Lienzo, entra: boolean): { puesto: Puesto; ocupa: Punto[] } | null => {
  const en = punto(linea, s)
  const y = alto(en)
  const ver = ({ x, z }: Sitio) => proyectar(camara, lienzo, x, y, z)
  const medio = ver(en)
  if (medio.x < MARGEN || medio.y < MARGEN || medio.x > lienzo.ancho - MARGEN || medio.y > lienzo.alto - MARGEN) return null
  const largo = linea.s.at(-1)!
  // Cuánto mide aquí la calle en la pantalla: depende de hacia dónde va y de lo lejos que esté.
  const [u, v] = [punto(linea, Math.max(0, s - 0.4)), punto(linea, Math.min(largo, s + 0.4))]
  const [pu, pv] = [ver(u), ver(v)]
  const porUnidad = Math.hypot(pv.x - pu.x, pv.y - pu.y) / (Math.min(largo, s + 0.4) - Math.max(0, s - 0.4))
  const mitad = anchoDe(calle) / 2 / porUnidad
  // Por cada punta puede asomar un poco.
  const firme = mitad * CABE
  if (s - firme < 0 || s + firme > largo) return null
  const [a, b] = [punto(linea, Math.max(0, s - mitad)), punto(linea, Math.min(largo, s + mitad))]
  const [pa, pb] = [ver(a), ver(b)]
  const cuerda = Math.hypot(pb.x - pa.x, pb.y - pa.y)
  const [nx, ny] = [-(pb.y - pa.y) / cuerda, (pb.x - pa.x) / cuerda]
  for (const k of [-0.9, -0.5, 0, 0.5, 0.9]) {
    const p = ver(punto(linea, s + firme * k))
    if (Math.abs((p.x - pa.x) * nx + (p.y - pa.y) * ny) > COMBA) return null
  }
  const medioAncho = anchoDe(calle) / 2
  const centro = centroEscrito(medio, pa, pb)
  const [ux, uy] = [ny * medioAncho, -nx * medioAncho]
  // Para entrar tiene que leerse entero; para quedarse basta con su centro.
  if (entra && (Math.abs(centro.x - lienzo.ancho / 2) + Math.abs(ux) > lienzo.ancho / 2 || Math.abs(centro.y - lienzo.alto / 2) + Math.abs(uy) > lienzo.alto / 2)) return null
  const n = Math.max(2, Math.ceil((medioAncho * 2) / (GRUESO * 1.5)))
  const ocupa = Array.from({ length: n + 1 }, (_, i) => ({ x: centro.x + ux * ((2 * i) / n - 1), y: centro.y + uy * ((2 * i) / n - 1) }))
  return { puesto: { calle, linea, s, en, a, b }, ocupa }
}

type Opciones = {
  camara: Camara
  lienzo: Lienzo
  /** Los que ya se ven: conservan su sitio mientras quepan, para que arrastrar no los cambie. */
  antes: Map<Calle, Puesto>
  /** Lo que ya está escrito en el mapa. */
  ocupado: Recuadro[]
  /** Altura del suelo en un sitio. */
  alto: (sitio: Sitio) => number
  caben: number
}

/** Los nombres que se leen desde aquí, cada uno a lo largo de su calle y sin pisar a otro. */
export const colocar = (calles: Calle[], { camara, lienzo, antes, ocupado, alto, caben }: Opciones): Map<Calle, Puesto> => {
  const salen = new Map<Calle, Puesto>()
  if (camara.d > ASOMAN[0]) return salen
  const esquinas = [[0, 0], [lienzo.ancho, 0], [0, lienzo.alto], [lienzo.ancho, lienzo.alto]].map(([x, y]) => suelo(camara, lienzo, { x, y }))
  const [x0, x1] = [Math.min(...esquinas.map((e) => e.x)), Math.max(...esquinas.map((e) => e.x))]
  const [z0, z1] = [Math.min(...esquinas.map((e) => e.z)), Math.max(...esquinas.map((e) => e.z))]
  const centro = suelo(camara, lienzo, { x: lienzo.ancho / 2, y: lienzo.alto * 0.45 })
  const escritos: Punto[] = []
  const libre = (ocupa: Punto[]) =>
    ocupa.every(
      ({ x, y }) =>
        !ocupado.some((r) => x > r[0] - GRUESO && x < r[2] + GRUESO && y > r[1] - GRUESO && y < r[3] + GRUESO) &&
        !escritos.some((e) => Math.hypot(e.x - x, e.y - y) < GRUESO * 2),
    )
  const poner = (calle: Calle, hecho: ReturnType<typeof escribir>) => {
    if (!hecho || !libre(hecho.ocupa)) return false
    salen.set(calle, hecho.puesto)
    escritos.push(...hecho.ocupa)
    return true
  }
  const nuevas: Calle[] = []
  // Primero los que ya estaban. Para quedarse tienen algo más de margen que para entrar.
  for (const [calle, { linea, s }] of antes)
    if (camara.d > ASOMAN[calle.rango] * 1.06 || !poner(calle, escribir(calle, linea, s, alto, camara, lienzo, false))) nuevas.push(calle)
  for (const calle of calles) {
    const { caja, rango } = calle
    if (camara.d <= ASOMAN[rango] && !antes.has(calle) && caja[0] < x1 && caja[2] > x0 && caja[1] < z1 && caja[3] > z0) nuevas.push(calle)
  }
  const largoDe = (c: Calle) => Math.hypot(c.caja[2] - c.caja[0], c.caja[3] - c.caja[1])
  nuevas.sort((a, b) => a.rango - b.rango || largoDe(b) - largoDe(a))
  for (const calle of nuevas) {
    if (salen.size >= caben) break
    if (camara.d > ASOMAN[calle.rango]) continue
    // Se prueba por toda la calle, empezando por lo más cercano al centro de la vista.
    const pruebas: { linea: Linea; s: number; lejos: number }[] = []
    for (const linea of calle.lineas) {
      const largo = linea.s.at(-1)!
      const n = Math.max(1, Math.round(largo / (camara.d * 0.05)))
      for (let i = 0; i < n; i++) {
        const s = ((i + 0.5) / n) * largo
        const { x, z } = punto(linea, s)
        if (x > x0 && x < x1 && z > z0 && z < z1) pruebas.push({ linea, s, lejos: Math.hypot(x - centro.x, z - centro.z) })
      }
    }
    pruebas.sort((a, b) => a.lejos - b.lejos)
    pruebas.slice(0, 24).some(({ linea, s }) => poner(calle, escribir(calle, linea, s, alto, camara, lienzo, true)))
  }
  return salen
}
