import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import { useInsertionEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Group } from 'three'
import { Cortafuegos } from '../fallos/Cortafuegos.tsx'
import { CAMPO } from './camara.ts'

// El <Canvas> de React Three Fiber registra three entero y obliga a descargarlo. Aquí solo se usa <group>.
extend({ Group })

type Props = {
  children: ReactNode
  /** No hay gráfica o la escena ha fallado. */
  onFallo: (causa: unknown) => void
}

/** Lienzo donde se pinta la escena. Ocupa a su padre y solo pinta cuando se le pide. */
export function Lienzo3D({ children, onFallo }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const raiz = useRef<ReconcilerRoot<HTMLCanvasElement>>(null)
  const [caja, setCaja] = useState<{ width: number; height: number } | null>(null)

  useLayoutEffect(() => {
    const padre = lienzo.current!.parentElement!
    const medir = () => {
      const { width, height } = padre.getBoundingClientRect()
      setCaja((antes) => (antes?.width === width && antes.height === height ? antes : { width, height }))
    }
    medir()
    const vigia = new ResizeObserver(medir)
    vigia.observe(padre)
    return () => vigia.disconnect()
  }, [])

  // En un efecto de inserción, que StrictMode no repite: una raíz desmontada no se puede volver a usar.
  useInsertionEffect(
    () => () => {
      raiz.current?.unmount()
      raiz.current = null
    },
    [],
  )
  useLayoutEffect(() => {
    if (!caja?.width || !caja.height) return
    raiz.current ??= createRoot(lienzo.current!)
    raiz.current
      .configure({
        frameloop: 'demand',
        flat: true,
        linear: true,
        dpr: [1, 2],
        camera: { fov: CAMPO },
        gl: { antialias: true, powerPreference: 'high-performance' },
        size: { ...caja, top: 0, left: 0 },
      })
      .catch(onFallo)
    // Sin gráfica no hay dónde pintar, y ya se ha avisado.
    if (raiz.current.ready.status === 'rejected') return
    raiz.current.render(
      <Cortafuegos sitio="mapa" onFallo={onFallo}>
        {children}
      </Cortafuegos>,
    )
  })

  return <canvas ref={lienzo} />
}
