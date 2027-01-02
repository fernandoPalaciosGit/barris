import type { ReactNode } from 'react'
import { lugarEn, trocear, type Fuente, type Propuesta as Datos } from '../consulta/respuesta.ts'
import { useIdioma, useTextos } from '../idiomas/idioma.ts'
import type { Textos } from '../idiomas/idiomas.ts'
import { puebloLlamado } from '../pueblos/pueblos.ts'
import { EnMapa } from './EnMapa.tsx'

type Props = {
  propuesta: Datos
  fuentes: Fuente[]
  /** En el que está escrita. */
  idioma: string
  pueblo: string
  /** Los datos se guardan detrás de «Su historia y cómo ir», como en las demás visitas. */
  plegada?: boolean
  onPueblo: (id: string) => void
  /** Va debajo del resumen: de qué trata y quién lo encontró. */
  children?: ReactNode
  /** Cierra la ficha. */
  pie?: ReactNode
}

/** El dato que resume la ficha: se lee bajo el título, sin etiqueta. */
const EN_BREVE = 'En breve'

/** Un hallazgo de Claude, recién llegado o guardado. */
export function Propuesta({ propuesta: { titulo, parrafos, datos: todos }, fuentes, idioma: suyo, pueblo, plegada = false, onPueblo, children, pie }: Props) {
  const idioma = useIdioma()
  const t = useTextos()
  const pintar = (linea: string) =>
    trocear(linea).map((trozo, i) => {
      if (trozo.tipo === 'texto') return trozo.texto
      if (trozo.tipo === 'cita') return <Cita key={i} fuente={fuentes[trozo.numero - 1]} />
      const otro = puebloLlamado(trozo.nombre)
      if (!otro || otro.nombre === pueblo) return trozo.nombre
      return (
        <button key={i} type="button" className="a-pueblo" onClick={() => onPueblo(otro.id)}>
          {otro.nombre}
        </button>
      )
    })
  const breve = todos.find(([etiqueta]) => etiqueta === EN_BREVE)?.[1]
  const datos = todos.filter(([etiqueta]) => etiqueta !== EN_BREVE)
  const ficha = datos.length > 0 && (
    <dl>
      {datos.map(([etiqueta, valor], i) => {
        const lugar = lugarEn(valor)
        return (
          <div key={i}>
            <dt lang={idioma}>{t.datos[etiqueta as keyof Textos['datos']] ?? etiqueta}</dt>
            <dd>
              {pintar(valor)}
              {lugar && <EnMapa lugar={lugar} />}
            </dd>
          </div>
        )
      })}
    </dl>
  )

  return (
    <article lang={suyo}>
      <h3>{titulo}</h3>
      {breve && <p className="breve">{pintar(breve)}</p>}
      {children}
      {parrafos.map((p, i) => (
        <p key={i}>{pintar(p)}</p>
      ))}
      {plegada && ficha ? (
        <details>
          <summary lang={idioma}>{t.visitas.masDetalle}</summary>
          {ficha}
          {pie}
        </details>
      ) : (
        <>
          {ficha}
          {pie}
        </>
      )}
    </article>
  )
}

/** Cada dato lleva a su página desde donde se cuenta: la API pide que la cita se vea y se pueda abrir. */
const Cita = ({ fuente }: { fuente?: Fuente }) => {
  const t = useTextos()
  if (!fuente) return null
  return (
    <a className="cita" href={fuente.url} title={fuente.titulo} aria-label={t.fuente(fuente.titulo)} target="_blank" rel="noreferrer">
      ↗
    </a>
  )
}
