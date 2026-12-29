import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useTextos } from '../idiomas/idioma.ts'
import { encuadrar, grano, inclinacion, proyectar, suelo as sueloBajo } from '../mapa/camara.ts'
import { MAPA } from '../mapa/marco.ts'
import type { Navegador } from '../mapa/Navegador.ts'
import { MEMORIA, Paso } from './Paso.ts'
import { aMapa, METROS } from './tierra.ts'
import './ubicacion.css'

type Estado = 'apagada' | 'buscando' | 'viva' | 'denegada' | 'sin-senal' | 'fuera'
/** El suelo bajo un sitio: su altura con la pieza encajada, y de qué pieza es. */
export type Suelo = { id: string; y: number }
export type ManejoUbicacion = {
  /** Se llama en cada fotograma del mapa. */
  mover: (levantado: (id: string) => number) => void
}
type Props = {
  ref: Ref<ManejoUbicacion>
  nav: Navegador
  /** Hay un panel abierto: el punto sigue, el botón se aparta. */
  oculto: boolean
  quieto: boolean
  nombre: (id: string) => string
  sueloEn: (sitio: { x: number; z: number }) => Suelo | null
  /** Pide un fotograma del mapa. */
  pintar: () => void
}

/** Metros que se ven a cada lado al llegar: unas manzanas. */
const ALREDEDOR = 220
/** Con un margen mayor, el punto puede estar en otra calle, y se dice. */
const MARGEN_CLARO = 60
/** Píxeles que tiene que moverse el punto para volver a pintar el mapa que lo sigue. */
const NOTABLE = 0.25
const TRAMOS = 3
/** Cada cuánto se envejecen las huellas, en milisegundos. */
const REPASO = 5000

const dentro = ({ x, z }: { x: number; z: number }) => x >= MAPA[0] && z >= MAPA[1] && x <= MAPA[2] && z <= MAPA[3]

/**
 * El punto que dice dónde se está. Solo pregunta al móvil cuando se toca su botón, y deja de hacerlo al apagarlo o al
 * salir de la página. La posición no sale de este componente: ni se guarda, ni se envía, ni se apunta en los fallos.
 */
