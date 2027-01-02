import { TEXTOS_AREAS } from '@pobles/textos/areas'
import { useIdioma, useTextos } from '../idiomas/idioma.ts'
import { MAPA } from '../mapa/marco.ts'
import { PUEBLOS } from '../pueblos/pueblos.ts'
import { areaDe, AREAS } from './areas.ts'
import './donde.css'

const [X, Z, ANCHO, ALTO] = MAPA
/** Cada silueta viene en un cuadro de 40×40: aquí vuelve a su sitio. */
const SILUETAS = PUEBLOS.map(({ id, silueta, caja: [x0, z0, x1, z1] }) => {
  const k = Math.max(x1 - x0, z1 - z0) / 40
  return { id, silueta, sitio: `translate(${(x0 + x1) / 2 - 20 * k} ${(z0 + z1) / 2 - 20 * k}) scale(${k})` }
})

/** En qué distrito está la barriada, al final de su lectura. Tocarlo lleva a verla en el mapa. */
export default function Donde({ id, onArea }: { id: string; onArea: (area: string) => void }) {
  const t = useTextos()
  const idioma = useIdioma()
  const suya = areaDe(id)
  const { nombre } = AREAS.find((a) => a.id === suya)!
  return (
    <section className="situa">
      <svg viewBox={`${X} ${Z} ${ANCHO} ${ALTO}`} aria-hidden="true">
        {SILUETAS.map((s) => (
          <path key={s.id} d={s.silueta} transform={s.sitio} className={s.id === id ? 'este' : areaDe(s.id) === suya ? 'suya' : ''} />
        ))}
      </svg>
      <h3 lang="ca">{nombre}</h3>
      <p>{TEXTOS_AREAS[idioma][suya]}</p>
      <button type="button" className="enlace" data-base-ui-swipe-ignore="" onClick={() => onArea(suya)}>
        {t.areas.enMapa}
      </button>
    </section>
  )
}
