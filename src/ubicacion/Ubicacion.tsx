import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useTextos } from '../idiomas/idioma.ts'
import { encuadrar, grano, inclinacion, proyectar, suelo as sueloBajo } from '../mapa/camara.ts'
import type { Recuadro } from '../areas/vecinos.ts'
import { SENAL_DE_CALLE } from '../calles/calles.ts'
import { MAPA } from '../mapa/marco.ts'
import type { Navegador } from '../mapa/Navegador.ts'
import { MEMORIA, Paso } from './Paso.ts'
import { aMapa, METROS, type Sitio } from './tierra.ts'
import './ubicacion.css'

type Estado = 'apagada' | 'buscando' | 'viva' | 'dormida' | 'denegada' | 'sin-senal' | 'fuera'
/** El suelo bajo un sitio: su altura con la pieza encajada, y de qué pieza es. */
export type Suelo = { id: string; y: number }
export type ManejoUbicacion = {
  /** Se llama en cada fotograma del mapa. */
  mover: (levantado: (id: string) => number) => void
  /** Lo que tapa el murciélago en la pantalla, para no escribir debajo. */
  tapa: () => Recuadro | null
}
type Props = {
  ref: Ref<ManejoUbicacion>
  nav: Navegador
  /** Hay un panel abierto: el punto sigue, el botón se aparta. */
  oculto: boolean
  quieto: boolean
  nombre: (id: string) => string
  sueloEn: (sitio: { x: number; z: number }) => Suelo | null
  /** La calle de un sitio, si está junto a alguna. `antes` es la que se decía. */
  calleEn: (sitio: Sitio, antes: string | null) => Promise<string | null>
  /** Pide un fotograma del mapa. */
  pintar: () => void
}

/** Metros que se ven a cada lado al llegar: unas manzanas. */
const ALREDEDOR = 150
/** Con un margen mayor, el punto puede estar en otra calle, y se dice. */
const MARGEN_CLARO = 60
/** Píxeles que tiene que moverse el punto para volver a pintar el mapa que lo sigue. */
const NOTABLE = 0.25
const TRAMOS = 3
/** El ala derecha de un murciélago; la izquierda es su reflejo. Es el que corona el escudo de Palma, y ve con ecos. */
const ALA = 'M1.200-2.500C5-9 12-11 20-7C17-5 16.500-2 17.500 2C14-.5 11.500.5 10.500 4C8 1.800 5 2.500 3.500 6L.5 4Z'
const CUERPO = 'M-3.200-9Q-2-8.200-1.500-6.900H1.500Q2-8.200 3.200-9Q4.200-6.500 3.900-4C4.400 1 2.600 6.500 0 9C-2.600 6.500-4.400 1-3.900-4Q-4.200-6.500-3.200-9Z'
/** Cada cuánto se envejecen las huellas, en milisegundos. */
const REPASO = 5000
/** Sin tocar la página ni andar en este tiempo, el GPS se apaga hasta que se toque el botón. */
const DESCANSO = 5 * 60_000
const TOQUES = ['pointerdown', 'wheel', 'keydown'] as const

const dentro = ({ x, z }: { x: number; z: number }) => x >= MAPA[0] && z >= MAPA[1] && x <= MAPA[2] && z <= MAPA[3]

/**
 * El punto que dice dónde se está. Solo pregunta al móvil cuando se toca su botón, y deja de hacerlo al apagarlo, al
 * salir de la página o tras un rato sin tocarla ni andar. La posición no sale de este componente: ni se guarda, ni se envía, ni se apunta en los fallos.
 */
