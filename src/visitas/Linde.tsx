const ANCHO = 400
const ALTO = 40

/** Línea ondulada de lado a lado, como una curva de nivel. */
const onda = (fase: number, amplitud: number, y: number) =>
  Array.from({ length: 41 }, (_, i) => {
    const x = (i / 40) * ANCHO
    const dy = Math.sin(x / 62 + fase) + 0.45 * Math.sin(x / 27 + fase * 2.3)
    return `${i ? 'L' : 'M'}${x} ${(y + amplitud * dy).toFixed(1)}`
  }).join('')

/**
 * Límite entre dos salidas. Cada uno lleva una curva más que el anterior: el terreno se va
 * cerrando hasta lo escondido, que está al final.
 */
export function Linde({ orden }: { orden: number }) {
  const curvas = Math.min(orden, 5)
  return (
    <svg className="linde" viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: curvas }, (_, i) => (
        <path key={i} d={onda(orden * 1.7 + i * 0.28, 4.5 + i * 0.6, ALTO / 2 + (i - (curvas - 1) / 2) * 5)} />
      ))}
    </svg>
  )
}

/** Borde ondulado del fondo de una sección. Abajo se le da la vuelta por CSS. */
export const Orilla = () => (
  <svg className="orilla" viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none" aria-hidden="true">
    <path d={`${onda(0.6, 6, ALTO / 2)}V${ALTO}H0Z`} />
  </svg>
)
