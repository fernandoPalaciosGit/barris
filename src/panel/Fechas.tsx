import { Popover } from '@base-ui/react/popover'
import { useRef, useState } from 'react'
import { useTextos } from '../idiomas/idioma.ts'
import { Renglon } from './Preguntas.tsx'
import { atajos, clave, conInicial, decir, semanas, tocarDia, type Plazo } from './plazos.ts'

type FechasProps = { hoy: string; plazo: Plazo; onPlazo: (plazo: Plazo) => void; onHecha: () => void }

/** La pregunta de cuándo: cuatro atajos y un calendario corto. */
export function Fechas({ hoy, plazo, onPlazo, onHecha }: FechasProps) {
  const t = useTextos()
  const [abierto, setAbierto] = useState(false)
  /** Primer día tocado, mientras falta saber si habrá un último. */
  const [inicio, setInicio] = useState<string | null>(null)
  const tocada = useRef(false)

  const elegir = (nuevo: Plazo) => {
    tocada.current = true
    onPlazo(nuevo)
    setAbierto(false)
  }
  const tocar = (dia: string) => {
    if (dia === inicio) return setAbierto(false)
    const nuevo = tocarDia(inicio, dia)
    if (nuevo.desde !== nuevo.hasta) return elegir(nuevo)
    tocada.current = true
    onPlazo(nuevo)
    setInicio(dia)
  }

  return (
    <Popover.Root
      open={abierto}
      onOpenChange={(abrir) => {
        setAbierto(abrir)
        if (abrir) setInicio(null)
      }}
      onOpenChangeComplete={(sigue) => {
        if (!sigue && tocada.current) onHecha()
        tocada.current = false
      }}
    >
      <Popover.Trigger className="renglon">
        <Renglon pregunta={t.preguntas.fechas}>{conInicial(decir(plazo, hoy, t))}</Renglon>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="lista-sitio" sideOffset={4} align="end" collisionPadding={12}>
          <Popover.Popup className="lista fechas" aria-label={t.fechas.titulo} data-base-ui-swipe-ignore="">
            <div className="atajos">
              {atajos(hoy).map(({ nombre, plazo: atajo }) => (
                <button key={nombre} type="button" aria-pressed={clave(atajo) === clave(plazo)} onClick={() => elegir(atajo)}>
                  {conInicial(t.fechas.atajos[nombre])}
                </button>
              ))}
            </div>
            <div className="calendario">
              {t.fechas.dias.map((letra, i) => (
                <span key={i} aria-hidden="true">
                  {letra}
                </span>
              ))}
              {semanas(hoy).map((dia, i) => (
                <button
                  key={dia}
                  type="button"
                  disabled={dia < hoy}
                  aria-pressed={dia >= plazo.desde && dia <= plazo.hasta}
                  aria-label={decir({ desde: dia, hasta: dia }, hoy, t)}
                  data-mes={i === 0 || dia.endsWith('-01') ? t.fechas.mesCorto(dia) : undefined}
                  onClick={() => tocar(dia)}
                >
                  {Number(dia.slice(8))}
                </button>
              ))}
            </div>
            <p className="ayuda" aria-live="polite">
              {inicio ? t.fechas.ultimoDia : t.fechas.primerDia}
            </p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
