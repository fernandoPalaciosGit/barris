import { useMemo, useState, type CSSProperties } from 'react'
import { useTextos } from '../idiomas/idioma.ts'
import { contorno } from './contorno.ts'

type Props = {
  pueblo: string
  /** Trazo del término en un cuadro de 40×40. */
  silueta: string
  /** Lo que se va a preguntar, dicho en una línea. */
  peticion: string
  /** Este móvil ya guarda una palabra que funcionó. */
  conocida: boolean
  /** Empieza abierto: se llega desde el enlace de arriba o tras fallar la palabra. */
  abierto?: boolean
  fallida?: boolean
  onBuscar: (codigo?: string) => void
}

/** Radio medio de cada curva, del claro del centro hacia fuera. Las de fuera se salen de la pantalla. */
const VUELTAS = [28, 43, 60, 80, 104, 132, 164, 200, 240]

/** La puerta visible a la búsqueda de Claude. Solo la abre la palabra de la familia. */
export function Secreto({ pueblo, silueta, peticion, conocida, abierto: deEntrada = false, fallida = false, onBuscar }: Props) {
  const { busqueda: t } = useTextos()
  const [abierto, setAbierto] = useState(deEntrada)
  const trazo = useMemo(() => contorno(silueta), [silueta])
  const pide = !conocida || fallida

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
            onBuscar(pide ? String(new FormData(e.currentTarget).get('codigo')).trim() : undefined)
          }}
        >
          {pide ? (
            <p className="palabra">
              <label htmlFor="codigo">{t.palabra}</label>
              <input
                id="codigo"
                name="codigo"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                autoFocus
                required
                aria-invalid={fallida}
                aria-describedby={fallida ? 'codigo-fallo' : undefined}
              />
            </p>
          ) : (
            <h3>{t.escondido(pueblo)}</h3>
          )}
          {fallida ? (
            <p id="codigo-fallo" className="fallo" role="alert">
              {t.noEsLaPalabra}
            </p>
          ) : (
            <p>{peticion}</p>
          )}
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
