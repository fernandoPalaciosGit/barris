import { Select } from '@base-ui/react/select'
import { useRef, type ReactNode } from 'react'
import { ANDARES, COMPANIAS, TEMAS } from '@pobles/textos'
import { HONDURAS } from '../consulta/protocolo.ts'
import { useTextos } from '../idiomas/idioma.ts'
import type { Opcion } from '../idiomas/idiomas.ts'
import { Fechas } from './Fechas.tsx'
import { elegirTemas, type FormularioProps } from './formulario.ts'

/** Lo que se ve de cada pregunta: qué se pregunta, qué hay elegido y que se despliega. */
export const Renglon = ({ pregunta, children }: { pregunta: string; children: ReactNode }) => (
  <>
    <em>{pregunta}</em> <strong>{children}</strong>
    {/* Con medidas propias: sin ellas, Safari la estira y rompe el renglón. */}
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M7 10l5 5 5-5" />
    </svg>
  </>
)

type PreguntaProps<T extends Opcion> = {
  pregunta: string
  opciones: readonly T[]
  valor: T | T[]
  onCambio: (valor: T[]) => void
  onHecha: () => void
}

function Pregunta<T extends Opcion>({ pregunta, opciones, valor, onCambio, onHecha }: PreguntaProps<T>) {
  const t = useTextos()
  /** Elegir lo que ya estaba puesto también es responder, y no avisa de ningún cambio. */
  const tocada = useRef(false)
  const elegidas = Array.isArray(valor) ? valor : [valor]
  return (
    <Select.Root<T, boolean>
      multiple={Array.isArray(valor)}
      value={valor}
      onValueChange={(nuevo) => {
        if (nuevo === null) return
        tocada.current = true
        onCambio(Array.isArray(nuevo) ? nuevo : [nuevo as T])
      }}
      onOpenChange={(_, { reason }) => {
        if (reason === 'item-press') tocada.current = true
      }}
      onOpenChangeComplete={(abierta) => {
        if (!abierta && tocada.current) onHecha()
        tocada.current = false
      }}
    >
      <Select.Trigger className="renglon" aria-label={`${pregunta}: ${elegidas.map((o) => t.opciones[o]).join(` ${t.y} `)}`}>
        <Renglon pregunta={pregunta}>
          {elegidas.map((elegida) => (
            <span key={elegida} data-y={t.y}>
              {t.opciones[elegida]}
            </span>
          ))}
        </Renglon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="lista-sitio" sideOffset={4} align="end" alignItemWithTrigger={false}>
          <Select.Popup className="lista">
            <Select.List>
              {opciones.map((opcion) => (
                <Select.Item key={opcion} value={opcion} className="opcion">
                  <Select.ItemText>{t.opciones[opcion]}</Select.ItemText>
                  <Select.ItemIndicator>
                    <span className="marca" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}

type PreguntasProps = FormularioProps & {
  /** Ya respondidas: una fila de etiquetas que se tocan para cambiarlas. */
  recogidas: boolean
  /** Se ha elegido algo y su desplegable ya se ha cerrado. */
  onHecha: () => void
  onQuitar: () => void
}

/** Cómo es la salida: ordena las visitas del pueblo y es lo que se le pide a Claude en la búsqueda. */
export function Preguntas({ hoy, gustos, onGustos, recogidas, onHecha, onQuitar }: PreguntasProps) {
  const { preguntas, panel } = useTextos()
  const { desde, hasta, compania, andar, temas, hondura } = gustos
  return (
    // Es la misma pieza en las dos formas: si no, al recogerse se perdería el foco.
    <section className={recogidas ? 'etiquetas' : 'preguntas'} aria-labelledby="tu-salida" data-base-ui-swipe-ignore={recogidas ? '' : undefined}>
      <h3 id="tu-salida">{preguntas.titulo}</h3>
      {recogidas && (
        <button type="button" className="quitar" aria-label={panel.quitarFiltros} onClick={onQuitar}>
          {panel.quitar}
        </button>
      )}
      <Pregunta pregunta={preguntas.compania} opciones={COMPANIAS} valor={compania} onCambio={([c]) => onGustos({ compania: c })} onHecha={onHecha} />
      <Fechas hoy={hoy} plazo={{ desde, hasta }} onPlazo={onGustos} onHecha={onHecha} />
      <Pregunta pregunta={preguntas.temas} opciones={TEMAS} valor={temas} onCambio={(elegidos) => onGustos({ temas: elegirTemas(temas, elegidos) })} onHecha={onHecha} />
      <Pregunta pregunta={preguntas.andar} opciones={ANDARES} valor={andar} onCambio={([a]) => onGustos({ andar: a })} onHecha={onHecha} />
      <Pregunta pregunta={preguntas.hondura} opciones={HONDURAS} valor={hondura} onCambio={([h]) => onGustos({ hondura: h })} onHecha={onHecha} />
    </section>
  )
}
