import { leerRelieve, type Encargo } from './relieve.ts'

addEventListener('message', ({ data }: MessageEvent<Encargo>) => {
  const relieve = leerRelieve(data)
  const { piezas, interiores, orilla } = relieve
  const transfer = [interiores, orilla, ...piezas.flatMap(({ posiciones, pared, indices, linde }) => [posiciones, pared, indices, linde])].map((a) => a.buffer)
  postMessage(relieve, { transfer })
})
