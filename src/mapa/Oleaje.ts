// Cuándo se mueve el mar. No sabe nada de React ni de three.

/** Con el mapa parado, el mar se pinta 20 veces por segundo: más no se nota y gasta batería. */
export const PASO = 50
/** Milisegundos sin tocar nada hasta que el mar se calma. */
export const VELA = 45_000
/** Un fotograma del mar que tarda más que esto dice que el móvil no puede con él. */
export const APURO = 130
/** Fotogramas apurados, casi seguidos, que hacen falta para dejar el mar quieto. */
export const PACIENCIA = 12
/** Segundos que tarda en calmarse o en levantarse. */
const INERCIA = 1.2

export class Oleaje {
  /** Segundos de mar. Avanza más despacio al calmarse, y así nunca da saltos. */
  tiempo = 0
  private fuerza = 0
  private tocado = 0
  private antes = 0
  private apuros = 0
  private dormido = false
  /** El último fotograma lo pidió el mar, así que su retraso mide lo que cuesta pintar. */
  private suyo = false

  /** Alguien ha tocado el mapa. */
  despertar(ahora: number) {
    this.tocado = ahora
  }

  avanzar(ahora: number, quieto: boolean) {
    this.tocado ||= ahora
    const pasa = this.antes ? ahora - this.antes : 0
    this.antes = ahora
    // Un parón largo es la página, que estaba detrás.
    if (this.suyo && pasa < 1000) this.apuros = Math.max(0, this.apuros + (pasa > APURO ? 1 : -0.5))
    this.suyo = false
    const segundos = Math.min(pasa, 100) / 1000
    const meta = quieto || this.rendido || ahora - this.tocado > VELA ? 0 : 1
    this.fuerza += (meta - this.fuerza) * (1 - Math.exp(-segundos / INERCIA))
    if (quieto || (meta === 0 && this.fuerza < 0.02)) this.fuerza = 0
    this.dormido = meta === 0 && this.fuerza === 0
    this.tiempo += segundos * this.fuerza
  }

  /** Con el mapa parado, milisegundos hasta el siguiente fotograma del mar, o null si está en calma. */
  espera(): number | null {
    if (this.dormido) return null
    this.suyo = true
    return PASO
  }

  /** El móvil no da para el oleaje: el mar se queda dibujado y quieto hasta que se recargue la página. */
  private get rendido() {
    return this.apuros >= PACIENCIA
  }
}
