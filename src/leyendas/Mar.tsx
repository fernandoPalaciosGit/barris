import { TEXTOS_LEYENDAS, type IdLeyenda } from '@pobles/textos/leyendas'
import '@fontsource-variable/literata/wght-italic.css'
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from 'react'
import { useIdioma, useTextos } from '../idiomas/idioma.ts'
import { grano, MAR_ADENTRO, proyectar, type Camara, type Lienzo, type Punto } from '../mapa/camara.ts'
import { ANCHO } from '../mapa/marco.ts'
import * as memoria from '../memoria.ts'
import { ESPERA, Gesto, pararRosa } from './gestos.ts'
import { aLaVista, escalaFigura, leerHalladas, type Leyenda } from './leyendas.ts'
import './mar.css'

const CLAVE = 'barris:leyendas'
const DIBUJOS = import.meta.glob<string>('./dibujos/*.svg', { query: '?raw', import: 'default', eager: true })
/** Alto de los dibujos por cada unidad de ancho. */
const PROPORCION = 200 / 240
/** Aire alrededor de una figura donde el dedo aún la toca. */
const HOLGURA = 8
/** Media zona de toque, como poco: de lejos las figuras son más pequeñas que un dedo. */
const DEDO = 26

const entre = (n: number) => Math.min(1, Math.max(0, n))

export type ManejoMar = {
  /** Coloca las figuras. `entera` es la distancia desde la que se ve toda la isla. */
  mover: (camara: Camara, lienzo: Lienzo, entera: number) => void
  hay: (punto: Punto) => boolean
  baja: (punto: Punto) => boolean
  /** Devuelve dónde empezó el gesto si no era para la figura. */
  mueve: (punto: Punto) => Punto | null
  sube: () => void
  /** Deja el gesto a medias y dice dónde empezó. */
  suelta: () => Punto | null
  /** Recoge la leyenda. Devuelve si había una abierta. */
  cerrar: () => boolean
}
type Props = {
  ref: Ref<ManejoMar>
  oculto: boolean
  /** Ya hay figuras que colocar. */
  onListo: () => void
}
type Sitio = Punto & { l: Leyenda; ancho: number; rumbo: Punto; visible: boolean }

