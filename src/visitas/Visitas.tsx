import { Fragment, useState, type ReactNode } from 'react'
import type { Visita } from '@pobles/textos'
import type { Gustos } from '../consulta/protocolo.ts'
import { NoLlega } from '../fallos/Avisos.tsx'
import { useIdioma, useTextos } from '../idiomas/idioma.ts'
import { EnMapa } from './EnMapa.tsx'
import type { Hallado } from './hallados.ts'
import { Linde, Orilla } from './Linde.tsx'
import { Propuesta } from './Propuesta.tsx'
import { Quitar } from './Quitar.tsx'
import type { Carga } from './useFicha.ts'
import { cuando, repartir } from './visitas.ts'

/** Una visita de siempre o un hallazgo: se leen en la misma lista. */
export type Entrada = Visita | Hallado

/** Las que se ven antes de «Ver más». Las de siempre son seis como mucho. */
const DE_ENTRADA = 8

type Props = {
  visitas: Carga | Entrada[]
  /** En el que han llegado: el castellano, si falla la traducción. */
  idioma: string
  pueblo: string
  /** Sin ellos salen todas, en su orden. */
  gustos: Gustos | null
  onReintentar: () => void
  onPueblo: (id: string) => void
  /** Alguien ha quitado un hallazgo para todos. */
  onQuitado: (id: number, titulo: string) => void
  /** Va detrás de las visitas y espera a que carguen, para no asomar antes que ellas. */
  children?: ReactNode
}
/** Lo que se puede hacer en un pueblo sin preguntar a Claude. */
export function Visitas({ visitas, idioma, pueblo, gustos, onReintentar, onPueblo, onQuitado, children }: Props) {
  const t = useTextos()
  const suyo = useIdioma()
  if (visitas === 'cargando') return null
  return (
    <>
      {visitas === 'fallo' ? (
        <NoLlega texto={t.visitas.noLlegan} onReintentar={onReintentar} />
      ) : (
        <>
          {idioma !== suyo && <NoLlega texto={t.visitas.sinTraducir} onReintentar={onReintentar} />}
          <Lista idioma={idioma} visitas={visitas} pueblo={pueblo} gustos={gustos} onPueblo={onPueblo} onQuitado={onQuitado} />
        </>
      )}
      {children}
    </>
  )
}

type ListaProps = Pick<Props, 'idioma' | 'pueblo' | 'gustos' | 'onPueblo' | 'onQuitado'> & { visitas: Entrada[] }

function Lista({ visitas, idioma, pueblo, gustos, onPueblo, onQuitado }: ListaProps) {
  const t = useTextos()
  const suyo = useIdioma()
  const [enteras, setEnteras] = useState(false)
  if (visitas.length === 0) return <p className="vacio">{t.visitas.porEscribir(pueblo)}</p>

  const todas = gustos ? repartir(visitas, gustos, t) : { encajan: visitas, otras: [] }
  const tope = enteras ? Infinity : DE_ENTRADA
  const encajan = todas.encajan.slice(0, tope)
  const otras = todas.otras.slice(0, Math.max(0, tope - encajan.length))
  const faltan = visitas.length - encajan.length - otras.length
  const abierta = gustos !== null && gustos.hondura !== 'Una curiosidad'
  const pintar = (entrada: Entrada, abierta: boolean, reparo?: string) =>
    'propuesta' in entrada ? (
      <Propuesta propuesta={entrada.propuesta} fuentes={entrada.fuentes} idioma={suyo} pueblo={pueblo} plegada onPueblo={onPueblo} pie={entrada.id !== undefined && <Quitar id={entrada.id} onQuitado={() => onQuitado(entrada.id!, entrada.propuesta.titulo)} />}>
        <p className="senas" lang={suyo}>
          <span>{[...entrada.temas, entrada.andar].map((o) => t.opciones[o]).join(' · ')}</span>
          {entrada.quien && <span>{t.visitas.loBusco(entrada.quien)}</span>}
          {entrada.marca && <span>{entrada.marca === 'nuevo' ? t.visitas.recienEncontrado : t.visitas.sinPublicar}</span>}
        </p>
        {reparo && (
          <p className="reparo" lang={suyo}>
            {reparo}
          </p>
        )}
      </Propuesta>
    ) : (
      <Ficha idioma={idioma} visita={entrada} abierta={abierta} reparo={reparo} />
    )
  return (
    // Con otra clave vuelve a entrar: así se nota que el filtro la ha cambiado.
    <div className="hallazgos visitas" key={JSON.stringify(gustos)}>
      {encajan.map((v, i) => (
        <Fragment key={claveDe(v)}>
          {i > 0 && <Linde orden={i} />}
          {pintar(v, abierta)}
        </Fragment>
      ))}
      {otras.length > 0 && (
        <section className={encajan.length > 0 ? 'otras' : undefined}>
          {encajan.length > 0 && (
            <>
              <Orilla />
              <h2>{t.visitas.tambien(pueblo)}</h2>
            </>
          )}
          {otras.map(({ visita, reparos }, i) => (
            <Fragment key={claveDe(visita)}>
              {i > 0 && <Linde orden={i} />}
              {pintar(visita, false, reparos[0])}
            </Fragment>
          ))}
          {encajan.length > 0 && <Orilla />}
        </section>
      )}
      {faltan > 0 && (
        <button type="button" className="ver-mas" onClick={() => setEnteras(true)}>
          {t.visitas.verMas(faltan)}
        </button>
      )}
    </div>
  )
}

const claveDe = (entrada: Entrada) => ('propuesta' in entrada ? entrada.clave : entrada.id)

const Ficha = ({ visita, idioma, abierta, reparo }: { visita: Visita; idioma: string; abierta: boolean; reparo?: string }) => {
  const t = useTextos()
  const { titulo, dato, historia, andar, donde, lugar, antes } = visita
  return (
    <article>
      <h3 lang={idioma}>{titulo}</h3>
      {reparo && <p className="reparo">{reparo}</p>}
      <p lang={idioma}>{dato}</p>
      <details open={abierta}>
        <summary>{t.visitas.masDetalle}</summary>
        <p lang={idioma}>{historia}</p>
        <dl>
          <div>
            <dt>{t.datos.Dónde}</dt>
            <dd>
              <span lang={idioma}>{donde}</span>{' '}
              <EnMapa lugar={lugar} />
            </dd>
          </div>
          <div>
            <dt>{t.datos.Andar}</dt>
            <dd>{t.opciones[andar]}</dd>
          </div>
          <div>
            <dt>{t.datos.Cuándo}</dt>
            <dd>{cuando(visita, t) || t.visitas.todoElAno}</dd>
          </div>
          {antes && (
            <div>
              <dt>{t.datos['Antes de ir']}</dt>
              <dd lang={idioma}>{antes}</dd>
            </div>
          )}
        </dl>
      </details>
    </article>
  )
}
