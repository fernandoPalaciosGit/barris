// Dibuja el suelo de una celda en un lienzo, al tamaño que haga falta. Sin three ni React: corre en un lector aparte
// y, al generar el mapa, en scripts/generar-teselas.mjs, para que de lejos y de cerca sea el mismo dibujo.
import { area, CASETA, IGLESIA, NAVE, puntos, tintaTejado, type Celda, type Edificio } from './celda.ts'

type Tinta = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
const METRO = 1 / 25

/** Fondo de cada uso del suelo y su trama: tipo, color, separación y tamaño en metros. */
const USOS: Record<string, [string, ['hilera' | 'arbol' | 'mata', string, number, number]?]> = {
  HSE: ['#dbd994'], HRE: ['#b9cf7c'], HOR: ['#b4cc82', ['hilera', '#93b368', 6, 1.6]], ERI: ['#cfd297'], PAS: ['#c8d391'],
  GGA: ['#a9b87c', ['mata', '#8a9f63', 12, 3]], ROQ: ['#c9c5b4'], ARE: ['#f0e3bb'], TLF: ['#cdc79a'], ARU: ['#dcd8b4'],
  AME: ['#d6d191', ['arbol', '#bcbd78', 9, 3.4]], GRS: ['#cdca88', ['arbol', '#a3ae6a', 14, 6]], AFR: ['#cbcf87', ['arbol', '#a5b56a', 9, 3.4]],
  CIT: ['#bccb7b', ['arbol', '#8fae5e', 7, 3.6]], OLI: ['#c3cb8f', ['arbol', '#a0ad7c', 11, 4]], VIN: ['#d0c481', ['hilera', '#a3a864', 5, 1.6]],
  ULL: ['#93a76b', ['mata', '#7f965d', 11, 4]], SAV: ['#93a76b', ['mata', '#7b9259', 11, 4]], PIN: ['#7fa25d', ['mata', '#709451', 11, 5]],
  BMI: ['#769a5a', ['mata', '#688c4f', 11, 5]], ALZ: ['#668b50', ['mata', '#597d46', 11, 5]], BRI: ['#7dae66', ['mata', '#6b9c59', 9, 4]],
}
export const SUELO = '#d2d39c'
const PLANAS: Record<string, string> = {
  urbano: '#e6dcc2', calzada: '#e2dac8', explanada: '#ddd3ba', pista_avion: '#c9c6ba', muelle: '#dccfae', hierba: '#b3cb80', calle_golf: '#a6c877', green: '#93bf6c',
  arena: '#f3e4b8', roca: '#cfc6ad', agua: '#5fb0b3', puente: '#efe6cf', manzana: '#f3ebd6', plaza: '#f0dfbd', cementerio: '#cfd3a8',
  parque: '#a9c97d', aparcamiento: '#d5cfc0', juegos: '#e9c99a', pista: '#c97a55', piscina: '#4fc3d0', muralla: '#dfc79c',
}
const CAMPOS: Record<string, [string, string]> = {
  tenis: ['#c8714a', '#7fae74'], padel: ['#3f7fb0', '#4f9a8a'], futbol: ['#d8c48e', '#86bd63'], basquet: ['#b9685a', '#7fae74'], otro: ['#c9b58c', '#93bf6c'],
}
/** Calzada de cada vía, de menos a más importante: color y borde. */
const VIAS: [string, string, string?][] = [
  ['bridleway', '#e2d2a2'], ['path', '#eadfb9'], ['track', '#eee2bd'], ['footway', '#f8efd8'], ['cycleway', '#dba98b'], ['steps', '#efe0c0'],
  ['service', '#dbd5c8', '#c9bfa8'], ['pedestrian', '#f4e4c4', '#dcc89f'], ['living_street', '#e6dfd0', '#cdc2aa'],
  ['residential', '#d3cec4', '#bfb49d'], ['unclassified', '#d3cec4', '#bfb49d'], ['tertiary', '#d6cfbe', '#b3a588'], ['secondary', '#e3d6b2', '#b39c6c'],
  ['primary', '#f0dda4', '#b58f4e'], ['trunk', '#f3d891', '#b08643'], ['motorway', '#f3d083', '#a87c3c'],
]
const A_PIE = new Set(['bridleway', 'path', 'track', 'footway', 'cycleway', 'steps'])
const CON_RAYAS = new Set(['tertiary', 'secondary', 'primary', 'trunk', 'motorway'])

