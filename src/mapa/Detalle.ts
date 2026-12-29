import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Texture, Vector2, type IUniform, type WebGLRenderer } from 'three'
import { registrar } from '../fallos/registro.ts'
import type { Lienzo } from './camara.ts'
import type { Corte, Entrega, Pedido } from './cortes.worker.ts'
import { uniformes } from './materiales.ts'
import type { Navegador } from './Navegador.ts'
import { pueblo } from '../pueblos/pueblos.ts'
import type { PedidoSuelo } from './suelo.worker.ts'
import { ASOMA, CORTES, DIBUJADAS, HOJA, huecos, LADO, MARGEN, NIVELES, PLENO, quererTeselas, type Tesela } from './teselas.ts'

/** Descargas a la vez. */
const DESCARGAS = 6
/** Teselas que pasan a la gráfica en cada fotograma, para repartir el esfuerzo. */
const POR_FOTOGRAMA = 2
/** Milisegundos que tarda una tesela en fundirse con lo que tiene debajo. */
const FUNDIDO = 200

/** La hoja se pide antes de que haga falta, para que esté puesta al acercarse. */
const PREPARA = 1500
/** Una descarga que falla se repite a los 2, 4, 8 y 16 segundos. Después, solo si se vuelve al sitio o vuelve la red. */
const PRIMERA_PAUSA = 2000
const MAX_FALLOS = 5
const FRANJAS: Corte[] = Array.from({ length: HOJA.alto / HOJA.franja }, (_, i) => ({ x: 0, y: i * HOJA.franja, ancho: HOJA.ancho, alto: HOJA.franja }))

type Puesta = { hueco: number; vista: number; tesela: Tesela; opaca: number }

/**
 * El dibujo que aparece al acercarse. Debajo está siempre la hoja, con toda la isla, y encima las teselas de lo que se
 * ve, que solo la afinan: así arrastrar nunca descubre un hueco. Las teselas comparten una única textura con huecos
 * fijos, y mientras se arrastra no se reserva ni se libera memoria.
 */
export class Detalle {
  private atlas: Texture | null = null
  private columnas = 0
  private filas = 0
  private hoja: Texture | null = null
  private franjas: ImageBitmap[] = []
  private hojaLista = false
  private puestas = new Map<string, Puesta>()
  private libres: number[] = []
  private pedidas = new Set<string>()
  /** Cuántas veces ha fallado cada una y desde cuándo se puede volver a pedir. */
  private fallidas = new Map<string, { veces: number; desde: number }>()
  /** Descargadas que aún no han pasado a la gráfica. */
  private llegadas: { ruta: string; trozos: ImageBitmap[] }[] = []
  private turno = 0
  private lector: Worker | null = null
  /** Dibuja las teselas de cerca. */
  private pintor: Worker | null = null
  private readonly avisar: () => void
  private piezas: { id: string; uniforms: Record<string, IUniform> }[]

  /** `avisar` pide otro fotograma cuando llega una imagen con el mapa parado. */
  constructor(piezas: { id: string; uniforms: Record<string, IUniform> }[], avisar: () => void) {
    this.piezas = piezas
    this.avisar = avisar
    window.addEventListener('online', () => {
      this.fallidas.clear()
      avisar()
    })
  }

  private encender() {
    return this.escuchar(new Worker(new URL('./cortes.worker.ts', import.meta.url), { type: 'module' }), (ruta) => !esDibujada(ruta), () => (this.lector = null))
  }

  private escuchar(lector: Worker, suya: (ruta: string) => boolean, olvidar: () => void) {
    lector.onmessage = ({ data: { ruta, trozos } }: MessageEvent<Entrega>) => {
      if (trozos) this.fallidas.delete(ruta)
      if (trozos && ruta === HOJA.ruta) this.franjas = trozos
      else if (trozos) this.llegadas.push({ ruta, trozos })
      else this.fallar(ruta)
      this.avisar()
    }
    // Si el lector no arranca, no contesta a nada de lo pedido: se da por fallido y se prueba con otro.
    lector.onerror = (e) => {
      registrar('detalle', new Error(`No arranca el lector de teselas: ${e.message ?? 'no llega'}`))
      lector.terminate()
      olvidar()
      const llegadas = new Set(this.llegadas.map(({ ruta }) => ruta))
      for (const ruta of this.pedidas) if (suya(ruta) && !llegadas.has(ruta) && !(ruta === HOJA.ruta && this.franjas.length)) this.fallar(ruta)
      this.avisar()
    }
    return lector
  }

