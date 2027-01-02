import { useMemo, useState, type CSSProperties } from 'react'
import { MAX_QUIEN } from '../consulta/protocolo.ts'
import { useTextos } from '../idiomas/idioma.ts'
import * as memoria from '../memoria.ts'
import { contorno } from './contorno.ts'
import { Palabra } from './Palabra.tsx'
import type { Paso } from './useConsultas.ts'

type Props = {
  pueblo: string
  /** Trazo del término en un cuadro de 40×40. */
  silueta: string
  /** Lo que se va a preguntar, dicho en una línea. */
  peticion: string
  /** Ya se sabe la palabra: no se vuelve a pedir. */
  conocida: boolean
  /** Empieza abierto: se llega desde el enlace de arriba o tras fallar la palabra. */
  abierto?: boolean
  fallida?: boolean
  onBuscar: (paso: Paso) => void
}

/** El nombre con el que firma este móvil. */
const QUIEN = 'barris:quien'

/** Radio medio de cada curva, del claro del centro hacia fuera. Las de fuera se salen de la pantalla. */
const VUELTAS = [28, 43, 60, 80, 104, 132, 164, 200, 240]

/** La puerta visible a la búsqueda de Claude. Solo la abre la palabra de la familia. */
export function Secreto({ pueblo, silueta, peticion, conocida, abierto: deEntrada = false, fallida = false, onBuscar }: Props) {
  const { busqueda: t } = useTextos()
  const [abierto, setAbierto] = useState(deEntrada)
  const pide = !conocida || fallida
  const trazo = useMemo(() => contorno(silueta), [silueta])

  return (
    <section className={abierto ? 'secreto abierto' : 'secreto'} aria-label={t.nombre}>
      <div className="terreno">
        <svg viewBox="-150 -150 300 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {VUELTAS.map((radio, i) => (
            <g key={radio} style={{ '--vuelta': i } as CSSProperties}>
              <path d={trazo} transform={`scale(${radio})`} />
            </g>
          ))}
        </svg>
      </div>
      <i className="punto" aria-hidden="true" />
      {abierto ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const datos = new FormData(e.currentTarget)
            const quien = String(datos.get('quien')).trim()
            if (quien) memoria.guardar(QUIEN, quien)
            else memoria.olvidar(QUIEN)
            onBuscar({ ...(pide && { codigo: String(datos.get('codigo')).trim() }), quien })
          }}
        >
          {pide ? <Palabra fallo={fallida ? 'codigo-fallo' : undefined} /> : <h3>{t.escondido(pueblo)}</h3>}
          {fallida ? (
            <p id="codigo-fallo" className="fallo" role="alert">
              {t.noEsLaPalabra}
            </p>
          ) : (
            <p>{peticion}</p>
          )}
          <p className="firma">
            <label htmlFor="quien">{t.quien}</label>
            <input id="quien" name="quien" defaultValue={memoria.leer(QUIEN) ?? ''} maxLength={MAX_QUIEN} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" aria-describedby="quien-nota" />
            <small id="quien-nota">{t.quienNota}</small>
          </p>
          <button type="submit" autoFocus={!pide}>
            {t.buscar}
          </button>
        </form>
      ) : (
        <button type="button" className="puerta" onClick={() => setAbierto(true)}>
          <em>{t.hastaAqui}</em>
          <strong>{t.hayAlgo(pueblo)}</strong>
          <span>{conocida ? t.yaLaSabes : t.seAbreCon}</span>
        </button>
      )}
    </section>
  )
}
