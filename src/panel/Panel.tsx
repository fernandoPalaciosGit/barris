import { Drawer } from '@base-ui/react/drawer'
import { lazy, Suspense, useRef, useState } from 'react'
import { avisoDe } from '../consulta/avisos.ts'
import type { Gustos } from '../consulta/protocolo.ts'
import { Cortafuegos } from '../fallos/Cortafuegos.tsx'
import { useIdioma, useTextos } from '../idiomas/idioma.ts'
import { pueblo } from '../pueblos/pueblos.ts'
import { repartir } from '../visitas/visitas.ts'
import { juntar } from '../visitas/hallados.ts'
import { useFicha, type Ficha } from '../visitas/useFicha.ts'
import { useGuardados } from '../visitas/useGuardados.ts'
import { Visitas } from '../visitas/Visitas.tsx'
import { Brujula } from './Brujula.tsx'
import { Buscando } from './Buscando.tsx'
import { mismaBusqueda, resumir } from './formulario.ts'
import { Hallazgos } from './Hallazgos.tsx'
import { Preguntas } from './Preguntas.tsx'
import { Secreto } from './Secreto.tsx'
import { useConsultas, type Consulta, type Paso } from './useConsultas.ts'
import { useFrase } from './useFrase.ts'

const Donde = lazy(() => import('../areas/Donde.tsx'))

/** Fracción de la pantalla que ocupa el panel a medio abrir. */
export const MEDIO = 0.5
const ENTERO = 0.9
/** Un toque aquí no empieza a arrastrar el panel: así el arrastre no puede quedarse con el clic. */
const SIN_ARRASTRE = { 'data-base-ui-swipe-ignore': '' }

type Vista = 'hallazgos' | 'siempre' | 'secreto'
type Props = {
  id: string | null
  lateral: boolean
  onCerrar: () => void
  onPueblo: (id: string) => void
  onLanzar: () => void
  onArea: (id: string) => void
}

