import { TEXTOS_AREAS, type IdArea } from '@pobles/textos/areas'
import '@fontsource-variable/literata/wght-italic.css'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { useIdioma, useTextos } from '../idiomas/idioma.ts'
import '../leyendas/mar.css'
import { grano, proyectar, type Camara, type Lienzo, type Punto } from '../mapa/camara.ts'
import { ANCHO, ISLA } from '../mapa/marco.ts'
import { AREAS, fuerzaAreas } from './areas.ts'
import { AGUANTA, colocar, emparejar, HASTA, ocupan, vecinoEn, type Pareja, type Recuadro } from './vecinos.ts'
import './areas.css'

export type ManejoAreas = {
  /** Coloca los nombres. `entera` es la distancia desde la que se ve todo el mapa. */
  mover: (camara: Camara, lienzo: Lienzo, entera: number) => void
  /** El área cuyo nombre está bajo el dedo: alguno se escribe sobre el mar. */
  en: (punto: Punto) => string | null
  /** Con el mapa parado, busca sitio para los nombres que van junto a los límites. Si la clave no cambia, no hace nada. */
  nombrar: (clave: string, camara: Camara, lienzo: Lienzo, entera: number, fronteras: ArrayLike<number>, ocupado: () => Recuadro[], areaBajo: (punto: Punto) => IdArea | null) => void
  /** El área cuyo nombre, junto a un límite, está bajo el dedo. */
  vecino: (punto: Punto) => IdArea | null
  /** Lo que ocupan ahora los nombres que van junto a los límites. */
  ocupado: () => Recuadro[]
}
type Props = {
  ref: Ref<ManejoAreas>
  abierta: string | null
  onAbrir: (id: string | null) => void
  /** Ya hay nombres que colocar. */
  onListo: () => void
}

/** Letra de los nombres en areas.css, y lo que miden en pantalla como poco y como mucho. */
const LETRA = 24
const [MENOR, MAYOR] = [11.5, 24]
/** Tamaño de la letra por cada píxel de ancho del mapa. */
const PARTE = 0.05
/** Aire alrededor de un nombre donde el dedo aún lo toca. */
const HOLGURA = 8

