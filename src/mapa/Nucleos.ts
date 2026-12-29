import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, ShapeUtils, Vector2 } from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import type { Nucleo } from '../nucleos/nucleos.ts'
import { aUnidades } from './relieve.ts'

const RELLENO = 0.32

/** Los sitios poblados del pueblo elegido, pintados sobre su pieza. Se dibujan sin mirar la profundidad: apoyados en el relieve, se morderían. */
export class Nucleos extends Group {
  private readonly relleno = new MeshBasicMaterial({ color: '#e2492f', transparent: true, depthTest: false, depthWrite: false })
  private readonly trazo = new LineMaterial({ color: '#b93420', linewidth: 1.25, transparent: true, depthTest: false, depthWrite: false })

  constructor(nucleos: Nucleo[]) {
    super()
    const [posiciones, caras, bordes]: number[][] = [[], [], []]
    for (const anillo of nucleos.flatMap((n) => n.anillos)) {
      const base = posiciones.length / 3
      const contorno: Vector2[] = []
      for (let i = 0; i < anillo.length; i += 3) {
        contorno.push(new Vector2(anillo[i] / 100, anillo[i + 1] / 100))
        posiciones.push(anillo[i] / 100, aUnidades(anillo[i + 2]), anillo[i + 1] / 100)
      }
      for (const [a, b, c] of ShapeUtils.triangulateShape(contorno, [])) caras.push(base + a, base + c, base + b)
      contorno.forEach((_, i) => {
        for (const n of [base + i, base + ((i + 1) % contorno.length)]) bordes.push(...posiciones.slice(n * 3, n * 3 + 3))
      })
    }
    const malla = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(posiciones, 3)).setIndex(caras)
    const suelo = new Mesh(malla, this.relleno)
    const linde = new LineSegments2(new LineSegmentsGeometry().setPositions(bordes), this.trazo)
    suelo.renderOrder = 1
    linde.renderOrder = 2
    this.add(suelo, linde)
  }

  set opacidad(o: number) {
    this.relleno.opacity = RELLENO * o
    this.trazo.opacity = o
  }

  tirar() {
    this.removeFromParent()
    for (const { geometry } of this.children as Mesh[]) geometry.dispose()
    this.relleno.dispose()
    this.trazo.dispose()
  }
}
