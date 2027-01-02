import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import type { ManejoAreas } from '../areas/Areas.tsx'
import type { Recuadro } from '../areas/vecinos.ts'
import { areaEn, fuerzaAreas, MIRADOR, nitidezPueblos } from '../areas/areas.ts'
import { Calles, type ManejoCalles } from '../calles/Calles.tsx'
import { calleEn, traerCalles } from '../calles/calles.ts'
import { DE_LEJOS, encuadrar, MAR_ADENTRO, proyectar, sinAlejarse, suelo, type Lienzo, type Punto, type Zona } from './camara.ts'
import { ErrorDeCarga, olvidarCarga } from './carga.ts'
import { Escena, type ManejoEscena, type Pulso } from './Escena.tsx'
import { NoLlega } from '../fallos/Avisos.tsx'
import { Cortafuegos } from '../fallos/Cortafuegos.tsx'
import { registrar } from '../fallos/registro.ts'
import type { ManejoMar } from '../leyendas/Mar.tsx'
import { Lienzo3D } from './Lienzo3D.tsx'
import { Mano } from './Mano.tsx'
import { Navegador } from './Navegador.ts'
import { ISLA, MAPA } from './marco.ts'
import { pueblo, PUEBLOS, type Caja } from '../pueblos/pueblos.ts'
import { useTextos } from '../idiomas/idioma.ts'
import { Ubicacion, type ManejoUbicacion } from '../ubicacion/Ubicacion.tsx'
import { useNucleos } from '../nucleos/useNucleos.ts'
import { centrada, enPlano, GRANDES, nombreEn, nucleosVisibles, ocupadas, pisados, rotularNucleos, situar, visibles, type Rotulo, type Vistos } from './rotulos.ts'

type Props = {
  lienzo: Lienzo
  /** Parte de la pantalla que no tapa el panel. */
  zona: Zona
  elegido: string | null
  /** El área que se está leyendo. */
  area: string | null
  /** Cada vez que cambia, una onda recorre el pueblo elegido. */
  latido: number
  onElegir: (id: string) => void
  onArea: (id: string | null) => void
}

const QUIETUD = matchMedia('(prefers-reduced-motion: reduce)')
const suscribirQuietud = (avisar: () => void) => {
  QUIETUD.addEventListener('change', avisar)
  return () => QUIETUD.removeEventListener('change', avisar)
}

/** Las figuras del mar llegan cuando el mapa ya se ve. */
const Mar = lazy(() => import('../leyendas/Mar.tsx'))

/** Los nombres de las áreas, también: no se ven hasta que alguien se aleja. */
const Areas = lazy(() => import('../areas/Areas.tsx'))

/** Píxeles entre el centro de un nombre y la punta del dedo que guía. */
const BAJO_NOMBRE = 14

/** Esquina de abajo que ocupan el botón de la ubicación y la pegatina. */
const BOTONES = { ancho: 84, alto: 140 }

/** Parte del ancho que la isla puede salirse por cada lado al abrir: en un móvil de pie es lo único que la frena. */
const ASOMA = 0.03

/** Un pueblo pequeño se enseña con algo de su comarca alrededor. */
const conAire = ([x0, z0, x1, z1]: Caja): Caja => {
  const lado = Math.max(48, (x1 - x0) * 1.25, (z1 - z0) * 1.25) / 2
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2]
  return [x - lado, z - lado, x + lado, z + lado]
}

