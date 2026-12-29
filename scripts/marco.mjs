// Encaje del mapa en la Tierra. worker/zona.ts usa los mismos números: si cambian aquí, cambian allí.
export const ANCHO = 1000
export const ALTO = 923
/** Esquina noroeste: longitud y latitud en Mercator, en grados. */
export const LON0 = 2.303657654
export const MER0 = -43.660919313
/** Unidades del mapa por grado de longitud. */
export const ESCALA = 851.913998631

export const mercator = ([lon, lat]) => [lon, (-180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))]
