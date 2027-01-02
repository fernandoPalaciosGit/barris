import { useRef, useState } from 'react'
import { useTextos } from '../idiomas/idioma.ts'
import { areasParecidas, parecidos, PUESTOS } from './parecidos.ts'

type Props = { oculto: boolean; onElegir: (id: string) => void; onArea: (id: string) => void }

/** Para quien recuerda el nombre de un pueblo, pero no dónde está. De cerca se pliega en la lupa. */
export function Buscador({ oculto, onElegir, onArea }: Props) {
  const t = useTextos()
  const campo = useRef<HTMLInputElement>(null)
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const pueblos = parecidos(texto)
  const areas = areasParecidas(texto)

  const cerrar = () => {
    setAbierto(false)
    setTexto('')
    campo.current?.blur()
  }
  const elegir = (id: string) => {
    cerrar()
    onElegir(id)
  }
  const irA = (area: string) => {
    cerrar()
    onArea(area)
  }
  return (
    <>
      {/* Tocar fuera cierra la lista, sin elegir el pueblo que haya debajo. */}
      {abierto && <div className="fuera" onClick={cerrar} />}
      <search
        className={['buscador', abierto && 'abierto', oculto && 'oculta'].filter(Boolean).join(' ')}
        onKeyDown={(e) => e.key === 'Escape' && cerrar()}
        onBlur={(e) => {
          // Con el tabulador se sale; al tocar un pueblo o esconder el teclado, la lista sigue.
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) cerrar()
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!texto.trim()) return
            if (pueblos.length) elegir(pueblos[0].id)
            else if (areas.length) irA(areas[0].id)
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15.5 15.5L20 20M17 10.5a6.5 6.5 0 1 1-13 0a6.5 6.5 0 0 1 13 0Z" />
          </svg>
          <input
            ref={campo}
            aria-label={t.buscarPueblo}
            placeholder={t.buscarPueblo}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            value={texto}
            onFocus={() => setAbierto(true)}
            onChange={(e) => setTexto(e.target.value)}
          />
        </form>
        {abierto && (
          <div className="lista encontrados">
            <ul>
              {pueblos.map(({ id, nombre }) => (
                <li key={id}>
                  <button type="button" onClick={() => elegir(id)}>
                    <span aria-hidden="true">{PUESTOS.get(id)}</span>
                    {nombre}
                  </button>
                </li>
              ))}
              {areas.map(({ id, nombre }) => (
                <li key={id}>
                  <button type="button" onClick={() => irA(id)}>
                    <span />
                    <div>
                      {nombre} <em>{t.areas.clase}</em>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            <p role="status">{pueblos.length || areas.length ? '' : t.ningunPueblo}</p>
            {/* Las licencias de los datos piden citarlos. */}
            {!texto && <small>{t.creditos}</small>}
          </div>
        )}
      </search>
    </>
  )
}
