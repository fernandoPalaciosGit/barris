// Convierte lo que dice el GPS, que da saltos, en un punto que camina. No sabe nada de React ni del navegador.
// Todo vive en la memoria de la página: ni se guarda ni se envía.
import { METROS, type Sitio } from './tierra.ts'

/** Lo que se puede haber andado entre dos avisos, en metros por segundo. */
const ANDAR = 2
/** Segundos que tarda el punto en recorrer dos tercios de lo que le falta. */
const PEREZA = 0.7
/** Metros que hay que alejarse para dejar una huella y saber hacia dónde se va. Menos sería ruido del GPS. */
const HUELLA = 9
/** Con peor señal, las huellas necesitan más distancia para ser ciertas. */
const DUDA = 0.6
/** Sin huellas nuevas en este tiempo, la persona se ha parado. En milisegundos, como todo lo que sigue. */
const PARADA = 14_000
/** Lo que dura el rastro. */
export const MEMORIA = 6 * 60_000

export class Paso {
  /** Donde se pinta el punto. */
  sitio: Sitio | null = null
  /** Radio, en metros, en el que el móvil dice que se está. */
  precision = 0
  /** Hacia dónde se anda, en grados desde el norte y como las agujas del reloj. null si se está parado. */
  rumbo: number | null = null
  huellas: (Sitio & { t: number })[] = []
  private meta: Sitio = { x: 0, z: 0 }
  /** Cuánto puede equivocarse `meta`, en metros cuadrados. */
  private error = 0
  private t = 0

  /** Llega un aviso del GPS. Cuanto peor es la señal, menos mueve el punto. */
  llega(sitio: Sitio, precision: number, ahora: number) {
    const ruido = Math.max(3, precision) ** 2
    this.precision = precision
    if (!this.sitio) {
      this.sitio = sitio
      this.meta = sitio
      this.error = ruido
      this.huellas = [{ ...sitio, t: ahora }]
    } else {
      this.error += (ANDAR * Math.max(0, ahora - this.t) / 1000) ** 2
      // Muy lejos de lo esperado no es ruido: va en bici o en autobús, y el punto no debe quedarse atrás.
      const salto = Math.hypot(sitio.x - this.meta.x, sitio.z - this.meta.z) * METROS
      if (salto > precision * 1.5) this.error += (salto / 2) ** 2
      const caso = this.error / (this.error + ruido)
      this.error *= 1 - caso
      this.meta = { x: this.meta.x + (sitio.x - this.meta.x) * caso, z: this.meta.z + (sitio.z - this.meta.z) * caso }
      this.pisar(ahora)
      this.reposar(ahora)
    }
    this.t = ahora
  }

  private pisar(ahora: number) {
    const ultima = this.huellas.at(-1)!
    const [dx, dz] = [this.meta.x - ultima.x, this.meta.z - ultima.z]
    if (Math.hypot(dx, dz) * METROS >= Math.max(HUELLA, this.precision * DUDA)) {
      this.rumbo = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360
      this.huellas = [...this.huellas, { ...this.meta, t: ahora }]
    }
  }

  /** El móvil calla cuando nadie se mueve: el rumbo y las huellas viejas se van con el tiempo, sin esperar otro aviso. */
  reposar(ahora: number) {
    if (ahora - (this.huellas.at(-1)?.t ?? 0) > PARADA) this.rumbo = null
    // La última se queda siempre: desde ella se mide la siguiente.
    this.huellas = this.huellas.filter((h, i, todas) => ahora - h.t < MEMORIA || i === todas.length - 1)
  }

  /** Acerca el punto a su sitio. Devuelve si le falta camino. */
  avanzar(segundos: number, deGolpe: boolean): boolean {
    if (!this.sitio) return false
    const [dx, dz] = [this.meta.x - this.sitio.x, this.meta.z - this.sitio.z]
    const llego = deGolpe || Math.hypot(dx, dz) * METROS < 0.05
    const parte = llego ? 1 : 1 - Math.exp(-segundos / PEREZA)
    this.sitio = { x: this.sitio.x + dx * parte, z: this.sitio.z + dz * parte }
    return !llego
  }
}
