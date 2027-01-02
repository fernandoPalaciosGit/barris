import { leerRelieve, type Encargo } from './relieve.ts'

addEventListener('message', ({ data }: MessageEvent<Encargo>) => {
  const relieve = leerRelieve(data)
  const { piezas, interiores, fronteras, orilla, orla } = relieve
  const transfer = [interiores, fronteras, orilla, orla.datos, ...piezas.flatMap(({ posiciones, pared, indices, linde }) => [posiciones, pared, indices, linde])].map((a) => a.buffer)
  postMessage(relieve, { transfer })
})
