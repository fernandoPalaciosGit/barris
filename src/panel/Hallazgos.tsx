import { Fragment } from 'react'
import { avisoDe } from '../consulta/avisos.ts'
import { enPropuestas } from '../consulta/respuesta.ts'
import { useTextos } from '../idiomas/idioma.ts'
import { Linde } from '../visitas/Linde.tsx'
import { Propuesta } from '../visitas/Propuesta.tsx'
import { Buscando } from './Buscando.tsx'
import type { Consulta } from './useConsultas.ts'

type Props = {
  pueblo: string
  consulta: Consulta
  onPueblo: (id: string) => void
}

/** La respuesta de Claude según llega. */
export function Hallazgos({ pueblo, consulta: { busqueda, respuesta, error, quitados }, onPueblo }: Props) {
  const t = useTextos()
  const { busquedas, texto, fuentes, estado } = respuesta

  return (
    <div className="hallazgos">
      {error && error !== 'codigo' && (
        <p className="aviso" role="alert">
          {avisoDe(error, t)}
        </p>
      )}
      {!error && estado === 'en-curso' && <Buscando pueblo={pueblo} paso={texto ? undefined : busquedas.at(-1)} />}
      {enPropuestas(texto).filter(({ titulo }) => !quitados?.includes(titulo)).map((propuesta, i) => (
        <Fragment key={i}>
          {i > 0 && <Linde orden={i} />}
          <Propuesta propuesta={propuesta} fuentes={fuentes} idioma={busqueda.idioma} pueblo={pueblo} onPueblo={onPueblo} />
        </Fragment>
      ))}
      {estado === 'cortada' && !error && <p className="aviso">{avisoDe(respuesta.motivo ?? 'corte', t)}</p>}
    </div>
  )
}
