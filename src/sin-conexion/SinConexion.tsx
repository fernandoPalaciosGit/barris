import { Popover } from '@base-ui/react/popover'
import { useEffect, useState } from 'react'
import { registrar } from '../fallos/registro.ts'
import { useTextos } from '../idiomas/idioma.ts'
import { bajar, hayCopia, instalar, limpiar, pendientes, publicada, quitar } from './copia.ts'

type Estado = 'sin-copia' | 'bajando' | 'lista' | 'hay-nueva' | 'fallo'

/** La puesta al día espera a que el mapa haya terminado de cargar. */
const RESPIRO = 6000
/** Hasta aquí se pone al día sola; más, lo decide quien lleva el móvil, que puede estar gastando datos. */
const SOLA = 5e6

const SE_PUEDE = 'serviceWorker' in navigator && 'caches' in window
/** En iPhone, Safari y el icono de la pantalla de inicio no comparten lo guardado. */
const EN_SAFARI_DE_IPHONE = (navigator as { standalone?: boolean }).standalone === false && navigator.maxTouchPoints > 1

/** Qué texto lleva el botón de cada estado. */
const ACCIONES = { 'sin-copia': 'guardar', 'hay-nueva': 'ponerAlDia', fallo: 'seguir', bajando: null, lista: null } as const satisfies Record<Estado, unknown>

const suma = (lista: { bytes: number }[]) => lista.reduce((s, { bytes }) => s + bytes, 0)

export const SinConexion = ({ oculto }: { oculto: boolean }) => (SE_PUEDE ? <Boton oculto={oculto} /> : null)

/** Avión, como el del modo avión, que guarda barris en el móvil para usarlo sin red. */
function Boton({ oculto }: { oculto: boolean }) {
  const { sinConexion: t } = useTextos()
  const [estado, setEstado] = useState<Estado>('sin-copia')
  const [porciento, setPorciento] = useState(0)
  const [abierto, setAbierto] = useState(false)
  /** Ha tocado borrar y falta que lo confirme. */
  const [seguro, setSeguro] = useState(false)
  /** Late hasta que se toca: después ya se sabe qué es. */
  const [visto, setVisto] = useState(false)

  const guardar = async () => {
    setEstado('bajando')
    setPorciento(0)
    try {
      await instalar()
      // Pide al navegador que no borre la copia si anda justo de espacio.
      await navigator.storage?.persist?.()
      const lista = await publicada()
      const total = suma(await pendientes(lista))
      let van = 0
      await bajar(lista, (bytes) => setPorciento(Math.floor(((van += bytes) / total) * 100)))
      setEstado('lista')
    } catch (causa) {
      registrar('sin-conexion', causa)
      setEstado('fallo')
    }
  }

  useEffect(() => {
    let vigente = true
    let espera = 0
    const ponerAlDia = async () => {
      const lista = await publicada()
      await limpiar(lista)
      const falta = suma(await pendientes(lista))
      if (falta <= SOLA) return bajar(lista, () => {})
      if (!vigente) return
      setEstado((antes) => (antes === 'lista' ? 'hay-nueva' : antes))
    }
    hayCopia().then(
      (hay) => {
        if (!hay || !vigente) return
        setEstado('lista')
        // Sin red o con la publicación a medias, la copia que hay sigue valiendo.
        espera = window.setTimeout(() => void instalar().then(ponerAlDia).catch(() => {}), RESPIRO)
      },
      () => {},
    )
    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [])

  const alAbrir = (abrir: boolean) => {
    setAbierto(abrir)
    setVisto(true)
    if (abrir) setSeguro(false)
  }
  const borrar = async () => {
    await quitar()
    setEstado('sin-copia')
    setAbierto(false)
  }

  const accion = ACCIONES[estado]
  const hecho = estado === 'lista' || estado === 'hay-nueva'
  const activo = abierto || estado === 'bajando'
  return (
    <Popover.Root open={abierto && !oculto} onOpenChange={alAbrir}>
      <Popover.Trigger
        className={['sin-red', hecho && 'hecho', activo && 'activo', estado === 'sin-copia' && !visto && 'late', oculto && 'oculta'].filter(Boolean).join(' ')}
        aria-label={hecho ? t.listo : estado === 'bajando' ? t.guardando(porciento) : t.usar}
      >
        <svg viewBox="0 0 44 44" aria-hidden="true">
          {estado === 'bajando' && <circle className="avance" cx="22" cy="22" r="19" pathLength="100" strokeDasharray={`${porciento} 100`} />}
          <path
            className="avion"
            d="M22 9.500c1.300 0 2.100 1.700 2.100 3.600v5.400l8.700 5.700v2.700l-8.700-2.800v5l2.800 2.200v2L22 32l-4.900 1.300v-2l2.800-2.200v-5l-8.700 2.800v-2.700l8.700-5.700v-5.400c0-1.900.8-3.600 2.100-3.600Z"
          />
          {hecho && (
            <g className="visto">
              <circle cx="32.500" cy="32.500" r="7" />
              <path d="M29.300 32.700l2.300 2.300 4.200-4.600" />
            </g>
          )}
        </svg>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="lista-sitio" side="bottom" align="end" sideOffset={6} collisionPadding={12}>
          <Popover.Popup className="lista sin-red-nota">
            <Popover.Title render={<h2 />}>{seguro ? t.seguro : hecho ? t.listo : t.usar}</Popover.Title>
            {EN_SAFARI_DE_IPHONE ? (
              <p>{t.enSafari}</p>
            ) : seguro ? (
              <>
                <p>{t.alBorrar}</p>
                <button type="button" className="enlace" onClick={() => void borrar()}>
                  {t.siBorrar}
                </button>
                <button type="button" className="enlace" autoFocus onClick={() => setSeguro(false)}>
                  {t.cancelar}
                </button>
              </>
            ) : (
              <>
                <p aria-live="polite">{t.notas[estado]}</p>
                {estado === 'bajando' && <strong>{t.porciento(porciento)}</strong>}
                {accion && (
                  <button type="button" className="enlace" onClick={guardar}>
                    {t[accion]}
                  </button>
                )}
                {/* Sin red no se ofrece: no habría forma de recuperarlo. */}
                {hecho && navigator.onLine && (
                  <button type="button" className="enlace" onClick={() => setSeguro(true)}>
                    {t.borrar}
                  </button>
                )}
              </>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
