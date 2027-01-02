import { registrar } from '../fallos/registro.ts'

/** Más allá, el dedo estaba arrastrando o esperando, no tocando. */
const HOLGURA = 10
const TOQUE = 500
/** Lo que se espera al clic del navegador después de levantar el dedo. */
const PLAZO = 500
/** Un clic que llega después del rescate sería el segundo de un solo toque. */
const TARDIO = 1000
/** Un toque que para el desplazamiento no es para el botón que hay debajo. */
const INERCIA = 150

/** Los que abren un desplegable no cuentan: se abren al bajar el dedo, no con el clic. */
const BOTONES = '.panel button:not(:disabled, [aria-haspopup])'

const dondeEsta = () => {
  const v = window.visualViewport
  return `página ${Math.round(window.scrollY)}, vista ${Math.round(v?.offsetTop ?? 0)}, alto ${window.innerHeight}/${Math.round(v?.height ?? 0)}`
}

/**
 * En el iPhone, los botones del panel han llegado a quedarse sin clic hasta cerrar la app (31-12-2026).
 * Si un toque limpio acaba en un botón y el clic no llega, se da aquí y se apunta, para saber por qué pasa.
 * Devuelve cómo dejar de mirar.
 */
export const rescatarToques = () => {
  let toque: { boton: HTMLElement; x: number; y: number; t: number } | null = null
  let espera: ReturnType<typeof setTimeout> | undefined
  let rescatado: { boton: HTMLElement; t: number } | null = null
  let desplazado = -Infinity
  const fin = new AbortController()
  const mirar = <T extends keyof WindowEventMap>(tipo: T, hacer: (e: WindowEventMap[T]) => void, passive = true) =>
    window.addEventListener(tipo, hacer, { capture: true, passive, signal: fin.signal })
  const olvidar = () => {
    toque = null
    clearTimeout(espera)
  }

  mirar('scroll', () => {
    desplazado = performance.now()
    olvidar()
  })
  mirar('touchstart', (e) => {
    olvidar()
    const t = performance.now()
    const boton = e.target instanceof Element ? e.target.closest<HTMLElement>(BOTONES) : null
    if (!boton || e.touches.length !== 1 || t - desplazado < INERCIA) return
    toque = { boton, x: e.touches[0].clientX, y: e.touches[0].clientY, t }
  })
  mirar('touchmove', (e) => {
    if (toque && Math.hypot(e.touches[0].clientX - toque.x, e.touches[0].clientY - toque.y) > HOLGURA) olvidar()
  })
  mirar('touchcancel', olvidar)
  mirar('touchend', () => {
    if (!toque || performance.now() - toque.t > TOQUE) return olvidar()
    const { boton } = toque
    toque = null
    espera = setTimeout(() => {
      if (!boton.isConnected) return
      registrar('pantalla', `Toque sin clic en ${boton.className || 'botón'}: ${dondeEsta()}`)
      boton.click()
      rescatado = { boton, t: performance.now() }
    }, PLAZO)
  })
  mirar(
    'click',
    (e) => {
      if (!e.isTrusted) return
      olvidar()
      if (rescatado && performance.now() - rescatado.t < TARDIO && e.target instanceof Node && rescatado.boton.contains(e.target)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
      rescatado = null
    },
    false,
  )
  return () => {
    olvidar()
    fin.abort()
  }
}
