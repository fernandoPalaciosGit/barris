import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, SphereGeometry, Vector3, type ShaderMaterial } from 'three'
import { registrar } from '../fallos/registro.ts'
import { PUEBLOS, pueblo, type Caja } from '../pueblos/pueblos.ts'
import { ojo, suelo } from './camara.ts'
import { CELDA } from './celda.ts'
import type { Bloque } from './levantar.ts'
import { materialArbol, materialEdificio } from './materiales.ts'
import type { Navegador } from './Navegador.ts'
import type { EntregaCiudad, PedidoCiudad } from './suelo.worker.ts'
import datos from './teselas.json'

/** Distancias de la cámara entre las que brota la ciudad: nada desde la primera, entera desde la segunda. */
const BROTAN = [300, 185]
/** En un móvil brota más tarde: caben menos celdas en la pantalla y en la memoria. */
const BROTAN_MOVIL = [215, 140]
const ARBOLES = [170, 105]
/** Hasta dónde se levantan celdas, contando desde el ojo. */
const ALCANZA = 330
const ALCANZA_ARBOLES = 190
const MOVIL = 860
const PEDIDOS = 4
const PAUSA = 4000

const parte = (d: number, [lejos, cerca]: number[]) => {
  const t = Math.min(1, Math.max(0, (lejos - d) / (lejos - cerca)))
  return t * t * (3 - 2 * t)
}
/** Copa sin la parte de abajo, que nunca se ve. */
const COPA = new SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.72)

type Puesta = { mallas: Mesh[]; vista: number }

/** Los edificios y los árboles. Cada celda se levanta cuando se acerca la vista y se tira cuando hace rato que no se ve. */
export class Ciudad {
  private readonly puestas = new Map<string, Puesta>()
  private readonly pedidas = new Set<string>()
  private readonly fallidas = new Map<string, number>()
  private obrero: Worker | null = null
  private turno = 0
  private readonly casas
  private readonly copas
  private readonly piezas: Mesh[]
  private readonly avisar: () => void

  constructor(piezas: Mesh[], avisar: () => void) {
    this.piezas = piezas
    this.avisar = avisar
    // Un material por pieza: el elegido tiene su propia luz y crece por su cuenta.
    this.casas = piezas.map(() => materialEdificio())
    this.copas = piezas.map(() => materialArbol())
  }

  /** Cuántas celdas se guardan. Un móvil ve menos y tiene menos memoria. */
  private caben(ancho: number) {
    return ancho < MOVIL ? 48 : 220
  }

  avanzar(segundos: number, nav: Navegador, elegido: string | null): boolean {
    this.turno++
    const { camara, limites: { lienzo }, sinMovimiento } = nav
    const [casas, copas] = [parte(camara.d, lienzo.ancho < MOVIL ? BROTAN_MOVIL : BROTAN), parte(camara.d, ARBOLES)]
    let creciendo = false
    this.piezas.forEach((pieza, i) => {
      const { uElegido } = (pieza.material as ShaderMaterial).uniforms
      const paso = sinMovimiento ? 1 : 1 - Math.exp(-segundos / 0.18)
      for (const [material, meta] of [[this.casas[i], Math.max(casas, uElegido.value)], [this.copas[i], Math.max(copas, uElegido.value)]] as const) {
        const { uCrece } = material.uniforms
        const falta = meta - uCrece.value
        const sigue = Math.abs(falta) > 0.004 && paso < 1
        uCrece.value += sigue ? falta * paso : falta
        material.uniforms.uElegido.value = uElegido.value
        creciendo ||= sigue
      }
    })
    // La que se deja conserva sus casas hasta que se le va el color.
    const suyas = new Set(this.piezas.filter((p) => p.name === elegido || (p.material as ShaderMaterial).uniforms.uElegido.value > 0.01).map((p) => p.name))
    const quiere = this.querer(nav, [...suyas].map((id) => pueblo(id).caja), casas > 0)
    for (const [celda, lejos] of quiere) {
      const puesta = this.puestas.get(celda)
      if (!puesta) this.pedir(celda)
      else {
        puesta.vista = this.turno
        for (const malla of puesta.mallas) {
          const { uCrece } = (malla.material as ShaderMaterial).uniforms
          malla.visible = uCrece.value > 0.01 && (!malla.userData.copas || lejos < ALCANZA_ARBOLES || suyas.has(malla.name))
        }
      }
    }
    for (const [celda, { mallas, vista }] of this.puestas) if (vista !== this.turno && !quiere.has(celda)) for (const m of mallas) m.visible = false
    this.tirar(this.caben(lienzo.ancho))
    return creciendo
  }

