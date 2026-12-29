type Punto = [x: number, y: number]

const RAYOS = 120
/** Rayos vecinos que se promedian a cada lado: redondean las esquinas sin perder la forma. */
const VECINOS = 3
/** Una cala o un muelle estrecho no llega al centro: pellizcaría el dibujo. */
const MINIMO = 0.42

const leer = (silueta: string) => silueta.slice(1, -1).split('L').map((p) => p.split(' ').map(Number) as Punto)

/** Lo que separa un punto del borde. Cero si cae fuera. */
const holgura = ([x, y]: Punto, borde: Punto[]): number => {
  let dentro = false
  let minimo = Infinity
  let [x1, y1] = borde[borde.length - 1]
  for (const [x2, y2] of borde) {
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) dentro = !dentro
    minimo = Math.min(minimo, (x2 - x) ** 2 + (y2 - y) ** 2)
    ;[x1, y1] = [x2, y2]
  }
  return dentro ? minimo : 0
}

/** Distancia desde un punto de dentro hasta el borde en una dirección. */
const alcance = ([x, y]: Punto, borde: Punto[], angulo: number): number => {
  const [dx, dy] = [Math.cos(angulo), Math.sin(angulo)]
  let cerca = Infinity
  let [x1, y1] = borde[borde.length - 1]
  for (const [x2, y2] of borde) {
    const [ex, ey] = [x2 - x1, y2 - y1]
    const cruz = dx * ey - dy * ex
    const lejos = ((x1 - x) * ey - (y1 - y) * ex) / cruz
    const tramo = ((x1 - x) * dy - (y1 - y) * dx) / cruz
    if (lejos > 0 && tramo >= 0 && tramo <= 1) cerca = Math.min(cerca, lejos)
    ;[x1, y1] = [x2, y2]
  }
  return cerca
}

/**
 * Contorno redondeado de una barriada, con radio medio 1 y centrado en su punto más interior.
 * Visto desde ahí solo hay un borde en cada dirección, así que repetido a varios tamaños nunca
 * se cruza, tampoco en las barriadas muy cóncavas.
 */
export const contorno = (silueta: string): string => {
  const borde = leer(silueta)
  let centro: Punto = [20, 20]
  let hueco = 0
  for (let x = 1; x < 40; x += 2) {
    for (let y = 1; y < 40; y += 2) {
      const libre = holgura([x, y], borde)
      if (libre > hueco) [centro, hueco] = [[x, y], libre]
    }
  }
  const radios = Array.from({ length: RAYOS }, (_, i) => alcance(centro, borde, (i / RAYOS) * 2 * Math.PI))
  const media = radios.reduce((a, b) => a + b, 0) / RAYOS
  const puntos = radios.map((_, i) => {
    let suma = 0
    for (let j = -VECINOS; j <= VECINOS; j++) suma += radios[(i + j + RAYOS) % RAYOS]
    // La raíz recoge las puntas largas, que si no se irían de la pantalla.
    const r = Math.max(MINIMO, Math.sqrt(suma / (2 * VECINOS + 1) / media))
    const a = (i / RAYOS) * 2 * Math.PI
    return `${(r * Math.cos(a)).toFixed(3)} ${(r * Math.sin(a)).toFixed(3)}`
  })
  return `M${puntos.join('L')}Z`
}
