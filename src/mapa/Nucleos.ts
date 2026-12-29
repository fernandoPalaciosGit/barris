import { Group } from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import type { Nucleo } from '../nucleos/nucleos.ts'
import { aUnidades } from './relieve.ts'

type Lado = [x: number, z: number, y: number]

/** Lados que separan dos zonas. El borde de fuera no sale: la barriada ya lleva su contorno. */
export const entreZonas = (nucleos: Nucleo[]): [Lado, Lado][] => {
  /** De qué zona era cada lado la primera vez que salió. */
  const suyos = new Map<string, Nucleo>()
  const interiores: [Lado, Lado][] = []
  for (const [zona, a] of nucleos.flatMap((n) => n.anillos.map((anillo) => [n, anillo] as const))) {
    for (let i = 0; i < a.length; i += 3) {
      const [p, q] = [i, (i + 3) % a.length].map((n) => a.slice(n, n + 3) as Lado)
      const clave = [p.slice(0, 2).join(), q.slice(0, 2).join()].sort().join('|')
      const otra = suyos.get(clave)
      if (otra && otra !== zona) interiores.push([p, q])
      suyos.set(clave, zona)
    }
  }
  return interiores
}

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
