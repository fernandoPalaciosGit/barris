import { BufferAttribute, BufferGeometry } from 'three'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import type { Orla } from '../areas/orla.ts'
import { registrar } from '../fallos/registro.ts'
import { PUEBLOS } from '../pueblos/pueblos.ts'
import { leerRelieve, type Encargo, type Relieve, type Trazado } from './relieve.ts'

export type Forma = { id: string; malla: BufferGeometry; linde: LineSegmentsGeometry }
/** Las piezas y las líneas que las separan entre sí y del mar. Las `fronteras` separan además dos áreas. */
export type Isla = { formas: Forma[]; interiores: Float32Array; fronteras: Float32Array; orilla: Float32Array; orla: Orla }

const montar = ({ id, posiciones, pared, indices, linde }: Trazado): Forma => {
  const malla = new BufferGeometry()
  malla.setAttribute('position', new BufferAttribute(posiciones, 3))
  malla.setAttribute('pared', new BufferAttribute(pared, 1))
  malla.setIndex(new BufferAttribute(indices, 1))
  malla.computeBoundingSphere()
  return { id, malla, linde: new LineSegmentsGeometry().setPositions(linde) }
}

export const montarIsla = ({ piezas, ...lindes }: Relieve): Isla => ({ formas: piezas.map(montar), ...lindes })

/** Leer el relieve en la página la para a medio abrir, así que se hace aparte. */
const leerAparte = (encargo: Encargo) =>
  new Promise<Relieve>((listo, fallo) => {
    const lector = new Worker(new URL('./relieve.worker.ts', import.meta.url), { type: 'module' })
    lector.onmessage = ({ data }: MessageEvent<Relieve>) => {
      lector.terminate()
      listo(data)
    }
    lector.onerror = (e) => {
      lector.terminate()
      fallo(new Error(`No arranca el lector del relieve: ${e.message ?? 'no llega'}`))
    }
    lector.postMessage(encargo)
  })

export const cargarIsla = async (): Promise<Isla> => {
  const respuesta = await fetch('/mapa/piezas.bin')
  if (!respuesta.ok || !respuesta.body) throw new Error(`No llega el relieve: ${respuesta.status}`)
  const abierto = respuesta.body.pipeThrough(new DecompressionStream('gzip'))
  const encargo = { datos: await new Response(abierto).arrayBuffer(), ids: PUEBLOS.map(({ id }) => id) }
  const relieve = await leerAparte(encargo).catch((causa) => {
    registrar('relieve', causa)
    return leerRelieve(encargo)
  })
  return montarIsla(relieve)
}