export function Ubicacion({ ref, nav, oculto, quieto, nombre, sueloEn, pintar }: Props) {
  const { ubicacion: t } = useTextos()
  const [estado, setEstado] = useState<Estado>('apagada')
  const [sigue, setSigue] = useState(false)
  /** Pieza que se pisa. */
  const [en, setEn] = useState<string | null>(null)
  const [margen, setMargen] = useState(0)
  const paso = useRef(new Paso())
  const suelo = useRef<Suelo | null>(null)
  const levantado = useRef<(id: string) => number>(() => 0)
  const punto = useRef<HTMLDivElement>(null)
  const huellas = useRef<SVGSVGElement>(null)
  const encendida = estado === 'buscando' || estado === 'viva'

  const colocar = useCallback(() => {
    const { sitio, precision, rumbo, huellas: pisadas } = paso.current
    const caja = punto.current
    if (!sitio || !caja) return
    const { camara, limites: { lienzo } } = nav
    const alto = suelo.current ? suelo.current.y + levantado.current(suelo.current.id) : 0
    const p = proyectar(camara, lienzo, sitio.x, alto, sitio.z)
    caja.style.setProperty('transform', `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`)
    // Los ecos van tumbados en el suelo, con la misma inclinación que el mapa.
    caja.style.setProperty('--tumba', Math.cos(inclinacion(camara.d)).toFixed(3))
    const radio = precision / METROS / grano(camara.d, lienzo)
    caja.style.setProperty('--halo', `${Math.min(2000, radio).toFixed(0)}px`)
    caja.classList.toggle('anda', rumbo !== null)
    if (rumbo !== null) caja.style.setProperty('--rumbo', `${rumbo.toFixed(0)}deg`)
    // Cada huella es un trazo sin largo con la punta redonda; las más viejas van en un trazo más tenue.
    const ahora = Date.now()
    const tramos = Array.from({ length: TRAMOS }, () => '')
    for (const h of pisadas) {
      const q = proyectar(camara, lienzo, h.x, alto, h.z)
      if (Math.hypot(q.x - p.x, q.y - p.y) < 15) continue
      tramos[Math.min(TRAMOS - 1, Math.floor(((ahora - h.t) / MEMORIA) * TRAMOS))] += `M${q.x.toFixed(1)} ${q.y.toFixed(1)}h0`
    }
    tramos.forEach((d, i) => huellas.current?.children[i].setAttribute('d', d))
    if (nav.siguiendo) nav.seguirA({ ...sitio, y: alto })
  }, [nav])

  useImperativeHandle(ref, () => ({
    mover: (alto) => {
      levantado.current = alto
      colocar()
    },
  }), [colocar])

  // La persona ha arrastrado el mapa o ha abierto una pieza: el mapa deja de ir detrás.
  useEffect(() => nav.vigilarSeguimiento(() => setSigue(false)), [nav])

  const centrar = useCallback(() => {
    const { sitio } = paso.current
    if (!sitio) return
    const { lienzo, zona } = nav.limites
    const lado = ALREDEDOR / METROS
    const cerca = encuadrar([sitio.x - lado, sitio.z - lado, sitio.x + lado, sitio.z + lado], lienzo, zona)
    // Quien ya estaba más cerca se queda a su altura.
    const vista = nav.camara.d < cerca.d ? encuadrarA(nav, sitio) : cerca
    nav.volarA(vista)
    nav.seguirA({ ...sitio, y: suelo.current?.y ?? 0 })
    setSigue(true)
  }, [nav])

  const llamado = useRef({ centrar, sueloEn, pintar, quieto })
  useEffect(() => {
    llamado.current = { centrar, sueloEn, pintar, quieto }
  })

  useEffect(() => {
    if (!encendida) return
    const suPaso = paso.current
    let vigia: number | null = null
    let cuadro = 0
    let antes = 0
    let pintado = { x: 0, z: 0 }

    const andar = (ms: number) => {
      const falta = suPaso.avanzar(Math.min(0.1, antes ? (ms - antes) / 1000 : 0), llamado.current.quieto)
      antes = ms
      colocar()
      const { sitio } = suPaso
      if (nav.siguiendo && sitio && Math.hypot(sitio.x - pintado.x, sitio.z - pintado.z) > NOTABLE * grano(nav.camara.d, nav.limites.lienzo)) {
        pintado = sitio
        llamado.current.pintar()
      }
      cuadro = falta ? requestAnimationFrame(andar) : 0
      if (!falta) antes = 0
    }
    const alLlegar = ({ coords }: GeolocationPosition) => {
      const sitio = aMapa(coords.longitude, coords.latitude)
      if (!dentro(sitio)) return setEstado('fuera')
      const primera = !suPaso.sitio
      suPaso.llega(sitio, coords.accuracy, Date.now())
      suelo.current = llamado.current.sueloEn(suPaso.sitio!)
      setEn(suelo.current?.id ?? null)
      setMargen(Math.round(coords.accuracy / 10) * 10)
      setEstado('viva')
      if (primera) llamado.current.centrar()
      cuadro ||= requestAnimationFrame(andar)
    }
    const alFallar = ({ code }: GeolocationPositionError) => {
      if (code === 1) return setEstado('denegada')
      // Con el punto ya puesto, un túnel o un patio no lo borran.
      if (!suPaso.sitio) setEstado('sin-senal')
    }
    const parar = () => {
      if (vigia !== null) navigator.geolocation.clearWatch(vigia)
      vigia = null
    }
    /** Con la pantalla apagada o en otra app no se gasta batería. */
    const mirar = () => {
      if (document.hidden) return parar()
      vigia ??= navigator.geolocation.watchPosition(alLlegar, alFallar, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 })
    }
    mirar()
    const reloj = setInterval(() => {
      suPaso.reposar(Date.now())
      colocar()
    }, REPASO)
    document.addEventListener('visibilitychange', mirar)
    return () => {
      document.removeEventListener('visibilitychange', mirar)
      parar()
      clearInterval(reloj)
      cancelAnimationFrame(cuadro)
    }
  }, [encendida, nav, colocar])

  const olvidar = () => {
    nav.dejarDeSeguir()
    paso.current = new Paso()
    suelo.current = null
    setSigue(false)
    setEn(null)
  }
  const tocar = () => {
    if (estado === 'viva' && !sigue) return centrar()
    olvidar()
    if (encendida) return setEstado('apagada')
    setEstado('geolocation' in navigator ? 'buscando' : 'sin-senal')
  }

  const dice = {
    apagada: null,
    buscando: t.buscando,
    viva: sigue ? [en ? t.en(nombre(en)) : t.aqui, margen > MARGEN_CLARO && t.margen(margen)].filter(Boolean).join(', ') : null,
    denegada: t.denegada,
    'sin-senal': t.sinSenal,
    fuera: t.fuera,
  }[estado]
  return (
    <>
      {estado === 'viva' && (
        <>
          <svg className="huellas" ref={huellas} aria-hidden="true">
            {Array.from({ length: TRAMOS }, (_, i) => <path key={i} />)}
          </svg>
          <div className="aqui" ref={punto} aria-hidden="true">
            <div className="aqui-suelo">
              <i className="halo" />
              <svg className="rumbo" viewBox="-40 -40 80 80">
                <path d="M0 0L-15 -31Q0 -41 15 -31Z" />
              </svg>
              <i className="eco" />
              <i className="eco" />
              <i className="eco" />
              <i className="eco vuelta" />
              <i className="sombra" />
            </div>
            <svg className="madrono" viewBox="-14 -14 28 28">
              <circle className="borde" r="12.500" />
              <circle className="fruto" r="10" />
              <path className="granos" d="M-5-5h0M0-7h0M5-5h0M-7 0h0M-2.500-2h0M2.500-2h0M7 0h0M-5 4h0M0 3h0M5 4h0M0 7.500h0" />
              <path className="brillo" d="M-6.500-3.500A7.500 7.500 0 0 1-2-7.200" />
            </svg>
          </div>
        </>
      )}
      <div className={oculto ? 'donde oculta' : 'donde'}>
        <p role="status">{dice}</p>
        <button
          type="button"
          className={`localizar ${estado}${sigue ? ' sigue' : ''}`}
          aria-label={estado === 'viva' && !sigue ? t.centrar : encendida ? t.apagar : t.encender}
          onClick={tocar}
        >
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle className="nucleo-eco" cx="22" cy="22" r="4.500" />
            <path className="onda uno" d="M15.300 28.700a9.500 9.500 0 0 1 0-13.400M28.700 15.300a9.500 9.500 0 0 1 0 13.400" />
            <path className="onda dos" d="M11 33a15.500 15.500 0 0 1 0-22M33 11a15.500 15.500 0 0 1 0 22" />
          </svg>
        </button>
      </div>
    </>
  )
}

/** La misma altura de vuelo, con el sitio en el centro de lo que se ve. */
const encuadrarA = ({ camara: { d }, limites: { lienzo, zona } }: Navegador, { x, z }: { x: number; z: number }) => {
  const medio = sueloBajo({ x: 0, z: 0, d }, lienzo, { x: (zona.x0 + zona.x1) / 2, y: (zona.y0 + zona.y1) / 2 })
  return { x: x - medio.x, z: z - medio.z, d }
}