export function Panel({ id, lateral, onCerrar, onPueblo, onLanzar, onArea }: Props) {
  const idioma = useIdioma()
  // Al cerrar, el panel se va con el último pueblo puesto.
  const [ultimo, setUltimo] = useState(id)
  if (id && id !== ultimo) setUltimo(id)
  const [alto, setAlto] = useState<Drawer.Root.SnapPoint | null>(MEDIO)
  const { hoy, gustos, ajustada, cambiar, quitar } = useFrase()
  const { consultas, buscandoEn, lanzar, olvidar, conocida } = useConsultas()

  return (
    <Drawer.Root
      open={id !== null}
      onOpenChange={(abierto) => {
        if (abierto) return
        onCerrar()
        setAlto(MEDIO)
      }}
      modal={false}
      disablePointerDismissal
      swipeDirection={lateral ? 'left' : 'down'}
      snapPoints={lateral ? undefined : [MEDIO, ENTERO]}
      snapPoint={lateral ? undefined : alto}
      onSnapPointChange={(punto) => setAlto(punto)}
    >
      <Drawer.Portal>
        <Drawer.Viewport className="sitio suelto">
          <Drawer.Popup className={lateral ? 'panel lateral' : 'panel'} initialFocus={false}>
            {ultimo && (
              <Contenido
                key={`${idioma} ${ultimo}`}
                id={ultimo}
                lateral={lateral}
                hoy={hoy}
                gustos={gustos}
                ajustada={ajustada}
                consulta={consultas[ultimo]}
                buscandoEn={buscandoEn}
                conocida={conocida}
                onGustos={cambiar}
                onQuitar={quitar}
                onArea={(area) => {
                  setAlto(MEDIO)
                  onArea(area)
                }}
                onDesplegar={() => setAlto(ENTERO)}
                onLanzar={(paso) => {
                  onLanzar()
                  void lanzar(ultimo, { pueblo: pueblo(ultimo).nombre, ...gustos, idioma }, paso)
                }}
                onOlvidar={(titulo) => olvidar(ultimo, titulo)}
                onPueblo={(otro) => {
                  setAlto(MEDIO)
                  onPueblo(otro)
                }}
              />
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

type ContenidoProps = {
  id: string
  lateral: boolean
  hoy: string
  gustos: Gustos
  /** Alguien ha dicho cómo es su salida en este móvil. */
  ajustada: boolean
  consulta: Consulta | undefined
  /** Hay una búsqueda en marcha, en este pueblo o en otro. */
  buscandoEn: string | undefined
  /** Ya se sabe la palabra de la familia. */
  conocida: boolean
  onGustos: (cambio: Partial<Gustos>) => void
  onQuitar: () => void
  onArea: (area: string) => void
  onDesplegar: () => void
  onLanzar: (paso: Paso) => void
  onOlvidar: (titulo: string) => void
  onPueblo: (id: string) => void
}

function Contenido({ id, lateral, hoy, gustos, ajustada, consulta, buscandoEn, conocida, onGustos, onQuitar, onDesplegar, onLanzar, onOlvidar, onPueblo, onArea }: ContenidoProps) {
  const idioma = useIdioma()
  const t = useTextos()
  const fallida = consulta?.error === 'codigo'
  const encontrado = consulta !== undefined && !consulta.error && (consulta.respuesta.texto !== '' || consulta.respuesta.estado === 'en-curso')
  const [vista, setVista] = useState<Vista>(consulta && !fallida && consulta.respuesta.estado !== 'lista' ? 'hallazgos' : 'siempre')
  const [ajustando, setAjustando] = useState(false)
  const cuerpo = useRef<HTMLDivElement>(null)
  const { presentacion, visitas, recargar } = useFicha(id)
  const filtrando = ajustada || ajustando
  const { nombre } = pueblo(id)
  const { guardados, alDia, quedan, olvidar } = useGuardados(nombre, consulta?.cerrada)
  // Con el tope del día gastado, la búsqueda no existe hasta mañana.
  const sePuedeBuscar = quedan && consulta?.error !== 'tope'
  const enCurso = consulta?.respuesta.estado === 'en-curso' && !consulta.error
  // Se dice también en la lista: quien vuelve de otra app no tiene por qué ir a buscarlo.
  const fallo = !consulta || fallida || consulta.error === 'codigo' ? null : (consulta.error ?? (consulta.respuesta.estado === 'cortada' ? (consulta.respuesta.motivo ?? 'corte') : null))
  // En otra lengua se queda aparte: la lista va entera en la elegida.
  const terminada = encontrado && consulta.respuesta.estado === 'lista' && consulta.busqueda.idioma === idioma ? consulta : null
  const { recientes, previos } = juntar(terminada, guardados, alDia && consulta?.cerrada === true)
  const lista = Array.isArray(visitas) ? [...recientes, ...visitas, ...previos] : visitas
  const encajan = Array.isArray(lista) ? repartir(lista, gustos, t).encajan.length : 0
  /** Aún no tiene visitas: no hay lista que filtrar, y lo que se responde solo sirve para buscar. */
  const vacia = Array.isArray(lista) && lista.length === 0
  const soloBuscar = vacia && sePuedeBuscar
  const aparte = encontrado && !enCurso && recientes.length === 0 && !consulta.quitados
  const ver = (nueva: Vista) => {
    setVista(nueva)
    setAjustando(false)
    cuerpo.current?.scrollTo({ top: 0 })
    onDesplegar()
  }
  const aceptar = () => {
    // Dar por buenas las respuestas que ya venían puestas también es ajustar.
    onGustos({})
    ver('siempre')
  }
  const buscar = (paso: Paso) => {
    ver('hallazgos')
    // Lo que ya se encontró con esta misma frase se enseña, no se vuelve a pagar.
    const repetida = encontrado && consulta.respuesta.estado !== 'cortada' && mismaBusqueda(consulta.busqueda, { pueblo: nombre, ...gustos, idioma })
    // Otra búsqueda cortaría la que está en marcha, que ya se está pagando.
    if (!repetida && !buscandoEn) onLanzar(paso)
  }
  const secreto = (abierto: boolean) => (
    <Secreto key={`${vista}${fallida}`} pueblo={nombre} silueta={pueblo(id).silueta} peticion={resumir(gustos, hoy, t)} conocida={conocida} abierto={abierto} fallida={fallida && vista === 'hallazgos'} onBuscar={buscar} />
  )

  return (
    <>
      <div className="asa" />
      <header className="cabecera">
        <div>
          <Drawer.Title>{nombre}</Drawer.Title>
          {presentacion && (
            <>
              <p className="lema" lang={presentacion.idioma}>
                {presentacion.lema}
              </p>
              <Lectura nombre={nombre} id={id} lateral={lateral} onArea={onArea} {...presentacion} />
            </>
          )}
        </div>
        <Drawer.Close className="cerrar" {...SIN_ARRASTRE} aria-label={t.cerrar}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Drawer.Close>
      </header>
      {/* Para escribir hace falta sitio: a media altura, el formulario no cabe. */}
      <Drawer.Content className="cuerpo" ref={cuerpo} onFocus={(e) => e.target instanceof HTMLInputElement && onDesplegar()}>
        <div className="caminos">
          {(vista === 'hallazgos' || vista === 'secreto') && (
            <button type="button" className="volver" {...SIN_ARRASTRE} onClick={() => ver('siempre')}>
              {t.panel.queHacer(nombre)}
            </button>
          )}
          {vista !== 'hallazgos' && !ajustando && aparte && (
            <button type="button" className="volver" {...SIN_ARRASTRE} onClick={() => ver('hallazgos')}>
              {t.panel.verEncontrado}
            </button>
          )}
          {vista === 'siempre' && !ajustando && conocida && sePuedeBuscar && !aparte && !buscandoEn && (
            <button type="button" className="volver" {...SIN_ARRASTRE} onClick={() => ver('secreto')}>
              {t.panel.buscarEscondido}
            </button>
          )}
        </div>
        {vista === 'hallazgos' && consulta && !fallida && <Hallazgos pueblo={nombre} consulta={consulta} onPueblo={onPueblo} />}
        {(vista === 'secreto' || (vista === 'hallazgos' && fallida)) && secreto(true)}
        {vista === 'siempre' && (
          <>
            {enCurso && !ajustando && <Buscando pueblo={nombre} paso={consulta.respuesta.busquedas.at(-1)} onVer={() => ver('hallazgos')} />}
            {fallo && !ajustando && (
              <p className="aviso" role="alert">
                {avisoDe(fallo, t)}
              </p>
            )}
            {filtrando && (
              <Preguntas
                hoy={hoy}
                gustos={gustos}
                onGustos={onGustos}
                recogidas={!ajustando}
                onHecha={aceptar}
                onQuitar={() => {
                  onQuitar()
                  ver('siempre')
                }}
              />
            )}
            {/* A la vista lo cuenta la lista: lo que coincide va primero y el resto dice en qué se aparta. */}
            {ajustada && !ajustando && (
              <p role="status" className="solo-lectores">
                {Array.isArray(lista) && lista.length > 0 && t.panel.paraTuSalida(encajan, lista.length)}
              </p>
            )}
            <Visitas
              onReintentar={recargar}
              onPueblo={onPueblo}
              onQuitado={(hallazgo, titulo) => {
                olvidar(hallazgo)
                onOlvidar(titulo)
              }}
              visitas={lista} idioma={presentacion?.idioma ?? idioma} pueblo={nombre} gustos={filtrando ? gustos : null}>
              {buscandoEn ? buscandoEn !== nombre && <Buscando pueblo={buscandoEn} /> : sePuedeBuscar && secreto(false)}
            </Visitas>
          </>
        )}
      </Drawer.Content>
      {/* Con los filtros a la vista no queda nada que pulsar: la lista ya está cambiada. */}
      {/* En una barriada vacía y sin búsquedas para hoy, tampoco. */}
      {(vista !== 'siempre' || ajustando || (!ajustada && (!vacia || sePuedeBuscar))) && (
        <footer className="pie">
          <Brujula
            etiqueta={soloBuscar && vista !== 'hallazgos' ? (ajustando ? t.panel.buscarEscondido : t.preguntas.titulo) : ajustando && encajan > 0 ? t.panel.verTantas(encajan) : ajustando || ajustada || vista !== 'siempre' ? (enCurso && !ajustando ? t.panel.verMientras : t.panel.ver) : t.panel.filtrar}
            buscando={enCurso}
            onToque={() => {
              if (ajustando && soloBuscar && !buscandoEn) {
                onGustos({})
                return ver('secreto')
              }
              if (ajustando) return aceptar()
              if (soloBuscar && vista === 'secreto') {
                ver('siempre')
                return setAjustando(true)
              }
              if (vista !== 'siempre') return ver('siempre')
              ver('siempre')
              setAjustando(!ajustada)
            }}
          />
        </footer>
      )}
    </>
  )
}

type LecturaProps = NonNullable<Ficha['presentacion']> & { id: string; nombre: string; lateral: boolean; onArea: (id: string) => void }

/** Segundo panel, para leer con calma. */
function Lectura({ id, nombre, lema, parrafos, idioma, lateral, onArea }: LecturaProps) {
  const t = useTextos()
  return (
    <Drawer.Root swipeDirection={lateral ? 'left' : 'down'}>
      <Drawer.Trigger className="leer" {...SIN_ARRASTRE}>{t.panel.leer}</Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="velo" forceRender />
        <Drawer.Viewport className="sitio">
          <Drawer.Popup className={lateral ? 'panel lateral lectura' : 'panel lectura'}>
            <div className="asa" />
            <Drawer.Close className="cerrar" {...SIN_ARRASTRE} aria-label={t.panel.cerrarHistoria}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </Drawer.Close>
            <Drawer.Content className="cuerpo" lang={idioma}>
              <p className="lugar">{nombre}</p>
              <Drawer.Title>{lema}</Drawer.Title>
              {parrafos.map((p) => (
                <p key={p}>{p}</p>
              ))}
              <Cortafuegos sitio="pantalla">
                <Suspense fallback={null}>
                  <Donde id={id} onArea={onArea} />
                </Suspense>
              </Cortafuegos>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