  /** Sin una tesela, se sigue viendo lo que hay debajo. */
  private fallar(ruta: string) {
    this.pedidas.delete(ruta)
    const veces = (this.fallidas.get(ruta)?.veces ?? 0) + 1
    if (veces === MAX_FALLOS) registrar('detalle', new Error('No llega una imagen del mapa'))
    const pausa = veces < MAX_FALLOS ? PRIMERA_PAUSA * 2 ** (veces - 1) : Infinity
    this.fallidas.set(ruta, { veces, desde: performance.now() + pausa })
    // Con el mapa parado nadie volvería a pedirla.
    if (pausa < Infinity) setTimeout(this.avisar, pausa + 50)
  }

  /** Devuelve si queda algo por fundir o por pasar a la gráfica. */
  avanzar(gl: WebGLRenderer, segundos: number, { camara, destino, limites: { lienzo }, sinMovimiento }: Navegador, elegido: string | null): boolean {
    this.turno++
    if (camara.d < PREPARA || elegido) {
      this.atlas ??= this.reservar(lienzo)
      this.pedir(HOJA.ruta, FRANJAS)
    }
    const caja = elegido ? pueblo(elegido).caja : null
    const caben = this.columnas * this.filas
    // Lo del final del viaje se pide al salir, para que esté puesto al llegar.
    const quiere = new Map(quererTeselas(camara, lienzo, caja, caben).map((t) => [t.ruta, t]))
    for (const t of destino ? quererTeselas(destino, lienzo, caja, caben) : []) if (quiere.size < caben) quiere.set(t.ruta, t)
    for (const ruta of quiere.keys()) {
      const puesta = this.puestas.get(ruta)
      if (puesta) puesta.vista = this.turno
      else if (DIBUJADAS.has(quiere.get(ruta)!.nivel)) this.pintar(quiere.get(ruta)!)
      else this.pedir(ruta, CORTES)
    }
    // Una descarga fallida se reintenta la próxima vez que haga falta.
    for (const ruta of this.fallidas.keys()) if (!quiere.has(ruta) && ruta !== HOJA.ruta) this.fallidas.delete(ruta)

    this.ponerHoja(gl)
    for (let i = 0; i < POR_FOTOGRAMA && this.llegadas.length; i++) this.ponerTesela(gl, quiere)

    const paso = sinMovimiento ? 1 : 1 - Math.exp(-segundos / 0.16)
    const acercar = (u: IUniform<number>, meta: number) => {
      const falta = meta - u.value
      const sigue = paso < 1 && Math.abs(falta) > 0.01
      u.value += sigue ? falta * paso : falta
      return sigue
    }
    let fundiendo = acercar(uniformes.uConHoja, this.hojaLista ? 1 : 0)
    // El elegido enseña su dibujo a cualquier distancia, porque es el que se está mirando.
    const meta = Math.min(1, Math.max(0, (ASOMA - camara.d) / (ASOMA - PLENO)))
    for (const { id, uniforms } of this.piezas) if (acercar(uniforms.uDibujo, id === elegido ? 1 : meta)) fundiendo = true
    for (const puesta of this.puestas.values()) {
      if (puesta.opaca === 1) continue
      puesta.opaca = sinMovimiento ? 1 : Math.min(1, puesta.opaca + (segundos * 1000) / FUNDIDO)
      this.apuntar(puesta)
      fundiendo = true
    }
    return fundiendo || this.llegadas.length > 0 || this.franjas.length > 0
  }

  /** La gráfica ha olvidado las imágenes: hay que traerlas otra vez. */
  vaciar() {
    for (const { tesela } of this.puestas.values()) this.borrar(tesela)
    this.puestas.clear()
    this.atlas?.dispose()
    this.hoja?.dispose()
    this.atlas = this.hoja = uniformes.uHoja.value = null
    this.hojaLista = false
    uniformes.uConHoja.value = 0
    for (const trozo of [...this.franjas, ...this.llegadas.flatMap(({ trozos }) => trozos)]) trozo.close()
    this.franjas = []
    this.llegadas = []
    this.pedidas.clear()
    this.fallidas.clear()
  }

  private pedir(ruta: string, cortes: Corte[]) {
    if (performance.now() < (this.fallidas.get(ruta)?.desde ?? 0)) return
    if (this.pedidas.has(ruta) || (ruta === HOJA.ruta && this.hoja) || this.pedidas.size >= DESCARGAS) return
    this.pedidas.add(ruta)
    this.lector ??= this.encender()
    this.lector.postMessage({ ruta, cortes } satisfies Pedido)
  }

  /** Las de cerca se dibujan aquí mismo. En un navegador sin lienzos aparte, se queda la tesela fina. */
  private pintar({ ruta, nivel, c, f }: Tesela) {
    if (typeof OffscreenCanvas === 'undefined' || performance.now() < (this.fallidas.get(ruta)?.desde ?? 0)) return
    if (this.pedidas.has(ruta) || this.pedidas.size >= DESCARGAS) return
    this.pedidas.add(ruta)
    this.pintor ??= this.escuchar(new Worker(new URL('./suelo.worker.ts', import.meta.url), { type: 'module' }), esDibujada, () => (this.pintor = null))
    const { mide } = NIVELES[nivel]
    this.pintor.postMessage({ ruta, x: c * mide, z: f * mide, mide, lado: LADO, margen: MARGEN, niveles: CORTES.length } satisfies PedidoSuelo)
  }

