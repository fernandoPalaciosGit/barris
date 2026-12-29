import { CanvasTexture } from 'three'
import { uniformes } from './materiales.ts'
import { pueblo } from '../pueblos/pueblos.ts'

/** Píxeles de la imagen y de la silueta que va en su centro; el resto es sitio para el difuminado. */
const LADO = 256
const DENTRO = 144
/** Difuminado y desvío de la sombra, en unidades del mapa: la luz viene del noroeste. */
const BLANDA = 9
const DESVIO = { x: 0.45, z: 0.6 }

/** Sombra del pueblo que está en el aire: su silueta difuminada, que se dibuja una vez por pueblo. */
export class Sombra {
  private de: string | null = null
  private readonly lienzo = document.createElement('canvas')
  private textura: CanvasTexture | null = null

  /** Sigue a la pieza más alta. Mientras una baja y otra sube se apaga, y así cambia de dueña sin que se vea. */
  poner(piezas: { id: string; y: number }[]) {
    let [alta, segunda] = [piezas[0], 0]
    for (const p of piezas) {
      if (p.y > alta.y) [alta, segunda] = [p, alta.y]
      else if (p !== alta) segunda = Math.max(segunda, p.y)
    }
    const caja = uniformes.uSombraCaja.value
    if (alta.y <= 0.05) return caja.set(0, 0, 1, 0)
    const [x0, z0, x1, z1] = pueblo(alta.id).caja
    const lado = (Math.max(x1 - x0, z1 - z0) * LADO) / DENTRO
    if (alta.id !== this.de) this.dibujar(alta.id, (LADO / lado) * BLANDA)
    return caja.set(
      (x0 + x1) / 2 - lado / 2 + alta.y * DESVIO.x,
      (z0 + z1) / 2 - lado / 2 + alta.y * DESVIO.z,
      lado,
      Math.min(1, (alta.y - Math.max(0, segunda)) / 8),
    )
  }

  private dibujar(id: string, difuso: number) {
    this.de = id
    this.lienzo.width = this.lienzo.height = LADO
    const pincel = this.lienzo.getContext('2d')
    if (!pincel) return
    // Solo se quiere la sombra: la silueta se dibuja fuera de la imagen. `filter` no existe en los iPhone antiguos.
    pincel.shadowColor = '#000'
    pincel.shadowBlur = difuso
    pincel.shadowOffsetX = LADO * 2
    pincel.translate((LADO - DENTRO) / 2 - LADO * 2, (LADO - DENTRO) / 2)
    pincel.scale(DENTRO / 40, DENTRO / 40)
    pincel.fill(new Path2D(pueblo(id).silueta))
    this.textura ??= new CanvasTexture(this.lienzo)
    this.textura.flipY = false
    this.textura.needsUpdate = true
    uniformes.uSombra.value = this.textura
  }
}
