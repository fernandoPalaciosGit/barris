// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { CERCA, encuadrar, inclinacion, llevar, paseo, proyectar, retener, sinAlejarse, suelo, vuelo, type Limites } from './camara.ts'
import { Navegador } from './Navegador.ts'
import { ISLA, MAPA } from './marco.ts'
import { montarIsla } from './piezas.ts'
import { PUEBLOS, puebloLlamado } from '../pueblos/pueblos.ts'
import { leerRelieve } from './relieve.ts'
import { centrada, enPlano, nombreEn, pisados, situar, visibles } from './rotulos.ts'
import { enPantalla, huecos, NIVELES, quererTeselas, type Nivel, type Tesela } from './teselas.ts'

const lienzo = { ancho: 390, alto: 844 }
const zona = { x0: 0, y0: 84, x1: 390, y1: 760 }
const isla = encuadrar(ISLA, lienzo, zona)
const limites: Limites = { caja: MAPA, entera: isla.d, lejos: isla.d, lienzo, zona }
const cerca = { x: 500, z: 400, d: 900 }

describe('cámara', () => {
  it('proyectar deshace suelo', () => {
    const p = { x: 77, y: 512 }
    const { x, z } = suelo(cerca, lienzo, p)
    const vuelta = proyectar(cerca, lienzo, x, 0, z)
    expect(vuelta.x).toBeCloseTo(p.x)
    expect(vuelta.y).toBeCloseTo(p.y)
  })
  it('al arrastrar y pellizcar, el sitio tocado sigue bajo el dedo', () => {
    const [antes, ahora] = [{ x: 200, y: 300 }, { x: 120, y: 420 }]
    const tocado = suelo(cerca, lienzo, antes)
    for (const d of [cerca.d, cerca.d * 0.6]) {
      const queda = suelo(llevar(cerca, lienzo, antes, ahora, d), lienzo, ahora)
      expect(queda.x).toBeCloseTo(tocado.x)
      expect(queda.z).toBeCloseTo(tocado.z)
    }
  })
  it('la isla entera cabe en la zona libre', () => {
    for (const [x, z] of [[ISLA[0], ISLA[1]], [ISLA[2], ISLA[1]], [ISLA[0], ISLA[3]], [ISLA[2], ISLA[3]]]) {
      const p = proyectar(isla, lienzo, x, 0, z)
      expect(p.x).toBeGreaterThanOrEqual(-0.5)
      expect(p.x).toBeLessThanOrEqual(390.5)
      expect(p.y).toBeGreaterThanOrEqual(84)
      expect(p.y).toBeLessThanOrEqual(760)
    }
  })
  it('se tumba al acercarse', () => {
    expect(inclinacion(300)).toBeGreaterThan(inclinacion(2500))
  })
  it('el vuelo empieza y acaba donde debe', () => {
    const { en } = vuelo(isla, cerca)
    expect(en(0)).toEqual(isla)
    expect(en(1).x).toBeCloseTo(cerca.x)
    expect(en(1).d).toBeCloseTo(cerca.d)
  })
  it('al elegir de cerca, ninguna zona aleja el mapa, y el sitio tocado queda a la vista', () => {
    const libre = { x0: 24, y0: 108, x1: 366, y1: 398 }
    for (const { caja, centro } of PUEBLOS) {
      const encuadre = encuadrar(caja, lienzo, libre)
      const [x0, z0, x1, z1] = caja
      for (const veces of [1.4, 1, 0.5, 0.2, 0]) {
        const d = Math.max(CERCA, encuadre.d * veces)
        for (const [x, z] of [centro, [x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
          // Se toca en la parte que luego tapa el panel.
          const suya = { x, z, d }
          const actual = llevar(suya, lienzo, proyectar(suya, lienzo, x, 0, z), { x: 350, y: 700 })
          const nueva = sinAlejarse(actual, encuadre, caja, { x, z }, lienzo, libre)!
          for (let t = 0; t <= 1; t += 0.25) expect(paseo(actual, nueva).en(t).d).toBeCloseTo(d)
          const p = proyectar(nueva, lienzo, x, 0, z)
          expect(p.x).toBeGreaterThan(libre.x0 - 0.01)
          expect(p.x).toBeLessThan(libre.x1 + 0.01)
          expect(p.y).toBeGreaterThan(libre.y0 - 0.01)
          expect(p.y).toBeLessThan(libre.y1 + 0.01)
        }
      }
    }
  })
  it('si la zona no cabe, el sitio tocado va al centro, sin enseñar de más por fuera de ella', () => {
    const libre = { x0: 24, y0: 108, x1: 366, y1: 398 }
    const caja: [number, number, number, number] = [300, 300, 700, 700]
    const elegir = (x: number, z: number) => sinAlejarse({ x, z, d: 200 }, encuadrar(caja, lienzo, libre), caja, { x, z }, lienzo, libre)!
    const centro = proyectar(elegir(500, 500), lienzo, 500, 0, 500)
    expect(centro.x).toBeCloseTo(195)
    expect(centro.y).toBeCloseTo(253)
    // Tocada junto a su orilla izquierda, no se centra la orilla: se llena el hueco con la zona.
    const orilla = proyectar(elegir(302, 500), lienzo, 302, 0, 500)
    expect(orilla.x).toBeGreaterThan(libre.x0)
    expect(orilla.x).toBeLessThan(150)
  })
  it('de lejos, o si no está a la vista, se vuela hasta ella', () => {
    const { caja, centro } = PUEBLOS[0]
    const encuadre = encuadrar(caja, lienzo, zona)
    const sitio = { x: centro[0], z: centro[1] }
    expect(sinAlejarse({ ...encuadre, d: encuadre.d * 2 }, encuadre, caja, sitio, lienzo, zona)).toBeNull()
    expect(sinAlejarse({ ...encuadre, x: encuadre.x + encuadre.d * 3 }, encuadre, caja, sitio, lienzo, zona)).toBeNull()
  })
  it('no deja perder la isla', () => {
    const c = retener({ x: 9000, z: -9000, d: 1 }, limites)
    const centro = suelo(c, lienzo, { x: 195, y: 422 })
    expect(centro.x).toBeCloseTo(1000)
    expect(centro.z).toBeCloseTo(0)
    expect(c.d).toBeGreaterThan(1)
  })
})

describe('gestos', () => {
  const conectado = (nav: Navegador, onToque: () => void) => {
    nav.conectar({ limites, sinMovimiento: false, onCambio: () => {}, onToque })
    return nav
  }
  const crear = () => {
    const onToque = vi.fn()
    return { onToque, nav: conectado(new Navegador(cerca, limites), onToque) }
  }
  const reposar = (nav: Navegador) => {
    let pasos = 0
    while (nav.avanzar(1 / 60) && pasos < 1000) pasos++
    return pasos
  }
  it('un dedo quieto es un toque y uno que se mueve, no', () => {
    const { nav, onToque } = crear()
    nav.baja(1, { x: 100, y: 100 }, 0)
    nav.mueve(1, { x: 104, y: 102 }, 30)
    nav.sube(1, 80)
    expect(onToque).toHaveBeenCalledTimes(1)
    expect(nav.camara).toEqual(cerca)
    nav.baja(1, { x: 100, y: 100 }, 200)
    nav.mueve(1, { x: 160, y: 100 }, 230)
    nav.sube(1, 240)
    expect(onToque).toHaveBeenCalledTimes(1)
    expect(nav.camara.x).toBeLessThan(cerca.x)
  })
  it('separar dos dedos acerca y no cuenta como toque', () => {
    const { nav, onToque } = crear()
    nav.baja(1, { x: 150, y: 400 }, 0)
    nav.baja(2, { x: 250, y: 400 }, 5)
    nav.mueve(2, { x: 350, y: 400 }, 40)
    expect(nav.camara.d).toBeCloseTo(cerca.d / 2)
    nav.sube(1, 60)
    nav.sube(2, 70)
    expect(onToque).not.toHaveBeenCalled()
  })
  it('sigue un poco al soltar en marcha, y se para', () => {
    const { nav } = crear()
    nav.baja(1, { x: 300, y: 400 }, 0)
    for (let i = 1; i <= 5; i++) nav.mueve(1, { x: 300 - i * 20, y: 400 }, i * 16)
    nav.sube(1, 84)
    const { x } = nav.camara
    expect(reposar(nav)).toBeLessThan(200)
    expect(nav.camara.x).toBeGreaterThan(x)
  })
  it('al soltar un pellizco en marcha, el zoom sigue un poco aunque los dedos no se levanten a la vez', () => {
    const { nav } = crear()
    nav.baja(1, { x: 150, y: 400 }, 0)
    nav.baja(2, { x: 250, y: 400 }, 5)
    for (let i = 1; i <= 5; i++) nav.mueve(2, { x: 250 + i * 12, y: 400 }, 5 + i * 16)
    nav.sube(2, 90)
    nav.sube(1, 110)
    const { d } = nav.camara
    reposar(nav)
    expect(nav.camara.d).toBeLessThan(d)
  })
  it('la rueda acerca poco a poco sin mover lo que hay bajo el puntero, y se para en el tope', () => {
    const { nav } = crear()
    const punto = { x: 120, y: 500 }
    const antes = suelo(cerca, lienzo, punto)
    nav.rueda(punto, -0.2)
    expect(nav.camara.d).toBe(cerca.d)
    reposar(nav)
    expect(nav.camara.d).toBeCloseTo(cerca.d * Math.exp(-0.2))
    expect(suelo(nav.camara, lienzo, punto).x).toBeCloseTo(antes.x)
    nav.rueda(punto, -9)
    reposar(nav)
    expect(nav.camara.d).toBeCloseTo(CERCA)
    nav.rueda(punto, 0.2)
    reposar(nav)
    expect(nav.camara.d).toBeGreaterThan(CERCA * 1.2)
  })
  it('vuelve sola si se tira más allá del borde', () => {
    const { nav } = crear()
    nav.baja(1, { x: 20, y: 400 }, 0)
    for (let i = 1; i <= 40; i++) nav.mueve(1, { x: 20 + i * 60, y: 400 }, i * 16)
    nav.sube(1, 1000)
    reposar(nav)
    expect(suelo(nav.camara, lienzo, { x: 195, y: 422 }).x).toBeGreaterThan(-2)
  })
})

describe('pueblos y piezas', () => {
  const { buffer, byteOffset, byteLength } = gunzipSync(readFileSync('public/mapa/piezas.bin'))
  const { formas, interiores, fronteras, orilla } = montarIsla(leerRelieve({ datos: buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer, ids: PUEBLOS.map((p) => p.id) }))
  it('están las 36 barriadas, el aeropuerto y el puerto, cada uno con su pieza', () => {
    expect(PUEBLOS).toHaveLength(38)
    expect(formas.map((f) => f.id)).toEqual(PUEBLOS.map((p) => p.id))
    for (const { malla } of formas) {
      expect(Math.max(...malla.index!.array)).toBeLessThan(malla.attributes.position.count)
    }
  })
  it('cada linde se dibuja una sola vez, y la costa aparte', () => {
    const total = formas.reduce((n, { linde }) => n + linde.attributes.instanceStart.array.length, 0)
    expect((interiores.length + fronteras.length) * 2 + orilla.length).toBe(total)
    expect(interiores.length).toBeGreaterThan(0)
    // Pere Garau no toca el mar: ninguno de sus lados es costa.
    const claves = (t: ArrayLike<number>) => Array.from({ length: t.length / 6 }, (_, i) => [0, 2, 3, 5].map((k) => t[i * 6 + k]).join())
    const enCosta = new Set(claves(orilla))
    const pereGarau = formas.find(({ id }) => id === puebloLlamado('Pere Garau')!.id)!
    expect(claves(pereGarau.linde.attributes.instanceStart.array).filter((c) => enCosta.has(c))).toEqual([])
  })
  it('ninguna pieza tiene agujeros: sus caras cubren todo el término', () => {
    for (const { id, malla } of formas) {
      const { position: p, pared } = malla.attributes
      const caras = malla.index!.array
      let area = 0
      for (let i = 0; i < caras.length; i += 3) {
        const [a, b, c] = caras.slice(i, i + 3)
        if (pared.getX(a) > -0.5) continue
        area += Math.abs((p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getX(c) - p.getX(a)) * (p.getZ(b) - p.getZ(a))) / 2
      }
      expect(area / PUEBLOS.find((q) => q.id === id)!.area, id).toBeGreaterThan(0.99)
    }
  })
})

describe('rótulos', () => {
  const ver = (camara: typeof cerca, elegido: string | null = null) =>
    visibles(situar(camara, lienzo, 1, () => 0), { d: camara.d, elegido, antes: new Set() })
  it('de lejos caben algunos y al acercarse, más', () => {
    const [lejos, junto] = [ver(isla).size, ver(cerca).size]
    expect(lejos).toBeGreaterThan(5)
    expect(junto).toBeGreaterThan(lejos)
  })
  it('de cerca salen todos los nombres', () => {
    const salen = (d: number) => visibles(enPlano(d, lienzo, () => 0), { d, elegido: null, antes: new Set() })
    expect(salen(300).size).toBeGreaterThan(30)
    // En el centro antiguo las barriadas son pequeñas y sus nombres largos: hay que acercarse más.
    expect(salen(100).size).toBe(PUEBLOS.length)
  })
  it('tocar un nombre elige su barriada, aunque la pieza sea más pequeña', () => {
    const rotulos = situar(isla, lienzo, 1, () => 0)
    const vistos = ver(isla)
    for (const r of rotulos.filter(({ id }) => vistos.has(id))) expect(nombreEn(rotulos, vistos, isla.d, null, r)).toBe(r.id)
    expect(nombreEn(rotulos, new Set(), isla.d, null, rotulos[0])).toBeNull()
  })
  it('el elegido se ve siempre', () => {
    const { id } = puebloLlamado('La Calatrava')!
    expect(ver(isla).has(id)).toBe(false)
    expect(ver(isla, id).has(id)).toBe(true)
  })
})

describe('vecinos de la pieza levantada', () => {
  const { buffer, byteOffset, byteLength } = gunzipSync(readFileSync('public/mapa/piezas.bin'))
  const { formas } = montarIsla(leerRelieve({ datos: buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer, ids: PUEBLOS.map((p) => p.id) }))
  const volumen = (id: string) => {
    const { malla } = formas.find((f) => f.id === id)!
    return { puntos: malla.attributes.position.array, caras: malla.index!.array, alto: 16 }
  }
  const mirar = (nombre: string, d: number) => {
    const { id } = puebloLlamado(nombre)!
    const camara = centrada(id, { x: 0, z: 0, d }, lienzo, { x: 195, y: 253 })
    const pisa = pisados(camara, lienzo, id, volumen(id))
    return { pisa, vistos: visibles(enPlano(d, lienzo, () => 0), { d, elegido: id, antes: new Set(), nucleos: [], pisados: pisa }) }
  }
  it('los vecinos que caerían sobre la pieza levantada no se escriben, y los de lejos ni se enteran', () => {
    const { pisa, vistos } = mirar('Son Gotleu', 420)
    expect(pisa.size).toBeGreaterThan(0)
    for (const id of pisa) expect(vistos.has(id)).toBe(false)
    expect(pisa.has(puebloLlamado('Establiments')!.id)).toBe(false)
  })
})

describe('teselas', () => {
  const sobre = (nombre: string, d: number) => {
    const [x, z] = puebloLlamado(nombre)!.centro
    const c = suelo({ x: 0, z: 0, d }, lienzo, { x: 195, y: 422 })
    return { x: x - c.x, z: z - c.z, d }
  }
  const contiene = (teselas: Tesela[], [x, z]: readonly [number, number]) =>
    teselas.some(({ nivel, c, f }) => c === Math.floor(x / NIVELES[nivel].mide) && f === Math.floor(z / NIVELES[nivel].mide))
  it('no se pide ninguna hasta acercarse, y entonces solo lo que se ve', () => {
    expect(quererTeselas(isla, lienzo, null, 80)).toEqual([])
    const vistas = quererTeselas(sobre('Pere Garau', 120), lienzo, null, 80)
    expect(contiene(vistas, puebloLlamado('Pere Garau')!.centro)).toBe(true)
    expect(contiene(vistas, puebloLlamado('Sant Jordi')!.centro)).toBe(false)
    expect(new Set(vistas.map((t) => t.ruta)).size).toBe(vistas.length)
  })
  it('de lejos solo enseña el pueblo elegido', () => {
    const { caja, centro } = puebloLlamado('Pere Garau')!
    const vistas = quererTeselas(sobre('Pere Garau', 820), lienzo, caja, 80)
    expect(contiene(vistas, centro)).toBe(true)
    expect(contiene(vistas, puebloLlamado('Sant Jordi')!.centro)).toBe(false)
  })
  it('todo lo que se ve cabe siempre en la gráfica: si no, se quitaría y pondría al arrastrar', () => {
    for (const pantalla of [lienzo, { ancho: 320, alto: 568 }, { ancho: 820, alto: 1180 }, { ancho: 1920, alto: 1080 }]) {
      const { columnas, filas } = huecos(pantalla)
      for (const d of [14, 20, 30, 45, 60, 80, 99, 140, 200, 260, 320, 420, 560, 680, 799])
        for (let x = 60; x < 1000; x += 90)
          for (let z = 60; z < 1100; z += 90) {
            const seVen = new Set((Object.keys(NIVELES) as Nivel[]).flatMap((nivel) => enPantalla({ x, z, d }, pantalla, nivel)).map((t) => t.ruta))
            expect(seVen.size).toBeLessThanOrEqual(columnas * filas)
          }
    }
  })
})