/** Las figuras del mar y la leyenda que cuenta cada una. */
export default function Mar({ ref, oculto, onListo }: Props) {
  const t = useTextos()
  const textos = TEXTOS_LEYENDAS[useIdioma()]
  const [halladas, setHalladas] = useState(() => leerHalladas(memoria.leer(CLAVE)))
  /** Las que ya están en el mar. La siguiente asoma al cerrar la leyenda, para que se la vea llegar. */
  const [figuras, setFiguras] = useState(() => aLaVista(halladas))
  const [abierta, setAbierta] = useState<{ id: IdLeyenda; viento: number; arriba: boolean; derecha: boolean } | null>(null)
  const nodos = useRef(new Map<string, HTMLDivElement>())
  const roqueta = useRef<HTMLDivElement>(null)
  const sitios = useRef<Sitio[]>([])
  const curso = useRef<{ gesto: Gesto; sitio: Sitio; reloj?: ReturnType<typeof setTimeout> } | null>(null)
  const escala = useRef(1)

  if (oculto && abierta) setAbierta(null)
  if (!abierta && figuras.length < aLaVista(halladas).length) setFiguras(aLaVista(halladas))

  const poner = (id: string, valores: Record<string, string>) => {
    const { style } = nodos.current.get(id)!
    for (const [k, v] of Object.entries(valores)) style.setProperty(k, v)
  }
  const acabar = useCallback(() => {
    if (!curso.current) return
    clearTimeout(curso.current.reloj)
    nodos.current.get(curso.current.sitio.l.id)?.classList.remove('en-mano')
    curso.current = null
  }, [])
  const descubrir = useCallback(
    (id: IdLeyenda, giro = 0) => {
      acabar()
      const sitio = sitios.current.find(({ l }) => l.id === id)
      const { viento, grados } = pararRosa(giro)
      if (id === 'rosa') poner(id, { '--giro': `${grados}deg` })
      navigator.vibrate?.(12)
      setAbierta({ id, viento, arriba: !!sitio && sitio.y > window.innerHeight * 0.55, derecha: !!sitio && sitio.x < window.innerWidth / 2 })
      setHalladas((antes) => {
        const ahora = [...new Set([...antes, id])]
        memoria.guardar(CLAVE, JSON.stringify({ halladas: ahora }))
        return ahora
      })
    },
    [acabar],
  )
  const cerrar = useCallback(() => {
    for (const { id } of figuras) poner(id, { '--giro': '0deg', '--tx': '0px', '--ty': '0px' })
    setAbierta(null)
  }, [figuras])
  useEffect(() => acabar, [acabar])
  useEffect(() => {
    if (!abierta) return
    const conTecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    window.addEventListener('keydown', conTecla)
    return () => window.removeEventListener('keydown', conTecla)
  }, [abierta, cerrar])

  const en = (p: Punto) => {
    if (abierta) return undefined
    const lejos = (s: Sitio) => Math.hypot(p.x - s.x, p.y - s.y)
    return sitios.current
      .filter((s) => s.visible && Math.abs(p.x - s.x) < Math.max(DEDO, s.ancho / 2 + HOLGURA) && Math.abs(p.y - s.y) < Math.max(DEDO, (s.ancho * PROPORCION) / 2 + HOLGURA))
      .sort((a, b) => lejos(a) - lejos(b))[0]
  }
  /** El dibujo va escalado: lo que se mueve dentro se cuenta en su medida. */
  const llevada = ({ x, y }: Punto) => ({ '--tx': `${(x / escala.current).toFixed(0)}px`, '--ty': `${(y / escala.current).toFixed(0)}px` })

  // También al llegar una figura nueva, que aún no tiene sitio.
  useEffect(onListo, [onListo, figuras])
  useImperativeHandle(ref, () => ({
    mover: (camara, lienzo, entera) => {
      const k = camara.d / entera
      const fuerza = oculto ? 0 : entre((k - 0.5) / 0.15) * entre((MAR_ADENTRO - 0.24 - k) / 0.18)
      const talla = (escala.current = escalaFigura(ANCHO / grano(entera, lienzo), k))
      sitios.current = figuras.map((l) => {
        const [x, z] = lienzo.ancho > lienzo.alto ? l.tumbada : l.dePie
        const p = proyectar(camara, lienzo, x, 0, z)
        const [hx, hz] = l.hacia ?? [x, z - 1]
        const h = proyectar(camara, lienzo, hx, 0, hz)
        const largo = Math.hypot(h.x - p.x, h.y - p.y) || 1
        const nodo = nodos.current.get(l.id)
        // En el estilo y no en una clase: React reescribe las clases al abrir una leyenda.
        nodo?.style.setProperty('visibility', fuerza > 0 ? 'visible' : 'hidden')
        nodo?.style.setProperty('transform', `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${talla.toFixed(3)})`)
        nodo?.style.setProperty('opacity', fuerza.toFixed(2))
        nodo?.style.setProperty('--hx', `${((h.x - p.x) / talla).toFixed(0)}px`)
        nodo?.style.setProperty('--hy', `${((h.y - p.y) / talla).toFixed(0)}px`)
        return { ...p, l, ancho: l.ancho * talla, rumbo: { x: (h.x - p.x) / largo, y: (h.y - p.y) / largo }, visible: fuerza > 0.5 }
      })
      const piedra = oculto ? 0 : entre((k - MAR_ADENTRO + 0.2) / 0.14)
      // Debajo de la isla o, con la pantalla tumbada, a su derecha.
      const tumbada = lienzo.ancho > lienzo.alto
      const { x, y } = tumbada ? proyectar(camara, lienzo, 1000, 0, 480) : proyectar(camara, lienzo, 500, 0, 1020)
      roqueta.current?.style.setProperty('transform', `translate(${(tumbada ? x + 180 : x).toFixed(1)}px, ${(tumbada ? y - 75 : y).toFixed(1)}px)`)
      roqueta.current?.style.setProperty('opacity', piedra.toFixed(2))
      roqueta.current?.style.setProperty('visibility', piedra > 0 ? 'visible' : 'hidden')
    },
    hay: (p) => !!en(p),
    baja: (p) => {
      const sitio = en(p)
      if (!sitio) return false
      const { l } = sitio
      const reloj = l.gesto === 'esperar' ? setTimeout(() => descubrir(l.id), ESPERA) : undefined
      curso.current = { gesto: new Gesto(l.gesto, p, sitio, sitio.rumbo), sitio, reloj }
      nodos.current.get(l.id)?.classList.add('en-mano')
      return true
    },
    mueve: (p) => {
      if (!curso.current) return null
      const { gesto, sitio } = curso.current
      const { id } = sitio.l
      const como = gesto.mueve(p)
      if (como === 'suelta') {
        poner(id, { '--tx': '0px', '--ty': '0px' })
        acabar()
        return gesto.inicio
      }
      if (sitio.l.gesto === 'empujar' || sitio.l.gesto === 'tensar') poner(id, llevada(gesto.lleva))
      if (sitio.l.gesto === 'girar') poner(id, { '--giro': `${gesto.giro.toFixed(1)}deg` })
      if (como === 'hecho') descubrir(id)
      return null
    },
    sube: () => {
      if (!curso.current) return
      const { gesto, sitio } = curso.current
      const { id } = sitio.l
      const fin = gesto.sube()
      if (fin === 'hecho') return descubrir(id, gesto.giro)
      acabar()
      poner(id, { '--tx': '0px', '--ty': '0px', '--giro': '0deg' })
    },
    suelta: () => {
      const inicio = curso.current?.gesto.inicio ?? null
      acabar()
      return inicio
    },
    cerrar: () => {
      if (abierta) cerrar()
      return !!abierta
    },
  }))

  const cuenta = abierta && textos.leyendas[abierta.id]
  return (
    <>
      <div className="mar" role="group" aria-label={t.leyendas.figuras}>
        {figuras.map(({ id, ancho }) => (
          <div
            key={id}
            className={['figura', `f-${id}`, abierta?.id === id && 'hecha'].filter(Boolean).join(' ')}
            ref={(nodo) => {
              if (nodo) nodos.current.set(id, nodo)
              return () => void nodos.current.delete(id)
            }}
          >
            <button
              type="button"
              aria-label={textos.leyendas[id].titulo}
              style={{ '--ancho': `${ancho}px` } as CSSProperties}
              onClick={() => descubrir(id)}
              dangerouslySetInnerHTML={{ __html: DIBUJOS[`./dibujos/${id}.svg`] }}
            />
          </div>
        ))}
        <div className="roqueta" ref={roqueta}>
          <b lang="ca">sa Roqueta</b>
          <i lang="ca">«Com sa Roqueta no hi ha res»</i>
          <span>{textos.roqueta}</span>
        </div>
      </div>
      <div aria-live="polite">
        {abierta && cuenta && (
          <article className={['leyenda', `l-${abierta.id}`, abierta.arriba && 'arriba', abierta.derecha && 'derecha'].filter(Boolean).join(' ')}>
            <small>{t.leyendas.clases[figuras.find(({ id }) => id === abierta.id)!.clase]}</small>
            <h2>{cuenta.titulo}</h2>
            <p>{cuenta.texto.replace('{viento}', textos.vientos[abierta.viento])}</p>
            <button type="button" aria-label={t.cerrar} onClick={cerrar}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6.500 18 18M18 6 6 18" />
              </svg>
            </button>
          </article>
        )}
      </div>
    </>
  )
}