const trazo = (cadenas: number[][], cerrado: boolean) => {
  const p = new Path2D()
  for (const c of cadenas) {
    puntos(c).forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)))
    if (cerrado) p.closePath()
  }
  return p
}
const suelta = (n: number) => ((Math.sin(n * 127.1) * 43758.5453) % 1 + 1) % 1

/** Salpica una trama dentro de lo que esté recortado, siempre en los mismos sitios del mapa. */
const tramar = (g: Tinta, [tipo, tinta, separa, mide]: NonNullable<(typeof USOS)[string][1]>, [x0, y0, x1, y1]: number[], ox: number, oy: number) => {
  const [s, r] = [separa * METRO, (mide * METRO) / 2]
  g.fillStyle = tinta
  g.beginPath()
  if (tipo === 'hilera') for (let j = Math.floor((oy + y0) / s); j * s < oy + y1; j++) g.rect(x0, j * s - oy, x1 - x0, r * 2)
  else
    for (let j = Math.floor((oy + y0) / s); j * s < oy + y1; j++)
      for (let i = Math.floor((ox + x0) / s); i * s < ox + x1; i++) {
        const [a, b] = tipo === 'mata' ? [suelta(i * 7 + j * 131), suelta(i * 57 + j * 17)] : [0.5 + (j % 2) * 0.25, 0.5]
        const [x, y, k] = [(i + a) * s - ox, (j + b) * s - oy, tipo === 'mata' ? 0.7 + a * 0.6 : 1]
        g.moveTo(x + r * k, y)
        g.arc(x, y, r * k, 0, 7)
      }
  g.fill()
}
const cajaDe = (anillo: [number, number][]) => {
  const [xs, ys] = [anillo.map((p) => p[0]), anillo.map((p) => p[1])]
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** Las líneas de juego, encajadas en el lado largo del campo. */
const rayas = (g: Tinta, tipo: string, anillo: [number, number][]) => {
  if (anillo.length < 4) return
  let [largo, giro] = [0, 0]
  anillo.forEach(([ax, ay], i) => {
    const [bx, by] = anillo[(i + 1) % anillo.length]
    const l = Math.hypot(bx - ax, by - ay)
    if (l > largo) [largo, giro] = [l, Math.atan2(by - ay, bx - ax)]
  })
  const [c, s] = [Math.cos(giro), Math.sin(giro)]
  const [x0, y0, x1, y1] = cajaDe(anillo.map(([x, y]) => [x * c + y * s, y * c - x * s]))
  const [w, h, m] = [x1 - x0, y1 - y0, METRO]
  // Un campo que no es un rectángulo no lleva rayas: caerían fuera.
  if (Math.abs(area(anillo)) < w * h * 0.88) return
  g.save()
  g.rotate(giro)
  g.translate((x0 + x1) / 2, (y0 + y1) / 2)
  g.strokeStyle = 'rgba(255,255,255,.85)'
  g.beginPath()
  const caja = (a: number, b: number) => g.rect(-a / 2, -b / 2, a, b)
  const raya = (ax: number, ay: number, bx: number, by: number) => (g.moveTo(ax, ay), g.lineTo(bx, by))
  if (tipo === 'futbol') {
    const [a, b] = [w * 0.94, h * 0.92]
    g.lineWidth = 0.25 * m
    caja(a, b)
    raya(0, -b / 2, 0, b / 2)
    g.moveTo(b * 0.14, 0)
    g.arc(0, 0, b * 0.14, 0, 7)
    for (const l of [-1, 1]) g.rect((l * a) / 2 - (l > 0 ? a * 0.155 : 0), -b * 0.3, a * 0.155, b * 0.6)
  } else if (tipo === 'basquet') {
    const [a, b] = [w * 0.92, h * 0.9]
    g.lineWidth = 0.18 * m
    caja(a, b)
    raya(0, -b / 2, 0, b / 2)
    g.moveTo(b * 0.12, 0)
    g.arc(0, 0, b * 0.12, 0, 7)
    for (const l of [-1, 1]) {
      g.moveTo((l * a) / 2, -b * 0.42)
      g.ellipse((l * a) / 2, 0, b * 0.42, b * 0.42, 0, -Math.PI / 2, Math.PI / 2, l > 0)
    }
  } else if (tipo === 'padel') {
    g.lineWidth = 0.18 * m
    raya(0, -h / 2, 0, h / 2)
    for (const l of [-1, 1]) raya(l * w * 0.35, -h / 2, l * w * 0.35, h / 2)
    raya(-w * 0.35, 0, w * 0.35, 0)
  } else if (tipo === 'tenis') {
    const [a, b] = [Math.min(w * 0.94, 23.8 * m), Math.min(h * 0.92, 11 * m)]
    g.lineWidth = 0.16 * m
    // Una pista muy grande son varias juntas.
    const cuantas = Math.max(1, Math.round(h / (17 * m)))
    for (let n = 0; n < cuantas; n++) {
      const y = ((n + 0.5) / cuantas - 0.5) * h
      g.rect(-a / 2, y - b / 2, a, b)
      for (const l of [-1, 1]) {
        raya(-a / 2, y + l * b * 0.375, a / 2, y + l * b * 0.375)
        raya(l * a * 0.27, y - b * 0.375, l * a * 0.27, y + b * 0.375)
      }
      raya(-a * 0.27, y, a * 0.27, y)
      raya(0, y - b / 2, 0, y + b / 2)
    }
  }
  g.stroke()
  g.restore()
}

/** Hacia dónde cae la sombra, en unidades por metro de altura. La luz llega del noroeste. */
const CAE = [0.42 * METRO, 0.36 * METRO]
const sombras = (g: Tinta, edificios: Edificio[]) => {
  const p = new Path2D()
  for (const [, , base, alto, , , exterior] of edificios) {
    const h = Math.min(alto / 10, 45)
    if (h < 2.5 || base > 30) continue
    const a = puntos(exterior)
    const [dx, dy] = [CAE[0] * h, CAE[1] * h]
    // El rastro de cada lado, siempre en el mismo sentido: así las partes se suman y no se restan.
    for (let i = 0; i < a.length; i++) {
      let [[ax, ay], [bx, by]] = [a[i], a[(i + 1) % a.length]]
      if ((bx - ax) * dy - (by - ay) * dx < 0) [ax, ay, bx, by] = [bx, by, ax, ay]
      p.moveTo(ax, ay)
      p.lineTo(bx, by)
      p.lineTo(bx + dx, by + dy)
      p.lineTo(ax + dx, ay + dy)
      p.closePath()
    }
  }
  g.fillStyle = 'rgba(70,72,104,.27)'
  g.fill(p)
}

const tejados = (g: Tinta, edificios: Edificio[], px: number) => {
  for (const [, , , , color, clase, ...anillos] of edificios) {
    const [r, v, b] = tintaTejado(color, clase)
    const p = trazo(anillos, true)
    const tono = (k: number) => `rgb(${[r, v, b].map((n) => Math.max(0, Math.min(255, Math.round(n * k)))).join()})`
    g.fillStyle = tono(1)
    g.fill(p, 'evenodd')
    if (px < 1.4) {
      // De lejos, un perfil oscuro separa una casa de otra.
      g.strokeStyle = tono(0.8)
      g.lineWidth = 0.7 * METRO
      g.stroke(p)
      continue
    }
    const contorno = puntos(anillos[0])
    const [x0, y0, x1, y1] = cajaDe(contorno)
    g.save()
    g.clip(p, 'evenodd')
    const teja = r - b > 58 && clase !== NAVE
    if (px > 3 && (teja || clase === NAVE) && clase !== CASETA) {
      // Hileras de teja, o chapa en las naves, paralelas al lado más largo.
      let [largo, giro] = [0, 0]
      contorno.forEach(([ax, ay], i) => {
        const [bx, by] = contorno[(i + 1) % contorno.length]
        const l = Math.hypot(bx - ax, by - ay)
        if (l > largo) [largo, giro] = [l, Math.atan2(by - ay, bx - ax)]
      })
      const [cx, cy, l] = [(x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2]
      const s = (teja ? 0.8 : 2.4) * METRO
      g.save()
      g.translate(cx, cy)
      g.rotate(giro)
      g.strokeStyle = tono(teja ? 0.9 : 0.94)
      g.lineWidth = s * 0.34
      g.beginPath()
      for (let y = -Math.ceil(l / s) * s; y < l; y += s) (g.moveTo(-l, y), g.lineTo(l, y))
      g.stroke()
      g.restore()
    }
    // El pretil: claro por arriba y con su sombra hacia dentro.
    if (clase !== CASETA) {
      g.strokeStyle = 'rgba(80,60,60,.22)'
      g.lineWidth = 2.6 * METRO
      g.stroke(p)
      g.strokeStyle = clase === IGLESIA ? '#e9d3a6' : tono(1.16)
      g.lineWidth = 1.1 * METRO
      g.stroke(p)
    }
    g.restore()
    g.strokeStyle = tono(0.62)
    g.lineWidth = 0.22 * METRO
    g.stroke(p)
  }
}

/**
 * Pinta la celda en el lienzo, cuyo origen ya es la esquina de la celda y cuya unidad ya es la del mapa.
 * `px` son píxeles por metro: decide qué detalles se ven. `esquina`, dónde está la celda en el mapa.
 */
export const dibujar = (g: Tinta, { m, l, z, e, a }: Celda, px: number, [ox, oy]: [number, number], ver: number[]) => {
  g.lineJoin = 'round'
  g.lineCap = 'round'
  /** Ancho de línea en metros, sin bajar de una parte de píxel. */
  const ancho = (metros: number, minimo = 0.6) => Math.max(metros, minimo / px) * METRO
  const dentro = ([x0, y0, x1, y1]: number[], aire = 0) => x1 > ver[0] - aire && x0 < ver[2] + aire && y1 > ver[1] - aire && y0 < ver[3] + aire

  g.fillStyle = SUELO
  g.fillRect(ver[0], ver[1], ver[2] - ver[0], ver[3] - ver[1])
  const calles = () => {
    const por = (tipo: string) => l.filter(([t]) => t === tipo)
    const visibles = VIAS.map(([tipo, tinta, borde]) => ({ tipo, tinta, borde, lineas: por(tipo) }))
    g.lineCap = 'butt'
    for (const { tipo, borde, lineas } of visibles)
      if (borde && px > 0.5) for (const [, dm, c] of lineas) {
        g.strokeStyle = borde
        g.lineWidth = ancho(dm / 10 + (tipo === 'motorway' ? 1.6 : 0.9))
        g.stroke(trazo([c], false))
      }
    g.lineCap = 'round'
    for (const { tipo, tinta, lineas } of visibles) {
      if (A_PIE.has(tipo) && px < 0.35 && tipo !== 'track') continue
      g.strokeStyle = tinta
      for (const [, dm, c] of lineas) {
        g.lineWidth = ancho(dm / 10, 0.8)
        g.stroke(trazo([c], false))
      }
      if (tipo === 'steps' && px > 1.4) {
        g.strokeStyle = '#c5ae83'
        g.lineCap = 'butt'
        g.setLineDash([0.25 * METRO, 0.45 * METRO])
        for (const [, dm, c] of lineas) (g.lineWidth = ancho(dm / 10), g.stroke(trazo([c], false)))
        g.setLineDash([])
        g.lineCap = 'round'
      }
    }
    if (px > 1.2) {
      g.strokeStyle = 'rgba(255,255,255,.95)'
      g.lineCap = 'butt'
      g.setLineDash([2.4 * METRO, 3.2 * METRO])
      g.lineWidth = ancho(0.22)
      for (const { tipo, lineas } of visibles) if (CON_RAYAS.has(tipo)) for (const [, , c] of lineas) g.stroke(trazo([c], false))
      g.setLineDash([])
      // Pasos de cebra.
      g.fillStyle = '#fffdf6'
      for (let i = 0; i < z.length; i += 4) {
        g.save()
        g.translate(z[i] / 200, z[i + 1] / 200)
        g.rotate(z[i + 2] / 100)
        const [w, franja] = [z[i + 3] / 10, 0.5]
        for (let y = -w / 2 + 0.3; y + franja <= w / 2; y += franja * 2) g.fillRect(-1.6 * METRO, y * METRO, 3.2 * METRO, franja * METRO)
        g.restore()
      }
      g.lineCap = 'round'
    }
  }


  for (const [tipo, extra, ...anillos] of m) {
    const contorno = puntos(anillos[0])
    const caja = cajaDe(contorno)
    if (!dentro(caja)) continue
    const p = trazo(anillos, true)
    if (tipo === 'uso' || tipo === 'bosque') {
      const [fondo, trama] = USOS[extra] ?? [SUELO]
      g.fillStyle = fondo
      g.fill(p, 'evenodd')
      if (trama && px > 0.3) {
        g.save()
        g.clip(p, 'evenodd')
        tramar(g, trama, [Math.max(caja[0], ver[0]), Math.max(caja[1], ver[1]), Math.min(caja[2], ver[2]), Math.min(caja[3], ver[3])], ox, oy)
        g.restore()
      }
      continue
    }
    if (tipo === 'campo') {
      const [clase, verde] = String(extra).split(':')
      g.fillStyle = CAMPOS[clase][verde ? 1 : 0]
      g.fill(p, 'evenodd')
      if (px > 0.7) rayas(g, clase, contorno)
      continue
    }
    g.fillStyle = PLANAS[tipo] ?? SUELO
    g.fill(p, 'evenodd')
    if (tipo === 'manzana' && px > 0.7) {
      // El bordillo.
      g.strokeStyle = '#c9bb9c'
      g.lineWidth = ancho(0.35)
      g.stroke(p)
    }
    if (tipo === 'plaza' && px > 2.2) {
      g.save()
      g.clip(p, 'evenodd')
      g.strokeStyle = 'rgba(190,160,110,.3)'
      g.lineWidth = 0.14 * METRO
      const s = 2.5 * METRO
      g.beginPath()
      for (let x = Math.ceil((ox + caja[0]) / s) * s - ox; x < caja[2]; x += s) (g.moveTo(x, caja[1]), g.lineTo(x, caja[3]))
      for (let y = Math.ceil((oy + caja[1]) / s) * s - oy; y < caja[3]; y += s) (g.moveTo(caja[0], y), g.lineTo(caja[2], y))
      g.stroke()
      g.restore()
    }
    if (tipo === 'piscina' && px > 0.9) {
      g.strokeStyle = '#fdf8ea'
      g.lineWidth = ancho(0.7)
      g.stroke(p)
    }
    if (tipo === 'muralla') {
      g.strokeStyle = '#a98a5e'
      g.lineWidth = ancho(0.6)
      g.stroke(p)
    }
  }
  for (const [tipo, , c] of l) {
    if (tipo === 'torrente') {
      g.strokeStyle = '#5aa9ad'
      g.lineWidth = ancho(4)
      g.stroke(trazo([c], false))
    } else if (tipo === 'muelle') {
      g.strokeStyle = '#d9c79c'
      g.lineWidth = ancho(2.4)
      g.stroke(trazo([c], false))
    } else if (tipo === 'runway' || tipo === 'taxiway') {
      g.lineCap = 'butt'
      g.strokeStyle = tipo === 'runway' ? '#a9a79f' : '#bdbab0'
      g.lineWidth = ancho(tipo === 'runway' ? 45 : 20)
      g.stroke(trazo([c], false))
      g.strokeStyle = tipo === 'runway' ? '#fffdf6' : '#e6c667'
      g.lineWidth = ancho(tipo === 'runway' ? 0.9 : 0.4, 0.5)
      if (tipo === 'runway') g.setLineDash([30 * METRO, 20 * METRO])
      g.stroke(trazo([c], false))
      g.setLineDash([])
      g.lineCap = 'round'
    }
  }
  calles()
  for (const [tipo, , c] of l) {
    if (tipo === 'tren') {
      const p = trazo([c], false)
      g.lineCap = 'butt'
      g.strokeStyle = '#cdbf9f'
      g.lineWidth = ancho(3.4)
      g.stroke(p)
      g.strokeStyle = '#6d5a43'
      g.lineWidth = ancho(2)
      g.setLineDash(px > 1.4 ? [0.3 * METRO, 0.5 * METRO] : [6 * METRO, 4 * METRO])
      g.stroke(p)
      g.setLineDash([])
      g.lineCap = 'round'
    } else if ((tipo === 'muro' || tipo === 'seto') && px > 0.7) {
      g.strokeStyle = tipo === 'seto' ? '#6f9a52' : 'rgba(150,120,80,.55)'
      g.lineWidth = ancho(tipo === 'seto' ? 1.1 : 0.4, 0.7)
      g.stroke(trazo([c], false))
    }
  }
  const casas = e.filter(([, , , , , , exterior]) => dentro(cajaDe(puntos(exterior)), 1))
  sombras(g, casas)
  // Copas: la sombra en el suelo y, encima, la mancha verde que se ve hasta que brota el árbol.
  const copas = (dx: number, k: number, tinta: string, bajo?: number) => {
    g.fillStyle = tinta
    g.beginPath()
    for (let i = 0; i < a.length; i += 6) {
      if (bajo !== undefined && a[i + 5] >> 1 !== bajo) continue
      const [x, y, r] = [a[i] / 200 + dx, a[i + 1] / 200 + dx * 0.86, (a[i + 2] / 10) * METRO * k]
      if (!dentro([x - r, y - r, x + r, y + r])) continue
      g.moveTo(x + r, y)
      g.arc(x, y, r, 0, 7)
    }
    g.fill()
  }
  copas(2.2 * METRO, 1, 'rgba(60,70,96,.26)')
  ;['#5c8a4c', '#6b9650', '#7ea257', '#93aa5f'].forEach((tinta, i) => copas(0, 1, tinta, i))
  if (px > 1.2) copas(-0.7 * METRO, 0.5, 'rgba(255,255,210,.13)')
  tejados(g, casas, px)
}