  /** Celdas que se ven, de cerca a lejos, con su distancia al ojo. */
  private querer({ camara, limites: { lienzo } }: Navegador, suyas: Caja[], cerca: boolean) {
    if (!cerca && !suyas.length) return new Map<string, number>()
    const mira = ojo(camara)
    const en = (x: number, y: number) => suelo(camara, lienzo, { x: x * lienzo.ancho, y: y * lienzo.alto })
    // Por abajo se mira un poco más allá: un edificio alto asoma antes que su pie.
    const [a, b, c, d, medio] = [en(-0.05, -0.05), en(1.05, -0.05), en(-0.05, 1.12), en(1.05, 1.12), en(0.5, 0.5)]
    const salen: [string, number, number][] = []
    for (let f = Math.max(0, Math.floor(a.z / CELDA)); f < datos.fina.length && f * CELDA < c.z; f++) {
      const t = Math.max(0, (f * CELDA - a.z) / (c.z - a.z))
      const [x0, x1] = [a.x + (c.x - a.x) * t, b.x + (d.x - b.x) * t]
      for (let col = Math.max(0, Math.floor(x0 / CELDA)); col < datos.fina[f].length && col * CELDA < x1; col++) {
        if (datos.fina[f][col] !== '1') continue
        const [x, z] = [(col + 0.5) * CELDA, (f + 0.5) * CELDA]
        const lejos = Math.hypot(x - mira.x, mira.y, z - mira.z)
        const suya = suyas.some(([x0, z0, x1, z1]) => x > x0 - CELDA / 2 && x < x1 + CELDA / 2 && z > z0 - CELDA / 2 && z < z1 + CELDA / 2)
        if (suya || (cerca && lejos < ALCANZA)) salen.push([`${col}-${f}`, lejos, Math.hypot(x - medio.x, z - medio.z) - (suya ? 1000 : 0)])
      }
    }
    salen.sort((p, q) => p[2] - q[2])
    return new Map(salen.slice(0, this.caben(lienzo.ancho)).map(([celda, lejos]) => [celda, lejos]))
  }

  private pedir(celda: string) {
    if (this.pedidas.has(celda) || this.pedidas.size >= PEDIDOS || performance.now() < (this.fallidas.get(celda) ?? 0)) return
    this.pedidas.add(celda)
    this.obrero ??= this.encender()
    const [c, f] = celda.split('-').map(Number)
    this.obrero.postMessage({ celda, c, f } satisfies PedidoCiudad)
  }

  private encender() {
    const obrero = new Worker(new URL('./suelo.worker.ts', import.meta.url), { type: 'module' })
    const fallar = (celda: string) => {
      this.fallidas.set(celda, performance.now() + PAUSA)
      setTimeout(this.avisar, PAUSA + 50)
    }
    obrero.onmessage = ({ data: { celda, bloques } }: MessageEvent<EntregaCiudad>) => {
      this.pedidas.delete(celda)
      if (bloques) this.puestas.set(celda, { mallas: bloques.flatMap((b) => this.poner(b)), vista: this.turno })
      else fallar(celda)
      this.avisar()
    }
    obrero.onerror = (e) => {
      registrar('detalle', new Error(`No arranca quien levanta los edificios: ${e.message ?? 'no llega'}`))
      obrero.terminate()
      this.obrero = null
      this.pedidas.forEach(fallar)
      this.pedidas.clear()
    }
    return obrero
  }

  private poner({ pieza, posiciones, fachada, tinta, indices, arboles, tonos }: Bloque): Mesh[] {
    const mallas: Mesh[] = []
    const radio = new Sphere()
    if (indices.length) {
      const malla = new BufferGeometry()
      const n = posiciones.length / 4
      const [sitio, pie] = [new Float32Array(n * 3), new Float32Array(n)]
      for (let i = 0; i < n; i++) {
        sitio.set(posiciones.subarray(i * 4, i * 4 + 3), i * 3)
        pie[i] = posiciones[i * 4 + 3]
      }
      malla.setAttribute('position', new BufferAttribute(sitio, 3))
      malla.setAttribute('aPie', new BufferAttribute(pie, 1))
      malla.setAttribute('aFachada', new BufferAttribute(fachada, 2))
      malla.setAttribute('aTinta', new BufferAttribute(tinta, 4, true))
      malla.setIndex(new BufferAttribute(indices, 1))
      malla.computeBoundingSphere()
      radio.copy(malla.boundingSphere!)
      mallas.push(new Mesh(malla, this.casas[pieza]))
    }
    if (tonos.length) {
      const malla = new InstancedBufferGeometry()
      malla.setIndex(COPA.index).setAttribute('position', COPA.attributes.position)
      malla.setAttribute('aArbol', new InstancedBufferAttribute(arboles, 4))
      malla.setAttribute('aTono', new InstancedBufferAttribute(tonos, 1))
      malla.instanceCount = tonos.length
      let [x0, z0, x1, z1, y] = [Infinity, Infinity, -Infinity, -Infinity, 0]
      for (let i = 0; i < arboles.length; i += 4) {
        ;[x0, x1] = [Math.min(x0, arboles[i]), Math.max(x1, arboles[i])]
        ;[z0, z1] = [Math.min(z0, arboles[i + 2]), Math.max(z1, arboles[i + 2])]
        y = Math.max(y, arboles[i + 1])
      }
      malla.boundingSphere = new Sphere(new Vector3((x0 + x1) / 2, y / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y + 2, z1 - z0) / 2 + 1)
      const copas = new Mesh(malla, this.copas[pieza])
      copas.userData.copas = true
      mallas.push(copas)
    }
    for (const m of mallas) {
      m.visible = false
      m.name = PUEBLOS[pieza].id
      this.piezas[pieza].add(m)
    }
    return mallas
  }

  /** Suelta las celdas que hace más que no se ven. */
  private tirar(caben: number) {
    if (this.puestas.size <= caben) return
    const viejas = [...this.puestas].filter(([, p]) => p.vista !== this.turno).sort((a, b) => a[1].vista - b[1].vista)
    for (const [celda, { mallas }] of viejas.slice(0, this.puestas.size - caben)) {
      for (const m of mallas) {
        m.removeFromParent()
        m.geometry.dispose()
      }
      this.puestas.delete(celda)
    }
  }
}
