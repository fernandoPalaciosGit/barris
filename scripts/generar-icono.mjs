// Dibuja el icono: Mallorca con Algaida levantada, como se levanta un pueblo al tocarlo en el mapa.
//
// Salida: public/icono.svg (pestaña) y public/icono-{180,192,512}.png (móvil y vista previa al compartir).
// Los PNG llenan el cuadrado: cada móvil recorta las esquinas a su manera.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { feature, merge } from 'topojson-client'
import { topology } from 'topojson-server'
import { presimplify, simplify } from 'topojson-simplify'
import { ESCALA, LON0, MER0, mercator } from './marco.mjs'

const LADO = 512
const ZOOM = 0.45
const CENTRO = [515, 408] // de la isla, en unidades de mapa
const SUR = 790 // más allá solo queda Cabrera, que a este tamaño es una mota
const ISLOTE = 300 // superficie mínima para dibujar un trozo suelto
const AUMENTO = 2.6 // el pueblo va exagerado para que se vea a 60 píxeles
const SIERRA = ['Andratx', 'Estellencs', 'Banyalbufar', 'Puigpunyent', 'Esporles', 'Valldemossa', 'Deià', 'Sóller', 'Bunyola', 'Fornalutx', 'Escorca', 'Pollença', 'Alaró', 'Mancor de la Vall', 'Lloseta', 'Selva', 'Campanet']

const ruta = (r) => fileURLToPath(new URL(`../${r}`, import.meta.url))
const n = (v) => +v.toFixed(1)
const superficie = (r) => Math.abs(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - y * r[(i + 1) % r.length][0], 0) / 2)
const enMapa = (punto) => {
  const [x, y] = mercator(punto)
  return [(x - LON0) * ESCALA, (y - MER0) * ESCALA]
}
const enIcono = ([x, y]) => [LADO / 2 + (x - CENTRO[0]) * ZOOM, LADO / 2 + (y - CENTRO[1]) * ZOOM]

const coleccion = JSON.parse(readFileSync(ruta('scripts/limites-ideib-2021.json')))
for (const { geometry } of coleccion.features) {
  geometry.coordinates = geometry.coordinates
    .map((anillos) => anillos.map((anillo) => anillo.map(enMapa)))
    .filter(([contorno]) => contorno.every(([, y]) => y < SUR))
}
const simplificado = (minimo) => simplify(presimplify(topology({ pueblos: coleccion }, 1e5)), minimo)

/** Contorno sin esquinas: curvas que pasan por el punto medio de cada lado. */
const curva = (anillo) => {
  const puntos = anillo.slice(0, -1).map(enIcono)
  const medio = (a, b) => `${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}`
  const tramos = puntos.map((p, i) => `Q${n(p[0])} ${n(p[1])} ${medio(p, puntos[(i + 1) % puntos.length])}`)
  return `M${medio(puntos.at(-1), puntos[0])}${tramos.join('')}Z`
}
const trazo = ({ coordinates }) =>
  coordinates.filter(([contorno]) => superficie(contorno) > ISLOTE).map(([contorno]) => curva(contorno)).join('')

const isla = simplificado(150)
const pueblos = isla.objects.pueblos.geometries
const sierra = pueblos.filter(({ properties }) => SIERRA.includes(properties.NOM))
if (sierra.length !== SIERRA.length) throw new Error('Falta algún pueblo de la Serra')
const fino = simplificado(40)
const algaida = feature(fino, fino.objects.pueblos).features.find(({ properties }) => properties.NOM === 'Algaida').geometry
const [x, y] = enIcono([507, 438.5])

const dibujo = (esquina) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${LADO} ${LADO}">
<defs><path id="i" d="${trazo(merge(isla, pueblos))}"/><path id="p" d="${trazo(algaida)}"/><clipPath id="c"><use xlink:href="#i"/></clipPath></defs>
<rect width="${LADO}" height="${LADO}" rx="${esquina}" fill="#0b5468"/>
<g stroke-linejoin="round">
<use xlink:href="#i" fill="none" stroke="#1a7180" stroke-width="70"/>
<use xlink:href="#i" fill="none" stroke="#4fa9aa" stroke-width="38"/>
<use xlink:href="#i" fill="#b5c878"/>
<path clip-path="url(#c)" fill="#6f9c5c" d="${trazo(merge(isla, sierra))}"/>
<use xlink:href="#i" fill="none" stroke="#fdfdfb" stroke-width="10"/>
<g transform="translate(${n(x + 17)} ${n(y - 5)}) scale(${AUMENTO}) translate(${n(-x)} ${n(-y)})">
<use xlink:href="#p" x="5" y="10" fill="#0f2e3a" fill-opacity=".38"/>
<use xlink:href="#p" y="4" fill="#9c2917" stroke="#9c2917" stroke-width="4"/>
<use xlink:href="#p" fill="#e2492f" stroke="#fdfdfb" stroke-width="3.5"/>
</g></g></svg>
`

writeFileSync(ruta('public/icono.svg'), dibujo(112))
for (const lado of [180, 192, 512]) {
  await sharp(Buffer.from(dibujo(0)), { density: 144 }).resize(lado).flatten({ background: '#0b5468' }).png({ palette: true, quality: 95 }).toFile(ruta(`public/icono-${lado}.png`))
}
