// Las maneras de usar una figura del mar. No sabe nada de React.
import type { Punto } from '../mapa/camara.ts'

export type TipoGesto = 'tocar' | 'empujar' | 'esperar' | 'tensar' | 'girar' | 'frotar'
/** `sigue`: es de la figura. `suelta`: iba para el mapa. `hecho`: la figura responde. */
export type Curso = 'sigue' | 'suelta' | 'hecho'

/** Píxeles que puede moverse un dedo sin dejar de estar quieto. */
const QUIETO = 9
const EMPUJE = 46
const TENSION = 26
const FROTE = 130
const GIRO = 25
/** Más cerca del centro que esto, el ángulo del dedo no dice nada. */
const EJE = 10
/** Milisegundos con el dedo quieto encima. */
export const ESPERA = 900

export class Gesto {
  /** Cuánto se ha llevado el dedo. */
  lleva: Punto = { x: 0, y: 0 }
  /** Grados que ha girado alrededor del centro. */
  giro = 0
  readonly inicio: Punto
  private readonly tipo: TipoGesto
  private readonly centro: Punto
  /** Dirección en la que hay que empujar, de longitud 1. */
  private readonly rumbo: Punto
  private antes: Punto
  private recorrido = 0
  private movido = false

  constructor(tipo: TipoGesto, inicio: Punto, centro: Punto, rumbo: Punto = { x: 0, y: -1 }) {
    this.tipo = tipo
    this.inicio = this.antes = inicio
    this.centro = centro
    this.rumbo = rumbo
  }

  mueve(p: Punto): Curso {
    const { antes, centro } = this
    this.antes = p
    this.lleva = { x: p.x - this.inicio.x, y: p.y - this.inicio.y }
    const lejos = Math.hypot(this.lleva.x, this.lleva.y)
    this.movido ||= lejos > QUIETO
    this.recorrido += Math.abs(p.x - antes.x)
    if (this.tipo === 'girar' && [p, antes].every(({ x, y }) => Math.hypot(x - centro.x, y - centro.y) > EJE)) {
      const vuelta = Math.atan2(p.y - centro.y, p.x - centro.x) - Math.atan2(antes.y - centro.y, antes.x - centro.x)
      // De un lado a otro de la marca de medio giro no hay una vuelta entera.
      this.giro += (Math.atan2(Math.sin(vuelta), Math.cos(vuelta)) * 180) / Math.PI
    }
    if (!this.movido) return 'sigue'
    switch (this.tipo) {
      case 'tocar':
      case 'esperar':
        return 'suelta'
      case 'empujar': {
        const avance = this.lleva.x * this.rumbo.x + this.lleva.y * this.rumbo.y
        return avance > EMPUJE ? 'hecho' : avance < 0 && lejos > QUIETO * 2 ? 'suelta' : 'sigue'
      }
      case 'frotar':
        return this.recorrido > FROTE ? 'hecho' : Math.abs(this.lleva.y) > 60 ? 'suelta' : 'sigue'
      default:
        return 'sigue'
    }
  }

  /** Se levanta el dedo. Un toque basta siempre; el gesto propio de cada una es un regalo para quien lo encuentre. */
  sube(): 'hecho' | 'nada' {
    if (!this.movido) return 'hecho'
    if (this.tipo === 'tensar') return Math.hypot(this.lleva.x, this.lleva.y) > TENSION ? 'hecho' : 'nada'
    if (this.tipo === 'girar') return Math.abs(this.giro) > GIRO ? 'hecho' : 'nada'
    return 'nada'
  }
}

/** Dónde se para la rosa: da un par de vueltas más en el sentido del dedo y queda en uno de los ocho vientos. */
export const pararRosa = (giro: number, azar: () => number = Math.random) => {
  const viento = Math.floor(azar() * 8)
  const sentido = giro < 0 ? -1 : 1
  // Lo que señala la flor de lis, contado desde el norte como en un reloj.
  const grados = viento * 45
  const vueltas = Math.ceil(Math.abs(giro) / 360) + 2
  return { viento, grados: sentido > 0 ? vueltas * 360 + grados : grados - vueltas * 360 }
}
