// El dedo que, sin que nadie toque, enseña que los pueblos se tocan. No sabe nada de React ni de three.

/** Un pueblo y el sitio del suelo donde el dedo lo toca. */
export type Parada = {
  id: string
  x: number
  z: number
  /** Un dedo de verdad daría ahí con ese pueblo. Cuesta saberlo, así que solo se mira la que sale elegida. */
  vale: () => boolean
}
export type Dedo = {
  x: number
  z: number
  /** 1 flotando, 0 tocando el mapa. */
  alto: number
  /** Pueblo al que va o que tiene debajo. */
  id: string
  /** Pueblo que está tocando. */
  toca: string | null
}
type Situacion = {
  /** Hay motivo para guiar: ningún pueblo abierto, y la isla de lejos o la persona aún sin estrenarse. */
  puede: boolean
  /** La persona prefiere menos movimiento: el dedo se queda quieto sobre un pueblo. */
  quieto: boolean
  /** Distancia de la cámara, para que el paso sea igual de lento de cerca que de lejos. */
  d: number
  paradas: () => Parada[]
}

// Tiempos en milisegundos.
export const REPOSO = 3000 // sin tocar nada, antes de que aparezca el dedo
const BAJADA = 450
const TOQUE = 2300
const SUBIDA = 500
/** Pueblos por ronda. Entre rondas no se pinta nada, para no gastar batería. */
export const RONDA = 3
export const DESCANSO = 7000
/** Quien no ha tocado nada en varias rondas está mirando otra cosa: el dedo sale mucho menos. */
export const RONDAS_SEGUIDAS = 3
export const DESCANSO_LARGO = 45_000
const MEMORIA = 6

const suave = (t: number) => t * t * (3 - 2 * t)

export class Guia {
  dedo: Dedo | null = null
  private readonly azar: () => number
  private vuelve: number
  private podia = true
  private desde = { x: 0, z: 0 }
  private parada: Parada | null = null
  private salida = 0
  private viaje = 0
  private hechas = 0
  /** Rondas enteras desde la última vez que alguien tocó algo. */
  private rondas = 0
  private recientes: string[] = []

  constructor(empieza: number, azar: () => number = Math.random) {
    this.vuelve = empieza
    this.azar = azar
  }

  /** La persona ha tocado algo: el dedo se aparta y espera. */
  interrumpir(ahora: number) {
    this.rondas = 0
    this.retirar(Math.max(this.vuelve, ahora + REPOSO))
  }

  /** Milisegundos hasta que haya que volver a pintar, o null si no hace falta. */
  espera(ahora: number): number | null {
    return this.podia && !this.dedo ? Math.max(0, this.vuelve - ahora) : null
  }

  /** Devuelve si el dedo sigue en marcha. */
  avanzar(ahora: number, { puede, quieto, d, paradas }: Situacion): boolean {
    if (puede !== this.podia) {
      this.podia = puede
      this.interrumpir(ahora)
    }
    if (!puede || ahora < this.vuelve) return false
    if (!this.parada && !this.partir(ahora, d, paradas())) {
      this.vuelve = ahora + REPOSO
      return false
    }
    const { id, x, z } = this.parada!
    if (quieto) {
      this.dedo = { x, z, alto: 0, id, toca: id }
      return false
    }
    const lleva = ahora - this.salida
    const s = suave(Math.min(1, lleva / this.viaje))
    const tocando = lleva - this.viaje - BAJADA
    const baja = Math.min(1, Math.max(0, (lleva - this.viaje) / BAJADA))
    const sube = Math.min(1, Math.max(0, (tocando - TOQUE) / SUBIDA))
    this.dedo = {
      x: this.desde.x + (x - this.desde.x) * s,
      // Un poco de arco, como una mano que se levanta para cambiar de sitio.
      z: this.desde.z + (z - this.desde.z) * s - Math.sin(Math.PI * s) * d * 0.02,
      alto: 1 - suave(baja) + suave(sube),
      id,
      toca: tocando >= 0 && tocando < TOQUE ? id : null,
    }
    if (sube < 1) return true
    this.hechas++
    this.desde = { x, z }
    this.parada = null
    if (this.hechas < RONDA && this.partir(ahora, d, paradas())) return true
    this.rondas++
    this.retirar(ahora + (this.rondas < RONDAS_SEGUIDAS ? DESCANSO : DESCANSO_LARGO))
    return false
  }

  private retirar(vuelve: number) {
    this.vuelve = vuelve
    this.dedo = null
    this.parada = null
    this.hechas = 0
  }

  private partir(ahora: number, d: number, paradas: Parada[]) {
    const parada = this.sortear(paradas.filter((p) => !this.recientes.includes(p.id))) ?? this.sortear(paradas)
    if (!parada) return false
    // El primero de la ronda llega desde abajo, por donde entraría la mano.
    if (!this.hechas) this.desde = { x: parada.x + d * 0.04, z: parada.z + d * 0.09 }
    this.parada = parada
    this.salida = ahora
    this.viaje = 1500 + Math.min(1, Math.hypot(parada.x - this.desde.x, parada.z - this.desde.z) / d / 0.35) * 1700
    this.recientes = [...this.recientes, parada.id].slice(-MEMORIA)
    return true
  }

  private sortear(paradas: Parada[]) {
    const quedan = [...paradas]
    while (quedan.length) {
      const [parada] = quedan.splice(Math.floor(this.azar() * quedan.length), 1)
      if (parada.vale()) return parada
    }
    return null
  }
}
