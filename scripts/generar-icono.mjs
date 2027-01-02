// Dibuja el icono: una manzana de casas con una levantada, como se levanta una barriada al tocarla en el mapa.
// Mismo gesto y mismo rojo que el icono de pobles, con otra figura y otro fondo para no confundirlos en el móvil.
//
// Salida: public/icono.svg (pestaña) y public/icono-{180,192,512}.png (móvil y vista previa al compartir).
// Los PNG llenan el cuadrado: cada móvil recorta las esquinas a su manera.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const LADO = 512
const FONDO = '#f2b84b'
const UNIDAD = 64
const ORIGEN = [256, 279] // centro de la manzana, a ras de suelo
const CASA = 1.6
const PISO = 0.75

// Cada color, en tres caras: tejado, fachada izquierda (al sol) y fachada derecha (en sombra).
const MAR = ['#4fa9aa', '#1a7180', '#0b5468']
const MARES = ['#f7e6bd', '#f0cf8e', '#cf9d5c']
const CAL = ['#fdfdfb', '#f3e7cf', '#d3b98d']
const ROJO = ['#ef6a4c', '#e2492f', '#9c2917']

const ruta = (r) => fileURLToPath(new URL(`../${r}`, import.meta.url))
const n = (v) => +v.toFixed(1)
/** Perspectiva isométrica: x baja a la derecha, y baja a la izquierda, z sube. */
const enIcono = ([x, y, z]) => `${n(ORIGEN[0] + (x - y) * UNIDAD * 0.866)} ${n(ORIGEN[1] + (x + y) * UNIDAD * 0.5 - z * UNIDAD)}`
const cara = (puntos, color, resto = '') => `<path d="M${puntos.map(enIcono).join('L')}Z" fill="${color}"${resto}/>`

const caja = (x, y, lado, alto, z, [tejado, izquierda, derecha]) => {
  const [X, Y, Z] = [x + lado, y + lado, z + alto]
  return [
    cara([[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]], izquierda),
    cara([[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]], derecha),
    cara([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], tejado),
  ].join('')
}

const ventanas = (x, y, alto, z, color) => {
  const [X, Y] = [x + CASA, y + CASA]
  return Array.from({ length: Math.round(alto / PISO) }, (_, piso) => z + alto - 0.62 - piso * PISO)
    .flatMap((abajo) => [0.2, 0.6].map((sitio) => {
      const [desde, hasta, arriba] = [CASA * sitio, CASA * (sitio + 0.2), abajo + 0.4]
      return cara([[x + desde, Y, abajo], [x + hasta, Y, abajo], [x + hasta, Y, arriba], [x + desde, Y, arriba]], color)
        + cara([[X, y + desde, abajo], [X, y + hasta, abajo], [X, y + hasta, arriba], [X, y + desde, arriba]], color)
    })).join('')
}

// De atrás adelante: lo último que se dibuja tapa lo anterior.
const LEJOS = -1.85
const CERCA = 0.25
const manzana = [
  caja(-2.15, -2.15, 4.3, 0.35, -0.35, MAR),
  caja(LEJOS, LEJOS, CASA, 1.6, 0, MARES),
  ...[[CERCA, LEJOS], [LEJOS, CERCA]].map(([x, y]) => caja(x, y, CASA, 1, 0, CAL) + ventanas(x, y, 1, 0, '#3d8a8c')),
  cara([[0.3, 0.4, 0], [2, 0.4, 0], [2, 2, 0], [0.3, 2, 0]], '#0f2e3a', ' fill-opacity=".35"'),
  caja(CERCA, CERCA, CASA, 1.55, 0.45, ROJO) + ventanas(CERCA, CERCA, 1.55, 0.45, '#fdf0d0'),
].join('\n')

const dibujo = (esquina) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LADO} ${LADO}">
<rect width="${LADO}" height="${LADO}" rx="${esquina}" fill="${FONDO}"/>
${manzana}
</svg>
`

writeFileSync(ruta('public/icono.svg'), dibujo(112))
for (const lado of [180, 192, 512]) {
  await sharp(Buffer.from(dibujo(0)), { density: 144 }).resize(lado).flatten({ background: FONDO }).png({ palette: true, quality: 95 }).toFile(ruta(`public/icono-${lado}.png`))
}