export function Ubicacion({ ref, nav, oculto, quieto, nombre, sueloEn, calleEn, pintar }: Props) {
  const { ubicacion: t } = useTextos()
  const [estado, setEstado] = useState<Estado>('apagada')
  const [sigue, setSigue] = useState(false)
  /** Pieza que se pisa. */
  const [en, setEn] = useState<string | null>(null)
  const [calle, setCalle] = useState<string | null>(null)
  const [margen, setMargen] = useState(0)
  const paso = useRef(new Paso())
  const suelo = useRef<Suelo | null>(null)
  const levantado = useRef<(id: string) => number>(() => 0)
  const punto = useRef<HTMLDivElement>(null)
  const huellas = useRef<SVGSVGElement>(null)
  const dormida = estado === 'dormida'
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
      if (Math.hypot(q.x - p.x, q.y - p.y) < 18) continue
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
    tapa: () => {
      const { sitio } = paso.current
      if (!sitio || !punto.current) return null
      const alto = suelo.current ? suelo.current.y + levantado.current(suelo.current.id) : 0
      const { x, y } = proyectar(nav.camara, nav.limites.lienzo, sitio.x, alto, sitio.z)
      return [x - 32, y - 42, x + 32, y + 12]
    },
  }), [colocar, nav])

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

  const llamado = useRef({ centrar, sueloEn, calleEn, pintar, quieto })
  useEffect(() => {
    llamado.current = { centrar, sueloEn, calleEn, pintar, quieto }
  })

  useEffect(() => {
    if (!encendida) return
    const suPaso = paso.current
    let vigia: number | null = null
    let cuadro = 0
    let antes = 0
    let pintado = { x: 0, z: 0 }
    let toque = Date.now()
    let suCalle: string | null = null
    let aviso = 0
    const tocado = () => (toque = Date.now())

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
    /** Los nombres pueden tardar en bajar: solo vale la respuesta al último aviso. Sin ellos se dice la barriada. */
    const buscarCalle = async (precision: number) => {
      const este = ++aviso
      const ve = precision <= SENAL_DE_CALLE ? await llamado.current.calleEn(suPaso.sitio!, suCalle).catch(() => null) : null
      if (este !== aviso) return
      suCalle = ve
      setCalle(ve)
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
      void buscarCalle(coords.accuracy)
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
    /** Dice si toca descansar, y descansa. Andar deja huellas, y cuenta como usar la página. */
    const descansar = () => {
      const ahora = Date.now()
      if (ahora - Math.max(toque, suPaso.huellas.at(-1)?.t ?? 0) < DESCANSO) return false
      suPaso.reposar(ahora)
      nav.dejarDeSeguir()
      setSigue(false)
      setEstado(suPaso.sitio ? 'dormida' : 'apagada')
      return true
    }
    /** Con la pantalla apagada o en otra app no se gasta batería. Tras una ausencia larga tampoco se reconecta sin que lo pidan. */
    const mirar = () => {
      if (document.hidden) return parar()
      if (descansar()) return
      vigia ??= navigator.geolocation.watchPosition(alLlegar, alFallar, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 })
    }
    mirar()
    const reloj = setInterval(() => {
      if (descansar()) return
      suPaso.reposar(Date.now())
      colocar()
    }, REPASO)
    document.addEventListener('visibilitychange', mirar)
    for (const t of TOQUES) document.addEventListener(t, tocado, { capture: true, passive: true })
    return () => {
      aviso++
      for (const t of TOQUES) document.removeEventListener(t, tocado, { capture: true })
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
    setCalle(null)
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
    viva: sigue ? [en ? t.en([calle, nombre(en)].filter(Boolean).join(', ')) : t.aqui, margen > MARGEN_CLARO && t.margen(margen)].filter(Boolean).join(', ') : null,
    dormida: t.dormida,
    denegada: t.denegada,
    'sin-senal': t.sinSenal,
    fuera: t.fuera,
  }[estado]
  return (
    <>
      {(estado === 'viva' || dormida) && (
        <>
          <svg className={dormida ? 'huellas dormidas' : 'huellas'} ref={huellas} aria-hidden="true">
            {Array.from({ length: TRAMOS }, (_, i) => <path key={i} />)}
          </svg>
          <div className={dormida ? 'aqui duerme' : 'aqui'} ref={punto} aria-hidden="true">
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
            <svg className="murcielago" viewBox="-24 -16 48 32">
              {/* La misma silueta dos veces: debajo, el borde claro. */}
              {['borde', 'cuerpo'].map((capa) => (
                <g key={capa} className={capa}>
                  <path className="ala izquierda" d={ALA} />
                  <path className="ala" d={ALA} />
                  <path d={CUERPO} />
                </g>
              ))}
              <path className="ojos" d={dormida ? 'M-2.500-3.600q.9 .8 1.800 0M.7-3.600q.9 .8 1.800 0' : 'M-1.600-3.600h0M1.600-3.600h0'} />
            </svg>
          </div>
        </>
      )}
      <div className={oculto ? 'donde oculta' : 'donde'}>
        <p role="status">{dice}</p>
        <button
          type="button"
          className={`localizar ${estado}${sigue ? ' sigue' : ''}`}
          aria-label={dormida ? t.despertar : estado === 'viva' && !sigue ? t.centrar : encendida ? t.apagar : t.encender}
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
