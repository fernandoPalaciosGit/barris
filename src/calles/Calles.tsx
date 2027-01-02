import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import type { Recuadro } from '../areas/vecinos.ts'
import { registrar } from '../fallos/registro.ts'
import { proyectar, type Camara, type Lienzo } from '../mapa/camara.ts'
import type { Suelo } from '../ubicacion/Ubicacion.tsx'
import type { Sitio } from '../ubicacion/tierra.ts'
import { ASOMAN, centroEscrito, colocar, traerCalles, type Calle, type Puesto } from './calles.ts'
import './calles.css'

export type ManejoCalles = {
  /** Se llama en cada fotograma del mapa. `ocupado` da lo que ya está escrito, y solo se pregunta al recolocar. */
  mover: (camara: Camara, lienzo: Lienzo, quieto: boolean, levantado: (id: string) => number, ocupado: () => Recuadro[]) => void
}
type Props = {
  ref: Ref<ManejoCalles>
  sueloEn: (sitio: Sitio) => Suelo | null
  /** Pide un fotograma del mapa. */
  pintar: () => void
}

/** Cada cuánto se buscan sitios mientras el mapa se mueve, en milisegundos. Entre medias, los nombres van pegados a su calle. */
const CADA = 110
/** Nombres a la vez: en un móvil caben menos. */
const caben = ({ ancho, alto }: Lienzo) => Math.min(70, Math.round((ancho * alto) / 12_000))
/** Las esquinas con botones: la lupa, el idioma y el de la ubicación. */
const botones = ({ ancho, alto }: Lienzo): Recuadro[] => [[0, 0, 60, 58], [ancho - 64, 0, ancho, 60], [ancho - 74, alto - 130, ancho, alto]]
/** Lo que tarda uno en apagarse, como en calles.css. */
const APAGADO = 220
const PAUSA = 5000

/** Los nombres de las calles sobre el mapa. Van fuera de React: cambian decenas de veces mientras se arrastra. */
export function Calles({ ref, sueloEn, pintar }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const llamado = useRef({ sueloEn, pintar })
  useEffect(() => {
    llamado.current = { sueloEn, pintar }
  })
  const memoria = useRef({ calles: null as Calle[] | null, pide: 0, t: 0, puestos: new Map<Calle, Puesto>(), rotulos: new Map<Calle, HTMLElement>(), suelos: new Map<string, Suelo | null>() })

  useImperativeHandle(ref, () => {
    const m = memoria.current
    /** El suelo no se mueve: cada sitio se pregunta una vez. */
    const sueloDe = ({ x, z }: Sitio) => {
      const clave = `${x.toFixed(1)} ${z.toFixed(1)}`
      if (!m.suelos.has(clave)) {
        if (m.suelos.size > 3000) m.suelos.clear()
        m.suelos.set(clave, llamado.current.sueloEn({ x, z }))
      }
      return m.suelos.get(clave) ?? null
    }
    const pedir = () => {
      const ahora = performance.now()
      if (ahora < m.pide) return
      m.pide = ahora + PAUSA
      traerCalles().then(
        (calles) => {
          m.calles = calles
          llamado.current.pintar()
        },
        // Sin nombres el mapa sirve igual: se apunta y se vuelve a probar más tarde.
        (causa) => registrar('detalle', causa),
      )
    }
    const quitar = (calle: Calle) => {
      const rotulo = m.rotulos.get(calle)
      m.rotulos.delete(calle)
      rotulo?.classList.remove('visible')
      setTimeout(() => rotulo?.remove(), APAGADO)
    }
    return {
      mover: (camara, lienzo, quieto, levantado, ocupado) => {
        if (!m.calles) {
          if (camara.d < ASOMAN[0] * 1.3) pedir()
          return
        }
        const alto = (sitio: Sitio) => {
          const suelo = sueloDe(sitio)
          return suelo ? suelo.y + levantado(suelo.id) : 0
        }
        const ahora = performance.now()
        if ((quieto || ahora - m.t > CADA) && (m.puestos.size || camara.d <= ASOMAN[0])) {
          m.t = ahora
          m.puestos = colocar(m.calles, { camara, lienzo, antes: m.puestos, ocupado: [...ocupado(), ...botones(lienzo)], alto, caben: caben(lienzo) })
          for (const calle of m.rotulos.keys()) if (!m.puestos.has(calle)) quitar(calle)
          for (const calle of m.puestos.keys()) {
            if (m.rotulos.has(calle)) continue
            const rotulo = document.createElement('span')
            rotulo.className = `calle r${calle.rango}`
            rotulo.textContent = calle.rotulo
            m.rotulos.set(calle, rotulo)
            caja.current?.append(rotulo)
            requestAnimationFrame(() => m.rotulos.get(calle) === rotulo && rotulo.classList.add('visible'))
          }
        }
        for (const [calle, { en, a, b }] of m.puestos) {
          const y = alto(en)
          const [p, pa, pb] = [en, a, b].map(({ x, z }) => proyectar(camara, lienzo, x, y, z))
          // Siempre se lee de izquierda a derecha.
          const giro = Math.atan((pb.y - pa.y) / (pb.x - pa.x || 1e-6))
          const centro = centroEscrito(p, pa, pb)
          m.rotulos.get(calle)?.style.setProperty('transform', `translate(${centro.x.toFixed(1)}px, ${centro.y.toFixed(1)}px) rotate(${giro.toFixed(3)}rad) translate(-50%, -50%)`)
        }
      },
    }
  }, [])

  return <div className="calles" ref={caja} aria-hidden="true" />
}
