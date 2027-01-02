import { Group } from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { entreZonas } from '../nucleos/entreZonas.ts'
import type { Nucleo } from '../nucleos/nucleos.ts'
import { aUnidades } from './relieve.ts'

/** Las lindes entre las zonas de la barriada elegida: un hilo claro como los demás, con un halo oscuro para que se lea sobre los tejados. Se dibujan sin mirar la profundidad: apoyadas en el relieve, se morderían. */
export class Nucleos extends Group {
  private readonly fondo = new LineMaterial({ color: '#0f2e3a', linewidth: 4.6, transparent: true, depthTest: false, depthWrite: false })
  private readonly trazo = new LineMaterial({ color: '#fffaf0', linewidth: 2, transparent: true, depthTest: false, depthWrite: false })

  constructor(nucleos: Nucleo[]) {
    super()
    const lados = entreZonas(nucleos)
    if (!lados.length) return
    const linea = new LineSegmentsGeometry().setPositions(lados.flat().flatMap(([x, z, y]) => [x / 100, aUnidades(y), z / 100]))
    for (const [orden, trazo] of [this.fondo, this.trazo].entries()) {
      const linde = new LineSegments2(linea, trazo)
      linde.renderOrder = 2 + orden
      this.add(linde)
    }
  }

  set opacidad(o: number) {
    this.fondo.opacity = 0.42 * o
    this.trazo.opacity = o
  }

  tirar() {
    this.removeFromParent()
    for (const linde of this.children as LineSegments2[]) linde.geometry.dispose()
    this.fondo.dispose()
    this.trazo.dispose()
  }
}
