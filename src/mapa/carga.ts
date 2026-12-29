import { TextureLoader } from 'three'
import { reintentar } from '../fallos/reintentar.ts'
import { cargarIsla } from './piezas.ts'

/** El relieve no ha llegado: a diferencia de un navegador sin gráfica, esto se puede volver a intentar. */
export class ErrorDeCarga extends Error {}

const PAUSAS = [800, 2500]
const cargar = () => {
  const textura = async (ruta: string) => {
    const t = await reintentar(() => new TextureLoader().loadAsync(ruta), PAUSAS)
    t.anisotropy = 8
    return t
  }
  return Promise.all([reintentar(cargarIsla, PAUSAS), textura('/mapa/relieve.webp'), textura('/mapa/costa.webp'), textura('/mapa/lindes.webp'), textura('/mapa/entorno.webp'), textura('/mapa/ladera.webp')]).catch((causa) => {
    // Una imagen que no llega lanza un evento, no un error.
    throw new ErrorDeCarga(`No llega el mapa: ${causa instanceof Error ? causa.message : 'una imagen'}`)
  })
}
let carga: ReturnType<typeof cargar> | undefined
/** Lo que hace falta para montar la maqueta. Se descarga una vez. */
export const isla = () => (carga ??= cargar())
/** La próxima vez que se monte la escena, se descarga otra vez. */
export const olvidarCarga = () => void (carga = undefined)
