import { ceder, llevar, retener, suelo, vuelo, type Camara, type Limites, type Punto } from './camara.ts'

const TOLERANCIA = 9 // píxeles que puede moverse un dedo sin dejar de ser un toque
const FRENO = 0.3 // segundos que tarda la inercia en perder dos tercios
const RECUERDO = 80 // ms de gesto que cuentan para la inercia

type Conexion = {
  limites: Limites
  /** La persona prefiere menos movimiento: sin vuelos, inercia ni destellos que crecen. */
  sinMovimiento: boolean
  /** Algo ha cambiado: hay que pintar otro fotograma. */
  onCambio: () => void
  onToque: (punto: Punto) => void
}

/** Convierte dedos, ratón y rueda en movimientos de cámara. No sabe nada de React ni de three. */
export class Navegador {
  camara: Camara
  limites: Limites
  /** Sitio del suelo que se toca, y con qué fuerza se ilumina. */
  dedo = { x: 0, z: 0, fuerza: 0 }
  sinMovimiento = false

  private avisos: Pick<Conexion, 'onCambio' | 'onToque'> = { onCambio: () => {}, onToque: () => {} }
  private dedos = new Map<number, Punto>()
  /** Cámara sin la resistencia de los bordes. */
  private libre: Camara
  private inicio: (Punto & { t: number }) | null = null
  private rastro: { x: number; z: number; d: number; t: number }[] = []
  private inercia = { x: 0, z: 0, d: 0 }
  private viaje: { en: (t: number) => Camara; duracion: number; va: number } | null = null
  private encima = false
  /** Zoom de la rueda que falta por hacer, y el píxel que no debe moverse. */
  private giro = { x: 0, y: 0, queda: 0 }

  constructor(camara: Camara, limites: Limites) {
    this.camara = this.libre = camara
    this.limites = limites
  }

  conectar({ limites, sinMovimiento, ...avisos }: Conexion) {
    this.limites = limites
    this.sinMovimiento = sinMovimiento
    this.avisos = avisos
  }

  volarA(destino: Camara) {
    this.giro.queda = 0
    this.inercia = { x: 0, z: 0, d: 0 }
    if (this.sinMovimiento) this.camara = destino
    else this.viaje = { ...vuelo(this.camara, destino), va: 0 }
    this.avisos.onCambio()
  }

  baja(id: number, punto: Punto, t: number) {
    this.viaje = null
    this.giro.queda = 0
    this.inercia = { x: 0, z: 0, d: 0 }
    this.libre = this.camara
    this.dedos.set(id, punto)
    this.rastro = []
    this.inicio = this.dedos.size === 1 ? { ...punto, t } : null
    this.senalar(this.medio())
    this.avisos.onCambio()
  }

  mueve(id: number, punto: Punto, t: number) {
    if (!this.dedos.has(id)) {
      // Ratón sin pulsar: solo ilumina.
      if (this.dedos.size === 0) {
        this.encima = true
        this.senalar(punto)
        this.avisos.onCambio()
      }
      return
    }
    if (this.inicio && Math.hypot(punto.x - this.inicio.x, punto.y - this.inicio.y) < TOLERANCIA) return
    this.inicio = null
    const [antes, abiertos] = [this.medio(), this.apertura()]
    this.dedos.set(id, punto)
    const zoom = abiertos ? abiertos / Math.max(1, this.apertura()) : 1
    this.libre = llevar(this.libre, this.limites.lienzo, antes, this.medio(), this.libre.d * zoom)
    this.camara = ceder(this.libre, this.limites)
    this.rastro = [...this.rastro.filter((r) => t - r.t < RECUERDO), { ...this.camara, t }]
    this.senalar(this.medio())
    this.avisos.onCambio()
  }

  sube(id: number, t: number, cancelado = false) {
    const punto = this.dedos.get(id)
    if (!punto) return
    this.dedos.delete(id)
    if (this.inicio && !cancelado) this.avisos.onToque(this.inicio)
    else if (this.dedos.size === 0 && !this.sinMovimiento) this.soltar(t)
    // El dedo que queda sigue arrastrando sin saltos.
    this.libre = this.camara
    // Al pellizcar, los dos dedos no se levantan a la vez: el impulso se guarda para el último.
    if (this.dedos.size === 0) this.rastro = []
    this.inicio = null
    this.avisos.onCambio()
  }