/** Los nombres de las áreas, que salen al alejarse, y lo que se cuenta de cada una. */
export default function Areas({ ref, abierta, onAbrir, onListo }: Props) {
  const t = useTextos()
  const textos = TEXTOS_AREAS[useIdioma()]
  const caja = useRef<HTMLUListElement>(null)
  const nodos = useRef(new Map<string, HTMLButtonElement>())
  const sitios = useRef<(Punto & { id: string; giro: number; ancho: number; alto: number })[]>([])

  const cajaVecinos = useRef<HTMLDivElement>(null)
  /** Los nombres puestos junto a los límites, y desde dónde se eligió su sitio. */
  const vecinos = useRef({ parejas: [] as Pareja[], clave: '', d: 0 })
  const vista = useRef<[Camara, Lienzo] | null>(null)
  const ponerVecinos = (camara: Camara, lienzo: Lienzo) => {
    const { parejas, d } = vecinos.current
    vista.current = [camara, lienzo]
    const vale = Math.abs(Math.log(camara.d / (d || 1))) < AGUANTA
    const puestos = vale ? parejas.flatMap((p) => colocar(p, camara, lienzo)) : []
    ;[...cajaVecinos.current!.children].forEach((nodo, i) => {
      const puesto = puestos[i]
      nodo.classList.toggle('visible', !!puesto)
      if (puesto) (nodo as HTMLElement).style.transform = `translate(${puesto.x.toFixed(1)}px, ${puesto.y.toFixed(1)}px) rotate(${puesto.giro.toFixed(3)}rad) translate(-50%, -50%)`
    })
  }

  useEffect(onListo, [onListo])
  useImperativeHandle(ref, () => ({
    mover: (camara, lienzo, entera) => {
      const fuerza = fuerzaAreas(camara.d / entera)
      const letra = Math.min(MAYOR, Math.max(MENOR, (ANCHO / grano(camara.d, lienzo)) * PARTE))
      caja.current?.style.setProperty('--fuerza', fuerza.toFixed(2))
      const nuevos = AREAS.map(({ id, de, a }) => {
        const [p, q] = [proyectar(camara, lienzo, de[0], 0, de[1]), proyectar(camara, lienzo, a[0], 0, a[1])]
        const [x, y, giro] = [(p.x + q.x) / 2, (p.y + q.y) / 2, Math.atan2(q.y - p.y, q.x - p.x)]
        const nodo = nodos.current.get(id)
        nodo?.style.setProperty('transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${giro.toFixed(3)}rad) scale(${(letra / LETRA).toFixed(3)})`)
        return { id, x, y, giro, ancho: ((nodo?.textContent?.length ?? 0) * letra) / 2, alto: letra }
      })
      sitios.current = fuerza > 0.5 ? nuevos : []
      ponerVecinos(camara, lienzo)
    },
    nombrar: (clave, camara, lienzo, entera, fronteras, ocupado, areaBajo) => {
      if (clave === vecinos.current.clave) return
      const antes = Math.abs(Math.log(camara.d / (vecinos.current.d || 1))) < AGUANTA ? vecinos.current.parejas : []
      const parejas = camara.d < entera * HASTA ? emparejar(fronteras, { camara, lienzo, ocupado: ocupado(), areaBajo, antes }) : []
      vecinos.current = { parejas, clave, d: camara.d }
      const rotulos = parejas.flatMap(({ lados }) => lados.map((id) => AREAS.find((a) => a.id === id)!.rotulo))
      ;[...cajaVecinos.current!.children].forEach((nodo, i) => rotulos[i] && nodo.textContent !== rotulos[i] && (nodo.textContent = rotulos[i]))
      ponerVecinos(camara, lienzo)
    },
    vecino: (punto) => {
      const { parejas, d } = vecinos.current
      if (!vista.current || Math.abs(Math.log(vista.current[0].d / (d || 1))) >= AGUANTA) return null
      return vecinoEn(parejas, ...vista.current, punto)
    },
    ocupado: () => {
      const { parejas, d } = vecinos.current
      if (!vista.current || Math.abs(Math.log(vista.current[0].d / (d || 1))) >= AGUANTA) return []
      return ocupan(parejas, ...vista.current)
    },
    en: ({ x, y }) =>
      sitios.current.find((s) => {
        const [dx, dy, c, n] = [x - s.x, y - s.y, Math.cos(s.giro), Math.sin(s.giro)]
        return Math.abs(dx * c + dy * n) < s.ancho / 2 + HOLGURA && Math.abs(dy * c - dx * n) < s.alto / 2 + HOLGURA
      })?.id ?? null,
  }))
  useEffect(() => {
    if (!abierta) return
    const conTecla = (e: KeyboardEvent) => e.key === 'Escape' && onAbrir(null)
    window.addEventListener('keydown', conTecla)
    return () => window.removeEventListener('keydown', conTecla)
  }, [abierta, onAbrir])

  const area = AREAS.find(({ id }) => id === abierta)
  return (
    <>
      <ul className="areas" ref={caja} aria-label={t.areas.lista}>
        {AREAS.map(({ id, nombre, rotulo }) => (
          <li key={id}>
            <button
              type="button"
              lang="ca"
              className={abierta && abierta !== id ? 'callada' : ''}
              aria-label={nombre}
              aria-pressed={abierta === id}
              ref={(nodo) => {
                if (nodo) nodos.current.set(id, nodo)
                return () => void nodos.current.delete(id)
              }}
              onClick={() => onAbrir(abierta === id ? null : id)}
            >
              <span>{rotulo}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* Repiten los de la lista, que son los que se oyen. Los toques los recoge .tacto. */}
      <div className="vecinos" ref={cajaVecinos} lang="ca" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div aria-live="polite">
        {area && (
          // Con la pantalla tumbada, lo que se cuenta va al lado contrario.
          <article key={area.id} className={(area.de[0] + area.a[0]) / 2 < (ISLA[0] + ISLA[2]) / 2 ? 'leyenda de-area derecha' : 'leyenda de-area'}>
            <small>{t.areas.clase}</small>
            <h2 lang="ca">{area.nombre}</h2>
            <p>{textos[area.id]}</p>
            <button type="button" aria-label={t.cerrar} onClick={() => onAbrir(null)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6 18 18M18 6 6 18" />
              </svg>
            </button>
          </article>
        )}
      </div>
    </>
  )
}
