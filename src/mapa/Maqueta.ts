import { BufferAttribute, DataTexture, LinearFilter, Mesh, PlaneGeometry, Raycaster, RedFormat, Vector2, Vector3, type Camera, type Texture, type WebGLRenderer } from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { areaDe, areaEn, CORTES, fuerzaAreas, PARTIDAS } from '../areas/areas.ts'
import { DE_LEJOS, grano, type Lienzo, type Punto } from './camara.ts'
import { Guia, type Parada } from './Guia.ts'
import { materialHueco, materialMar, materialPieza, uniformes } from './materiales.ts'
import type { Navegador } from './Navegador.ts'
import { Oleaje } from './Oleaje.ts'
import { Nucleos } from './Nucleos.ts'
import type { Nucleo } from '../nucleos/nucleos.ts'
import type { Isla } from './piezas.ts'
import { aUnidades, type Volumen } from './relieve.ts'
import { Sombra } from './Sombra.ts'
import { Ciudad } from './Ciudad.ts'
import { Detalle } from './Detalle.ts'
import { ALTO, ANCHO } from './marco.ts'
import { pueblo } from '../pueblos/pueblos.ts'

/** La isla asoma un poco del agua y deja ver su canto de marés. */
export const ORILLA = 1.2

// Tiempos en milisegundos.
const SUBIDA = 1100 // lo que tarda la isla en levantarse al abrir
const ONDA = 900
const ESPERA_GUIA = 700
/** Lo que tarda la luz en llenar el pueblo que toca la guía, y en irse. */
const DERRAME = 1300
const RETIRADA = 600
/** La guía solo insinúa el levantamiento: entero queda para el toque de verdad. */
const INSINUA = 0.3

/** Cuánto se levanta una pieza: las grandes más, para que se note igual. */
const levante = (id: string) => Math.min(14, Math.max(4, Math.sqrt(pueblo(id).area) * 0.14))

/** Segundos que tarda el color en encenderse, y en irse de la barriada que se deja: despacio, para que siempre quede algo encendido. */
const ENCIENDE = 0.1
const RELEVO = 0.45

/** Vaivén de la pieza al quedar en el aire, en segundos y en parte de su altura. Se apaga solo, y el mapa descansa. */
const VAIVEN = { ciclo: 2.8, calma: 2.6, dura: 10, alto: 0.13 }
const vaiven = (t: number) =>
  t < VAIVEN.dura ? VAIVEN.alto * Math.sin((2 * Math.PI * t) / VAIVEN.ciclo) * Math.exp(-t / VAIVEN.calma) * (1 - t / VAIVEN.dura) : 0

const trazo = (color: string, linewidth: number) => {
  const material = new LineMaterial({ color, linewidth })
  // Un paso hacia el ojo: si no, la ladera del vecino se come media línea y el trazo sale mordido.
  material.onBeforeCompile = (programa) => {
    programa.vertexShader = programa.vertexShader.replace('gl_Position = clip;', 'clip.z -= 0.0005 * clip.w;\n\t\t\tgl_Position = clip;')
  }
  return material
}
/** Grosor de un linde, y lo que engorda el que separa dos áreas. */
const LINDE = 1.25
const REFUERZO = 0.9
const lineas = (posiciones: Float32Array, material: LineMaterial) => new LineSegments2(new LineSegmentsGeometry().setPositions(posiciones), material)

/** Los objetos de three que forman la isla y lo que cambia en ellos de un fotograma a otro. */
export class Maqueta {
  readonly piezas
  readonly lindes: LineSegments2
  /** Los lindes que separan también dos áreas. */
  private readonly fronteras: LineSegments2
  /** Lo que parte en dos una barriada que cae en dos distritos. */
  private readonly cortes: LineSegments2
  readonly ciudad: Ciudad
  readonly mar: Mesh
  readonly detalle: Detalle
  alza = 0
  readonly guia = new Guia(performance.now() + SUBIDA + ESPERA_GUIA)
  /** Ya se ha abierto algún pueblo. */
  private estrenada = false
  private readonly realce = trazo('#ffffff', 1.7)
  private readonly realceGuia = new LineMaterial({ color: '#ffffff', linewidth: 1.9, transparent: true })
  readonly oleaje = new Oleaje()
  private readonly sombra = new Sombra()
  private inicio = 0
  private onda = 0