  sale() {
    this.encima = false
    this.avisos.onCambio()
  }

  rueda(punto: Punto, delta: number) {
    this.viaje = null
    this.inercia = { x: 0, z: 0, d: 0 }
    this.giro = { ...punto, queda: this.giro.queda + delta }
    if (this.sinMovimiento) this.girar(1)
    this.avisos.onCambio()
  }

  /** Hace una parte del zoom pendiente, para que cada muesca de la rueda no sea un salto. */
  private girar(parte: number) {
    const { queda, ...punto } = this.giro
    const hace = Math.abs(queda) < 0.002 ? queda : queda * parte
    const { d } = retener({ ...this.camara, d: this.camara.d * Math.exp(hace) }, this.limites)
    // En el tope no se acumula zoom que luego haya que deshacer.
    const topa = Math.abs(d - this.camara.d * Math.exp(hace)) > 0.01
    this.camara = this.libre = retener(llevar(this.camara, this.limites.lienzo, punto, punto, d), this.limites)
    this.giro.queda = topa ? 0 : queda - hace
  }

  /** Avanza el movimiento pendiente. Devuelve si queda algo por mover. */
  avanzar(segundos: number): boolean {
    const meta = this.dedos.size > 0 ? 1 : this.encima ? 0.55 : 0
    const paso = this.sinMovimiento ? 1 : 1 - Math.exp(-segundos / 0.09)
    this.dedo.fuerza += (meta - this.dedo.fuerza) * paso
    const brilla = Math.abs(meta - this.dedo.fuerza) > 0.01
    if (!brilla) this.dedo.fuerza = meta

    if (this.viaje) {
      this.viaje.va += (segundos * 1000) / this.viaje.duracion
      this.camara = this.viaje.en(this.viaje.va)
      if (this.viaje.va >= 1) this.viaje = null
      return true
    }
    if (this.giro.queda) {
      this.girar(1 - Math.exp(-segundos / 0.07))
      return true
    }
    if (this.dedos.size > 0) return brilla
    return this.deslizar(segundos) || brilla
  }

  private deslizar(segundos: number) {
    const { x, z, d } = this.inercia
    const sigue = Math.hypot(x, z) > this.camara.d * 0.004 || Math.abs(d) > 0.01
    if (sigue) {
      this.camara = { x: this.camara.x + x * segundos, z: this.camara.z + z * segundos, d: this.camara.d * Math.exp(d * segundos) }
      const queda = Math.exp(-segundos / FRENO)
      this.inercia = { x: x * queda, z: z * queda, d: d * queda }
    }
    // Vuelta elástica al límite.
    const tope = retener(this.camara, this.limites)
    const fuera = Math.hypot(this.camara.x - tope.x, this.camara.z - tope.z) + Math.abs(this.camara.d - tope.d)
    if (fuera > this.camara.d * 0.0005) {
      const s = this.sinMovimiento ? 1 : 1 - Math.exp(-segundos / 0.1)
      const c = this.camara
      this.camara = { x: c.x + (tope.x - c.x) * s, z: c.z + (tope.z - c.z) * s, d: c.d + (tope.d - c.d) * s }
      return true
    }
    return sigue
  }

  private soltar(t: number) {
    const [a, b] = [this.rastro[0], this.rastro.at(-1)]
    // Si el dedo se ha parado antes de soltar, el mapa también.
    if (!a || !b || b.t - a.t < 8 || t - b.t > 60) return
    const s = (b.t - a.t) / 1000
    this.inercia = { x: (b.x - a.x) / s, z: (b.z - a.z) / s, d: Math.max(-3, Math.min(3, Math.log(b.d / a.d) / s)) }
  }

  private medio(): Punto {
    const puntos = [...this.dedos.values()].slice(0, 2)
    return { x: puntos.reduce((s, p) => s + p.x, 0) / puntos.length, y: puntos.reduce((s, p) => s + p.y, 0) / puntos.length }
  }

  private apertura() {
    const [a, b] = this.dedos.values()
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }

  private senalar(punto: Punto) {
    Object.assign(this.dedo, suelo(this.camara, this.limites.lienzo, punto))
  }
}
