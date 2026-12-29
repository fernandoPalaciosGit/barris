// Encaje del mapa en la Tierra. worker/zona.ts usa los mismos números: si cambian aquí, cambian allí.
export const ANCHO = 1000
export const ALTO = 716
/** Esquina noroeste: longitud y latitud en Mercator, en grados. */
export const LON0 = 2.5604
export const MER0 = -43.270033550
/** Unidades del mapa por grado de longitud. */
export const ESCALA = 3450

export const mercator = ([lon, lat]) => [lon, (-180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))]
