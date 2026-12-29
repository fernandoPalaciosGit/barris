import { Group, type Mesh } from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import type { Nucleo } from '../nucleos/nucleos.ts'
import { aUnidades } from './relieve.ts'

/** Las zonas de la barriada elegida, solo el contorno: un relleno taparía las calles y las casas. Se dibujan sin mirar la profundidad: apoyados en el relieve, se morderían. */
export class Nucleos extends Group {
  private readonly trazo = new LineMaterial({ color: '#e2492f', linewidth: 1.6, transparent: true, depthTest: false, depthWrite: false })

  constructor(nucleos: Nucleo[]) {
    super()
    const bordes: number[] = []
    // Una zona sola es la barriada entera, que ya lleva su contorno.
    for (const anillo of nucleos.length > 1 ? nucleos.flatMap((n) => n.anillos) : []) {
      for (let i = 0; i < anillo.length; i += 3)
        for (const n of [i, (i + 3) % anillo.length]) bordes.push(anillo[n] / 100, aUnidades(anillo[n + 2]), anillo[n + 1] / 100)
    }
    if (!bordes.length) return
    const linde = new LineSegments2(new LineSegmentsGeometry().setPositions(bordes), this.trazo)
    linde.renderOrder = 2
    this.add(linde)
  }

  set opacidad(o: number) {
    this.trazo.opacity = o
  }

  tirar() {
    this.removeFromParent()
    for (const { geometry } of this.children as Mesh[]) geometry.dispose()
    this.trazo.dispose()
  }
}