export function Mapa({ lienzo, zona, elegido, area, latido, onElegir, onArea }: Props) {
  const t = useTextos()
  const quieto = useSyncExternalStore(suscribirQuietud, () => QUIETUD.matches)
  const escena = useRef<ManejoEscena>(null)
  const marco = useRef<HTMLDivElement>(null)
  /** Zona elegida con el dedo, y el punto del suelo que se tocó. */
  const tocado = useRef<{ id: string; x: number; z: number } | null>(null)
  const nombres = useRef(new Map<string, HTMLButtonElement>())
  const nombresCaja = useRef<HTMLElement>(null)
  const mano = useRef<HTMLDivElement>(null)
  const mar = useRef<ManejoMar>(null)
  const areas = useRef<ManejoAreas>(null)
  /** El área abierta ya se ha llegado a ver: al alejarse o acercarse de más, se cierra. */
  const areaVista = useRef(false)
  const ubicacion = useRef<ManejoUbicacion>(null)
  const calles = useRef<ManejoCalles>(null)
  const alListo = useCallback(() => escena.current?.repintar(), [])
  /** El dedo que está usando una figura del mar, y los que mueven el mapa. */
  const enFigura = useRef<number | null>(null)
  const enMapa = useRef(new Set<number>())
  const [conMar, setConMar] = useState(false)
  const nucleos = useNucleos(elegido)
  const rotulados = useMemo(() => (elegido && Array.isArray(nucleos) ? rotularNucleos(elegido, nucleos) : null), [elegido, nucleos])
  const listaNucleos = useRef<HTMLUListElement>(null)
  const [cerca, setCerca] = useState(false)
  /** Sin gráfica o sin relieve quedan los nombres, como lista. Lo segundo tiene arreglo. */
  const [sinMapa, setSinMapa] = useState<'sin-grafica' | 'sin-relieve' | null>(null)
  const [intento, setIntento] = useState(0)
  const alFallar = useCallback((causa: unknown) => {
    registrar('mapa', causa)
    setSinMapa(causa instanceof ErrorDeCarga ? 'sin-relieve' : 'sin-grafica')
  }, [])
  const recargar = useCallback(() => {
    olvidarCarga()
    setSinMapa(null)
    setIntento((n) => n + 1)
  }, [])
  useEffect(() => {
    if (sinMapa !== 'sin-relieve') return
    window.addEventListener('online', recargar)
    return () => window.removeEventListener('online', recargar)
  }, [sinMapa, recargar])

  /** Lo último que se pintó. `d` y `de` dicen con qué distancia y elegido se decidieron los `vistos`. */
  const memoria = useRef({ rotulos: [] as Rotulo[], vistos: new Set() as Vistos, t: 0, d: 0, de: '', aqui: '' })

  const isla = encuadrar(ISLA, lienzo, zona)
  const limites = { caja: MAPA, entera: isla.d * 1.05, lejos: isla.d * 1.05 * MAR_ADENTRO, lienzo, zona }
  const [nav] = useState(() => {
    const sale = lienzo.ancho * ASOMA
    return new Navegador(encuadrar(ISLA, lienzo, { ...zona, x0: zona.x0 - sale, x1: zona.x1 + sale }), limites)
  })
  const areaBajo = useCallback(
    (punto: Punto) => {
      const debajo = escena.current?.puebloEn(punto)
      const { x, z } = suelo(nav.camara, nav.limites.lienzo, punto)
      return debajo ? areaEn(debajo, x, z) : null
    },
    [nav],
  )
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __nav: nav, __pinta: () => escena.current?.repintar() })
    nav.conectar({
      limites,
      sinMovimiento: quieto,
      onCambio: () => escena.current?.repintar(),
      onToque: (punto) => {
        if (mar.current?.cerrar()) return
        if (!elegido && fuerzaAreas(nav.camara.d / nav.limites.entera) > 0.5) {
          const suya = areas.current?.en(punto) ?? areaBajo(punto)
          escena.current?.ondaEn(nav.dedo)
          if (suya) navigator.vibrate?.(12)
          return onArea(suya === area ? null : suya)
        }
        const vecino = elegido ? null : areas.current?.vecino(punto)
        if (vecino) {
          navigator.vibrate?.(12)
          return onArea(vecino)
        }
        const { rotulos, vistos } = memoria.current
        const id = nombreEn(rotulos, vistos, nav.camara.d, elegido, punto) ?? escena.current?.puebloEn(punto)
        escena.current?.ondaEn(nav.dedo)
        if (!id) return
        navigator.vibrate?.(12)
        tocado.current = { id, ...suelo(nav.camara, nav.limites.lienzo, punto) }
        onElegir(id)
      },
    })
  })

  // Se mueve solo cuando cambia la zona elegida o el hueco que deja el panel.
  // De lejos se acerca; de cerca nunca se aleja: la distancia la ha puesto quien mira.
  const { x0, y0, x1, y1 } = zona
  useEffect(() => {
    if (!elegido) return
    const { caja, centro: [x, z] } = pueblo(elegido)
    const libre = { x0: x0 + 24, y0: y0 + 24, x1: x1 - 24, y1: y1 - 24 }
    const encuadre = encuadrar(conAire(caja), lienzo, libre)
    const sitio = tocado.current?.id === elegido ? tocado.current : { x, z }
    const cerca = sinAlejarse(nav.camara, encuadre, caja, sitio, lienzo, libre)
    if (cerca) nav.pasearA(cerca)
    else nav.volarA(encuadre)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elegido, nav, lienzo.ancho, lienzo.alto, x0, y0, x1, y1])

  // Pedida desde el buscador o desde una lectura, hay que alejarse para verla.
  useEffect(() => {
    areaVista.current = false
    if (!area) return
    mar.current?.cerrar()
    const { lienzo, zona, entera } = nav.limites
    if (fuerzaAreas(nav.camara.d / entera) > 0.5) return
    const d = entera * MIRADOR
    // Con la pantalla de pie, sube un poco: debajo va lo que se cuenta.
    const y1 = lienzo.alto > lienzo.ancho ? Math.min(zona.y1, lienzo.alto - (lienzo.ancho < 360 ? 290 : 200)) : zona.y1
    const centro = suelo({ x: 0, z: 0, d }, lienzo, { x: lienzo.ancho / 2, y: (84 + y1) / 2 })
    nav.volarA({ x: (ISLA[0] + ISLA[2]) / 2 - centro.x, z: (ISLA[1] + ISLA[3]) / 2 - centro.z, d })
  }, [area, nav])

  useEffect(() => {
    if (!latido || !elegido) return
    const [x, z] = pueblo(elegido).centro
    escena.current?.ondaEn({ x, z })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latido])

  /** El dedo que guía toca justo debajo de los nombres que se leen, para no taparlos. */
  const dianas = useCallback(() => {
    const { lienzo, zona } = nav.limites
    return situar(nav.camara, lienzo, 1, () => 0)
      .filter(({ id }) => memoria.current.vistos.has(id))
      .map((r) => ({ ...r, y: r.y + BAJO_NOMBRE }))
      .filter(({ x, y }) => x > zona.x0 + 20 && x < zona.x1 - 20 && y > zona.y0 && y < zona.y1)
  }, [nav])
  const alPulso = useCallback(
    ({ camara, alza, levantado, volumen, quieto: parado, guia, fronteras }: Pulso) => {
      const rotulos = situar(camara, nav.limites.lienzo, alza, levantado)
      for (const { id, x, y } of rotulos) {
        const boton = nombres.current.get(id)
        if (boton) boton.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      }
      memoria.current.rotulos = rotulos
      areas.current?.mover(camara, nav.limites.lienzo, nav.limites.entera)
      mar.current?.mover(camara, nav.limites.lienzo, nav.limites.entera)
      ubicacion.current?.mover(levantado)
      // Mar adentro los nombres se apagan: no cabrían.
      const nitidez = nitidezPueblos(camara.d / nav.limites.entera)
      nombresCaja.current?.style.setProperty('opacity', nitidez.toFixed(2))
      const fuerza = fuerzaAreas(camara.d / nav.limites.entera)
      if (fuerza > 0.5) areaVista.current = true
      else if (fuerza === 0 && areaVista.current) {
        areaVista.current = false
        onArea(null)
      }
      if (alza === 1) setConMar(true)
      mano.current?.classList.toggle('visible', !!guia)
      if (guia) {
        // Sube con la pieza que toca.
        const p = proyectar(camara, nav.limites.lienzo, guia.x, levantado(guia.id), guia.z)
        mano.current?.style.setProperty('transform', `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`)
        mano.current?.style.setProperty('--alto', guia.alto.toFixed(3))
      }
      const actual = marco.current?.dataset.elegido || null
      const suyos = listaNucleos.current?.children as HTMLCollectionOf<HTMLElement> | undefined
      const alto = actual ? levantado(actual) : 0
      const sitios = rotulados?.map(({ x, y, z }) => proyectar(camara, nav.limites.lienzo, x, y + alto, z))
      sitios?.forEach((p, i) => {
        suyos?.[i]?.style.setProperty('transform', `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`)
      })
      // Las calles escriben al final, donde los demás nombres dejan sitio.
      const rotularCalles = () => calles.current?.mover(camara, nav.limites.lienzo, parado, levantado, () => [
        ...(areas.current?.ocupado() ?? []),
        ...[ubicacion.current?.tapa() ?? []].filter((r): r is Recuadro => r.length > 0),
        ...ocupadas(rotulos, memoria.current.vistos, camara.d, actual),
        ...(sitios ?? []).flatMap(({ x, y }, i): Recuadro[] => {
          if (!suyos?.[i]?.classList.contains('visible')) return []
          const { nombre, cabeza } = rotulados![i]
          const medio = (nombre.length * (cabeza ? 10.5 : 7.4)) / 2 + 4
          return [[x - medio, y - 11, x + medio, y + 11]]
        }),
      ])
      const ahora = performance.now()
      if (!parado && ahora - memoria.current.t < 110) return rotularCalles()
      const deCerca = camara.d < GRANDES
      // Los nombres que caben dependen del zoom y del elegido, no de por dónde se va: arrastrar no los cambia.
      const { d, de } = memoria.current
      const clave = `${nav.limites.lienzo.ancho} ${actual} ${rotulados?.length ?? ''} ${parado ? alto.toFixed(1) : ''}`
      memoria.current.t = ahora
      if (clave !== de || Math.abs(Math.log(camara.d / d)) > (parado ? 0.002 : 0.04)) {
        const caben = rotulados && nucleosVisibles(rotulados, camara.d, nav.limites.lienzo, alto)
        caben?.vistos.forEach((cabe, i) => suyos?.[i]?.classList.toggle('visible', cabe))
        const { lienzo, zona } = nav.limites
        const centro = { x: (zona.x0 + zona.x1) / 2, y: (zona.y0 + zona.y1) / 2 }
        const vistos = visibles(enPlano(camara.d, lienzo, levantado), {
          d: camara.d,
          elegido: actual,
          antes: memoria.current.vistos,
          nucleos: caben?.puestas,
          pisados: actual ? pisados(centrada(actual, camara, lienzo, centro), lienzo, actual, volumen(actual)) : undefined,
        })
        Object.assign(memoria.current, { vistos, d: camara.d, de: clave })
      }
      const { vistos } = memoria.current
      const { lienzo, entera } = nav.limites
      nombresCaja.current?.classList.toggle('de-cerca', deCerca)
      for (const [id, boton] of nombres.current) boton.classList.toggle('visible', vistos.has(id))
      setCerca(camara.d < nav.limites.entera * DE_LEJOS)
      // Basta con que nadie mueva el mapa: las calles y las casas pueden seguir llegando.
      const aqui = [camara.x, camara.z, camara.d, lienzo.ancho, lienzo.alto].join()
      const firme = aqui === memoria.current.aqui
      memoria.current.aqui = aqui
      if (actual || !(parado || firme)) return rotularCalles()
      const ocupado = (): Recuadro[] => [...ocupadas(rotulos, vistos, camara.d, null), [lienzo.ancho - BOTONES.ancho, lienzo.alto - BOTONES.alto, lienzo.ancho, lienzo.alto]]
      areas.current?.nombrar(`${aqui} ${[...vistos].join()}`, camara, lienzo, entera, fronteras, ocupado, areaBajo)
      rotularCalles()
    },
    [nav, rotulados, onArea, areaBajo],
  )

  const punto = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
  const alMapa = (id: number, donde: { x: number; y: number }, t: number) => {
    if (enFigura.current === id) enFigura.current = null
    enMapa.current.add(id)
    nav.baja(id, donde, t)
  }
  const levantar = (e: PointerEvent, cancelado: boolean) => {
    if (e.pointerId === enFigura.current) {
      enFigura.current = null
      if (cancelado) mar.current?.suelta()
      else mar.current?.sube()
      return
    }
    enMapa.current.delete(e.pointerId)
    nav.sube(e.pointerId, e.timeStamp, cancelado)
  }
  useEffect(() => {
    // React registra la rueda como pasiva, y aquí hay que impedir el zoom de la página.
    const caja = marco.current
    const rodar = (e: WheelEvent) => {
      e.preventDefault()
      nav.rueda({ x: e.clientX, y: e.clientY }, e.deltaY * (e.ctrlKey ? 0.012 : e.deltaMode ? 0.05 : 0.0016))
    }
    caja?.addEventListener('wheel', rodar, { passive: false })
    return () => caja?.removeEventListener('wheel', rodar)
  }, [nav])

  return (
    <div className={['mapa', cerca && 'cerca', sinMapa && 'sin-mapa', nucleos !== 'fallo' && 'con-nucleos'].filter(Boolean).join(' ')} ref={marco} data-elegido={elegido ?? ''}>
      <div
        className="tacto"
        onPointerDown={(e) => {
          if (e.button > 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          if (!enMapa.current.size && enFigura.current === null && mar.current?.baja(punto(e))) {
            enFigura.current = e.pointerId
            escena.current?.repintar()
            return
          }
          // Con un segundo dedo era un pellizco: el primero también es del mapa.
          if (enFigura.current !== null) alMapa(enFigura.current, mar.current?.suelta() ?? punto(e), e.timeStamp)
          alMapa(e.pointerId, punto(e), e.timeStamp)
        }}
        onPointerMove={(e) => {
          if (e.pointerId === enFigura.current) {
            const inicio = mar.current?.mueve(punto(e))
            if (!inicio) return
            alMapa(e.pointerId, inicio, e.timeStamp)
          }
          if (!enMapa.current.size) e.currentTarget.classList.toggle('en-figura', !!mar.current?.hay(punto(e)))
          nav.mueve(e.pointerId, punto(e), e.timeStamp)
        }}
        onPointerUp={(e) => levantar(e, false)}
        onPointerCancel={(e) => levantar(e, true)}
        onPointerLeave={() => nav.sale()}
      >
        {!sinMapa && (
          <Lienzo3D key={intento} onFallo={alFallar}>
            <Suspense fallback={null}>
              <Escena ref={escena} nav={nav} elegido={elegido} area={area} nucleos={nucleos} dianas={dianas} onPulso={alPulso} />
            </Suspense>
          </Lienzo3D>
        )}
      </div>
      {!sinMapa && (
        <Cortafuegos sitio="pantalla">
          <Calles ref={calles} sueloEn={(sitio) => escena.current?.sueloEn(sitio) ?? null} pintar={() => escena.current?.pintar()} />
        </Cortafuegos>
      )}
      <nav className="nombres" ref={nombresCaja} aria-label={t.mapa.pueblos}>
        {sinMapa === 'sin-relieve' && <NoLlega texto={t.mapa.sinRelieve} onReintentar={recargar} />}
        {sinMapa === 'sin-grafica' && <p className="aviso">{t.mapa.sinGrafica}</p>}
        {PUEBLOS.map(({ id, nombre }) => (
          <button
            key={id}
            type="button"
            className={id === elegido ? 'nombre elegido' : 'nombre'}
            aria-pressed={id === elegido}
            ref={(boton) => {
              if (boton) nombres.current.set(id, boton)
              return () => void nombres.current.delete(id)
            }}
            onClick={() => onElegir(id)}
          >
            <span>{nombre}</span>
          </button>
        ))}
      </nav>
      {elegido && rotulados && (
        <ul className="nucleos" key={elegido} ref={listaNucleos} aria-label={t.mapa.nucleos(pueblo(elegido).nombre)}>
          {rotulados.map(({ nombre, cabeza }) => (
            <li key={nombre} className={cabeza ? 'nucleo cabeza' : 'nucleo'}>
              <span>{nombre}</span>
            </li>
          ))}
        </ul>
      )}
      {conMar && !sinMapa && !elegido && (
        <Cortafuegos sitio="pantalla">
          <Suspense fallback={null}>
            <Areas ref={areas} abierta={area} onAbrir={onArea} onListo={alListo} />
          </Suspense>
        </Cortafuegos>
      )}
      {conMar && !sinMapa && (
        <Cortafuegos sitio="pantalla">
          <Suspense fallback={null}>
            <Mar ref={mar} oculto={elegido !== null} onListo={alListo} onAbrir={() => onArea(null)} />
          </Suspense>
        </Cortafuegos>
      )}
      {!sinMapa && (
        <Cortafuegos sitio="pantalla">
          <Ubicacion
            ref={ubicacion}
            nav={nav}
            oculto={elegido !== null}
            quieto={quieto}
            nombre={(id) => pueblo(id).nombre}
            sueloEn={(sitio) => escena.current?.sueloEn(sitio) ?? null}
            calleEn={async (sitio, antes) => calleEn(await traerCalles(), sitio, antes)}
            pintar={() => escena.current?.pintar()}
          />
        </Cortafuegos>
      )}
      <Mano ref={mano} />
    </div>
  )
}