  private reservar(lienzo: Lienzo) {
    const { columnas, filas } = huecos(lienzo)
    Object.assign(this, { columnas, filas })
    this.libres = Array.from({ length: columnas * filas }, (_, i) => i)
    uniformes.uHuecos.value.set(columnas, filas)
    const atlas = lienzoVacio(columnas * LADO, filas * LADO)
    // Un nivel por cada tamaño que trae la tesela.
    atlas.mipmaps = CORTES.map((_, i) => ({ data: null as never, width: (columnas * LADO) >> i, height: (filas * LADO) >> i }))
    uniformes.uAtlas.value = atlas
    return atlas
  }

  /** Una franja por fotograma. */
  private ponerHoja(gl: WebGLRenderer) {
    const franja = this.franjas.shift()
    if (!franja) return
    if (!this.hoja) {
      this.hoja = lienzoVacio(HOJA.ancho, HOJA.alto)
      this.hoja.generateMipmaps = true
    }
    // Las versiones reducidas se calculan una vez, con la hoja completa.
    this.hoja.mipmapsAutoUpdate = this.franjas.length === 0
    copiar(gl, franja, this.hoja, 0, (FRANJAS.length - 1 - this.franjas.length) * HOJA.franja, 0)
    if (this.franjas.length) return
    this.pedidas.delete(HOJA.ruta)
    uniformes.uHoja.value = this.hoja
    this.hojaLista = true
  }

  private ponerTesela(gl: WebGLRenderer, quiere: Map<string, Tesela>) {
    const { ruta, trozos } = this.llegadas.shift()!
    this.pedidas.delete(ruta)
    const tesela = quiere.get(ruta)
    const hueco = tesela && (this.libres.pop() ?? this.desalojar(quiere))
    if (!tesela || hueco === undefined) {
      // Ha llegado tarde: ya se ha pasado de largo.
      for (const trozo of trozos) trozo.close()
      return
    }
    const [x, y] = [(hueco % this.columnas) * LADO, Math.floor(hueco / this.columnas) * LADO]
    trozos.forEach((trozo, nivel) => copiar(gl, trozo, this.atlas!, x >> nivel, y >> nivel, nivel))
    const puesta = { hueco, vista: this.turno, tesela, opaca: 0 }
    this.puestas.set(ruta, puesta)
    this.apuntar(puesta)
  }

  /** El hueco de la tesela que hace más que no se ve. Nunca el de una que se quiera. */
  private desalojar(quiere: Map<string, Tesela>) {
    let vieja: Puesta | undefined
    for (const [ruta, puesta] of this.puestas) if (!quiere.has(ruta) && (!vieja || puesta.vista < vieja.vista)) vieja = puesta
    if (!vieja) return undefined
    this.puestas.delete(vieja.tesela.ruta)
    this.borrar(vieja.tesela)
    return vieja.hueco
  }

  /** Dice a la gráfica en qué hueco está la tesela y cuánto se ve. */
  private apuntar({ hueco, tesela, opaca }: Puesta) {
    escribir(tesela, [hueco % this.columnas, Math.floor(hueco / this.columnas), 0, Math.round(opaca * 255)])
  }

  private borrar(tesela: Tesela) {
    escribir(tesela, [0, 0, 0, 0])
  }
}

const esDibujada = (ruta: string) => DIBUJADAS.has(ruta.split('/')[3])
const INDICES = { media: 'uIndiceMedia', fina: 'uIndiceFina', calle: 'uIndiceCalle', acera: 'uIndiceAcera' } as const

const escribir = ({ nivel, c, f }: Tesela, valores: number[]) => {
  const indice = uniformes[INDICES[nivel]].value
  ;(indice.image.data as Uint8Array).set(valores, (f * NIVELES[nivel].hay[0].length + c) * 4)
  indice.needsUpdate = true
}

const copiar = (gl: WebGLRenderer, trozo: ImageBitmap, destino: Texture, x: number, y: number, nivel: number) => {
  gl.copyTextureToTexture(new Texture(trozo), destino, null, new Vector2(x, y), 0, nivel)
  trozo.close()
}

/** Textura reservada en la gráfica, a la espera de sus trozos. La primera fila es el norte, igual que en el mapa. */
const lienzoVacio = (ancho: number, alto: number) => {
  const textura: Texture = new DataTexture(null, ancho, alto)
  textura.minFilter = LinearMipmapLinearFilter
  textura.magFilter = LinearFilter
  textura.source.dataReady = false
  textura.needsUpdate = true
  return textura
}