  constructor({ formas, interiores, fronteras, orilla, orla }: Isla, relieve: Texture, costa: Texture, lindes: Texture, entorno: Texture, ladera: Texture, avisar: () => void) {
    uniformes.uLindes.value = lindes
    uniformes.uLadera.value = ladera
    const distancias = new DataTexture(orla.datos, orla.ancho, orla.alto, RedFormat)
    distancias.unpackAlignment = 1
    distancias.minFilter = distancias.magFilter = LinearFilter
    distancias.needsUpdate = true
    uniformes.uOrla.value = distancias
    uniformes.uOrlaCaja.value.set(...orla.caja)
    this.piezas = formas.map(({ id, malla, linde }) => {
      const pieza = new Mesh(malla, materialPieza(relieve, pueblo(id).caja))
      const contorno = new LineSegments2(linde, this.realce)
      contorno.visible = false
      pieza.name = id
      pieza.add(contorno)
      const hueco = new Mesh(malla, materialHueco)
      hueco.position.y = -ORILLA + 0.05
      hueco.visible = false
      return { id, pieza, hueco, contorno, aire: 0, y: 0, v: 0, color: 0, derrame: 0, marca: 0, nucleos: null as Nucleos | null }
    })
    for (const { barriada, area } of PARTIDAS) {
      const { geometry } = this.piezas.find((p) => p.id === barriada)!.pieza
      const { position } = geometry.attributes
      geometry.setAttribute('aparte', new BufferAttribute(Float32Array.from({ length: position.count }, (_, i) => Number(areaEn(barriada, position.getX(i), position.getZ(i)) === area)), 1))
    }
    this.ciudad = new Ciudad(this.piezas.map(({ pieza }) => pieza), avisar)
    this.detalle = new Detalle(this.piezas.map(({ id, pieza: { material } }) => ({ id, uniforms: material.uniforms })), avisar)
    this.lindes = lineas(interiores, trazo('#ffffff', LINDE))
    this.fronteras = lineas(fronteras, trazo('#ffffff', LINDE))
    this.lindes.add(this.fronteras)
    this.cortes = lineas(Float32Array.from(CORTES, (n, i) => (i % 3 === 1 ? aUnidades(n) : n)), trazo('#ffffff', LINDE + REFUERZO))
    this.cortes.material.transparent = true
    this.cortes.visible = false
    this.lindes.add(this.cortes)
    this.lindes.add(lineas(orilla, trazo('#fbfdf6', 0.8)))
    this.mar = new Mesh(new PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2).translate(ANCHO / 2, 0, ALTO / 2), materialMar(costa, entorno))
    this.mar.renderOrder = -1
  }

  altura(id: string) {
    return this.piezas.find((p) => p.id === id)!.y
  }

  /** La pieza del elegido como queda ya levantada. */
  volumen(id: string): Volumen {
    const { geometry } = this.piezas.find((p) => p.id === id)!.pieza
    return { puntos: geometry.attributes.position.array, caras: geometry.index!.array, alto: levante(id) }
  }

  /** Pinta los núcleos sobre la pieza. Salen y se van con ella, y se tiran cuando vuelve a encajar. */
  ponerNucleos(id: string, lista: Nucleo[]) {
    const p = this.piezas.find((una) => una.id === id)!
    p.nucleos?.tirar()
    p.nucleos = new Nucleos(lista)
    p.nucleos.opacidad = Math.min(1, p.y / levante(id))
    p.pieza.add(p.nucleos)
  }

  puebloEn({ x, y }: Punto, { ancho, alto }: Lienzo, camara: Camera): string | null {
    const rayo = new Raycaster()
    rayo.setFromCamera(new Vector2((x / ancho) * 2 - 1, 1 - (y / alto) * 2), camara)
    const [toque] = rayo.intersectObjects(
      this.piezas.map((p) => p.pieza),
      false,
    )
    return toque?.object.name ?? null
  }

  /** El suelo bajo un sitio, como si su pieza estuviera encajada. */
  sueloEn({ x, z }: { x: number; z: number }): { id: string; y: number } | null {
    const rayo = new Raycaster(new Vector3(x, 1000, z), new Vector3(0, -1, 0))
    const [toque] = rayo.intersectObjects(
      this.piezas.map((p) => p.pieza),
      false,
    )
    return toque ? { id: toque.object.name, y: toque.point.y - this.altura(toque.object.name) } : null
  }

  ondaEn({ x, z }: { x: number; z: number }) {
    uniformes.uOnda.value.set(x, z, 0)
    this.onda = performance.now()
  }

  /** Avanza todas las animaciones. Devuelve si queda alguna en marcha. */
  avanzar(gl: WebGLRenderer, ahora: number, segundos: number, elegido: string | null, nav: Navegador, paradas: () => Parada[], area: string | null): boolean {
    this.inicio ||= ahora
    const lleva = ahora - this.inicio
    const quieto = nav.sinMovimiento

    const subida = quieto ? 1 : Math.min(1, lleva / SUBIDA)
    this.alza = 1 - (1 - subida) ** 3
    uniformes.uAlza.value = this.alza
    this.lindes.scale.y = this.alza

    if (elegido) this.estrenada = true
    const { d } = nav.camara
    const { entera } = nav.limites
    // Mar adentro no hay nombres que señalar.
    // De cerca, el dedo taparía las calles.
    const puede = !elegido && !nav.siguiendo && d <= entera * 1.15 && d > entera * 0.45 && (!this.estrenada || d >= entera * DE_LEJOS)
    this.oleaje.avanzar(ahora, quieto)
    uniformes.uOleaje.value = this.oleaje.tiempo
    const tocaba = this.guia.dedo?.toca
    const guiando = this.guia.avanzar(ahora, { puede, quieto, d, paradas })
    const { dedo } = this.guia
    const toca = dedo?.toca ?? null
    // La misma onda que responde a un toque de verdad.
    if (dedo && toca && toca !== tocaba && !quieto) this.ondaEn(dedo)
    uniformes.uDedo.value.set(nav.dedo.x, nav.dedo.z, nav.dedo.fuerza)
    uniformes.uGrano.value = grano(d, nav.limites.lienzo)
    uniformes.uRadio.value = nav.camara.d * 0.075

    const onda = this.onda && !quieto ? (ahora - this.onda) / ONDA : 1
    if (onda >= 1) this.onda = 0
    uniformes.uOnda.value.z = onda >= 1 ? 0 : onda

    const calma = uniformes.uCalma
    const falta = (elegido ? 1 : 0) - calma.value
    const calmando = !quieto && Math.abs(falta) > 0.01
    calma.value += calmando ? falta * (1 - Math.exp(-segundos / 0.14)) : falta

    const callando = this.marcarAreas(segundos, elegido ? 0 : fuerzaAreas(d / entera), area, quieto)
    const moviendo = this.moverPiezas(segundos, elegido, quieto)
    const afinando = this.detalle.avanzar(gl, segundos, nav, elegido)
    const creciendo = this.ciudad.avanzar(segundos, nav, elegido)
    const marcando = this.marcar(segundos, toca, elegido, quieto)
    return subida < 1 || guiando || callando || this.onda > 0 || calmando || moviendo || marcando || afinando || creciendo
  }

  /** De lejos los lindes entre barriadas se borran y queda el de cada distrito. Si se está leyendo uno, los demás se apagan. */
  private marcarAreas(segundos: number, fuerza: number, area: string | null, quieto: boolean) {
    uniformes.uAreas.value = fuerza
    this.borrarLindes(fuerza)
    this.cortes.visible = fuerza > 0
    this.cortes.material.opacity = fuerza
    let callando = false
    for (const { id, pieza } of this.piezas) {
      const callada = pieza.material.uniforms.uCallada.value as Vector2
      const aparte = PARTIDAS.find((p) => p.barriada === id)?.area ?? areaDe(id)
      const meta = new Vector2(area && areaDe(id) !== area ? 1 : 0, area && aparte !== area ? 1 : 0)
      const sigue = !quieto && callada.distanceTo(meta) > 0.01
      callada.lerp(meta, sigue ? 1 - Math.exp(-segundos / 0.15) : 1)
      callando ||= sigue
    }
    return callando
  }

  private borrarLindes(fuerza: number) {
    const { material } = this.lindes
    // Solo mientras hace falta: lo transparente se pinta después y de cerca cambiaría el orden.
    if (material.transparent !== fuerza > 0) {
      material.transparent = fuerza > 0
      material.needsUpdate = true
    }
    material.opacity = 1 - 0.8 * fuerza
    this.fronteras.material.linewidth = LINDE + REFUERZO * fuerza
  }

  private moverPiezas(segundos: number, elegido: string | null, quieto: boolean) {
    let moviendo = false
    for (const p of this.piezas) {
      const suya = p.id === elegido
      p.aire = suya && !quieto ? p.aire + segundos : 0
      const meta = levante(p.id) * (suya ? 1 + vaiven(p.aire) : p.id === this.guia.dedo?.toca ? INSINUA : 0)
      const meciendo = suya && !quieto && p.aire < VAIVEN.dura
      if (p.nucleos && !suya && p.y === 0) {
        p.nucleos.tirar()
        p.nucleos = null
      }
      const falta = (suya ? 1 : 0) - p.color
      const tinendo = !quieto && Math.abs(falta) > 0.01
      p.color += tinendo ? falta * (1 - Math.exp(-segundos / (suya ? ENCIENDE : elegido ? RELEVO : 0.15))) : falta
      if (falta) {
        p.pieza.material.uniforms.uElegido.value = p.color
        moviendo ||= tinendo
      }
      if (p.y === meta && p.v === 0 && !meciendo) continue
      // Al subir flota, con un muelle blando; al bajar encaja como una ficha.
      const [fuerza, freno] = suya ? [90, 12] : [190, 24]
      p.v += ((meta - p.y) * fuerza - p.v * freno) * segundos
      p.y += p.v * segundos
      if (quieto || (!meciendo && Math.abs(p.v) < 0.05 && Math.abs(meta - p.y) < 0.02)) [p.y, p.v] = [meta, 0]
      else moviendo = true
      p.pieza.position.y = p.y
      p.pieza.material.uniforms.uVuela.value = Math.min(1, Math.max(0, p.y / 2))
      p.hueco.visible = p.y > 0.05
      p.contorno.visible = p.y > 0.4
      if (p.nucleos) p.nucleos.opacidad = Math.min(1, Math.max(0, p.y / levante(p.id)))
    }
    this.sombra.poner(this.piezas)
    return moviendo
  }

  /** La luz sale del dedo, llena el pueblo y se para en su linde. */
  private marcar(segundos: number, toca: string | null, elegido: string | null, quieto: boolean) {
    let marcando = false
    for (const p of this.piezas) {
      const suya = p.id === toca
      if (!suya && p.marca === 0) continue
      const ms = quieto ? Infinity : segundos * 1000
      if (suya && p.marca === 0) {
        p.derrame = 0
        const { x, z } = this.guia.dedo!
        p.pieza.material.uniforms.uOrigen.value.set(x, z)
      }
      p.marca = suya ? Math.min(1, p.marca + ms / 250) : Math.max(0, p.marca - ms / RETIRADA)
      p.derrame = Math.min(1, p.derrame + ms / DERRAME)
      marcando ||= suya ? p.derrame < 1 : p.marca > 0
      const [x0, z0, x1, z1] = pueblo(p.id).caja
      const llega = 1 - (1 - p.derrame) ** 2
      p.pieza.material.uniforms.uMarca.value.set(llega * Math.hypot(x1 - x0, z1 - z0), p.marca)
      // Si la persona abre justo este pueblo, su contorno ya no es cosa de la guía.
      const prestado = p.marca > 0 && p.id !== elegido
      if (prestado) this.realceGuia.opacity = p.marca * llega
      p.contorno.material = prestado ? this.realceGuia : this.realce
      p.contorno.visible = prestado || p.y > 0.4
    }
    return marcando
  }
}
