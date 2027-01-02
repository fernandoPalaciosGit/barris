import { useFrame, useThree } from '@react-three/fiber'
import { use, useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import type { PerspectiveCamera } from 'three'
import { inclinacion, ojo, suelo, type Camara, type Punto } from './camara.ts'
import type { Dedo } from './Guia.ts'
import { Maqueta, ORILLA } from './Maqueta.ts'
import type { Navegador } from './Navegador.ts'
import type { Carga } from '../nucleos/useNucleos.ts'
import { isla } from './carga.ts'
import type { Volumen } from './relieve.ts'

export type Pulso = { camara: Camara; alza: number; levantado: (id: string) => number; volumen: (id: string) => Volumen; quieto: boolean; guia: Dedo | null; fronteras: Float32Array }
export type ManejoEscena = {
  puebloEn: (punto: Punto) => string | null
  ondaEn: (sitio: { x: number; z: number }) => void
  sueloEn: (sitio: { x: number; z: number }) => { id: string; y: number } | null
  repintar: () => void
  /** Un fotograma más, sin despertar nada: no lo ha pedido una persona. */
  pintar: () => void
}
type Props = {
  ref: Ref<ManejoEscena>
  nav: Navegador
  elegido: string | null
  /** El área que se está leyendo. */
  area: string | null
  /** Los del elegido. */
  nucleos: Carga
  /** Dónde podría tocar el dedo que guía, en píxeles. */
  dianas: () => ({ id: string } & Punto)[]
  /** Se llama en cada fotograma, para mover los rótulos con el mapa. */
  onPulso: (pulso: Pulso) => void
}

export function Escena({ ref, nav, elegido, area, nucleos, dianas, onPulso }: Props) {
  const datos = use(isla())
  const { invalidate, get } = useThree()
  const maqueta = useMemo(() => new Maqueta(...datos, invalidate), [datos, invalidate])
  if (import.meta.env.DEV) Object.assign(window, { __maqueta: maqueta, __gl: get().gl })
  useEffect(() => invalidate(), [elegido, area, invalidate])
  useEffect(() => {
    if (!elegido || !Array.isArray(nucleos)) return
    maqueta.ponerNucleos(elegido, nucleos)
    invalidate()
  }, [maqueta, elegido, nucleos, invalidate])
  const despertador = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(despertador.current), [])

  // El sistema puede quitarle la gráfica a una página que estaba detrás.
  useEffect(() => {
    const lienzo = get().gl.domElement
    const volver = () => {
      maqueta.detalle.vaciar()
      invalidate()
    }
    lienzo.addEventListener('webglcontextrestored', volver)
    return () => lienzo.removeEventListener('webglcontextrestored', volver)
  }, [maqueta, get, invalidate])

  useImperativeHandle(
    ref,
    () => ({
      puebloEn: (punto) => maqueta.puebloEn(punto, nav.limites.lienzo, get().camera),
      ondaEn: (sitio) => {
        maqueta.ondaEn(sitio)
        invalidate()
      },
      sueloEn: (sitio) => maqueta.sueloEn(sitio),
      pintar: () => invalidate(),
      repintar: () => {
        maqueta.guia.interrumpir(performance.now())
        maqueta.oleaje.despertar(performance.now())
        invalidate()
      },
    }),
    [maqueta, nav, get, invalidate],
  )

  useFrame(({ camera, gl }, delta) => {
    // Tras un rato parado, el primer fotograma llega con un salto de tiempo enorme.
    const segundos = Math.min(delta, 1 / 20)
    const navega = nav.avanzar(segundos)
    const ahora = performance.now()
    // Solo los sitios donde un dedo de verdad daría con ese pueblo.
    const paradas = () =>
      dianas().map(({ id, ...punto }) => ({
        id,
        ...suelo(nav.camara, nav.limites.lienzo, punto),
        vale: () => maqueta.puebloEn(punto, nav.limites.lienzo, camera) === id,
      }))
    const anima = maqueta.avanzar(gl, ahora, segundos, elegido, nav, paradas, area)

    const { d } = nav.camara
    const { x, y, z } = ojo(nav.camara)
    const lente = camera as PerspectiveCamera
    lente.position.set(x, y, z)
    lente.rotation.set(inclinacion(d) - Math.PI / 2, 0, 0)
    lente.near = d * 0.1
    lente.far = d * 5
    lente.updateProjectionMatrix()
    lente.updateMatrixWorld()

    const quieto = !navega && !anima
    onPulso({ camara: nav.camara, alza: maqueta.alza, levantado: (id) => maqueta.altura(id), volumen: (id) => maqueta.volumen(id), quieto, guia: maqueta.guia.dedo, fronteras: datos[0].fronteras })
    clearTimeout(despertador.current)
    if (!quieto) return invalidate()
    const esperas = [maqueta.guia.espera(ahora), maqueta.oleaje.espera()].filter((ms) => ms !== null)
    if (esperas.length) despertador.current = setTimeout(invalidate, Math.min(...esperas))
  })

  return (
    <>
      <primitive object={maqueta.mar} />
      <group position-y={ORILLA}>
        <primitive object={maqueta.lindes} />
        {maqueta.piezas.map(({ id, pieza, hueco }) => (
          <group key={id}>
            <primitive object={hueco} />
            <primitive object={pieza} />
          </group>
        ))}
      </group>
    </>
  )
}
