import type { Nucleo } from './nucleos.ts'

type Lado = [x: number, z: number, y: number]

/** Lados que separan dos zonas. El borde de fuera no sale: la barriada ya lleva su contorno. */
export const entreZonas = (nucleos: Nucleo[]): [Lado, Lado][] => {
  /** De qué zona era cada lado la primera vez que salió. */
  const suyos = new Map<string, Nucleo>()
  const interiores: [Lado, Lado][] = []
  for (const [zona, a] of nucleos.flatMap((n) => n.anillos.map((anillo) => [n, anillo] as const))) {
    for (let i = 0; i < a.length; i += 3) {
      const [p, q] = [i, (i + 3) % a.length].map((n) => a.slice(n, n + 3) as Lado)
      const clave = [p.slice(0, 2).join(), q.slice(0, 2).join()].sort().join('|')
      const otra = suyos.get(clave)
      if (otra && otra !== zona) interiores.push([p, q])
      suyos.set(clave, zona)
    }
  }
  return interiores
}
