import { TEXTOS_LEYENDAS } from '@pobles/textos/leyendas'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { encuadrar, grano, MAR_ADENTRO, proyectar, suelo } from '../mapa/camara.ts'
import { ANCHO, ISLA } from '../mapa/marco.ts'
import { Gesto, pararRosa, type TipoGesto } from './gestos.ts'
import { aLaVista, escalaFigura, leerHalladas, LEYENDAS, sitioRoqueta } from './leyendas.ts'

it('hay una figura para cada leyenda', () => {
  expect(LEYENDAS.map(({ id }) => id).sort()).toEqual(Object.keys(TEXTOS_LEYENDAS.es.leyendas).sort())
})

describe('las que hay en el mar', () => {
  const ids = (halladas: string[]) => aLaVista(halladas).map(({ id }) => id)
  it('se empieza con dos', () => expect(ids([])).toEqual(['vapor', 'dragon']))
  it('con cada una que se descubre asoma otra, y las descubiertas se quedan', () => {
    const halladas: string[] = []
    for (const [i, { id }] of LEYENDAS.entries()) {
      halladas.push(id)
      expect(ids(halladas)).toHaveLength(Math.min(LEYENDAS.length, i + 3))
      expect(ids(halladas)).toEqual(expect.arrayContaining(halladas))
    }
  })
  it('lo descubierto antes del cambio sigue valiendo', () => {
    expect(leerHalladas('{"halladas":["rosa"],"ultimas":["capa"]}')).toEqual(['rosa'])
    expect(ids(['rosa'])).toEqual(['vapor', 'dragon', 'rosa'])
  })
  it('lo que no se entiende vale por nada', () => {
    for (const roto of [null, '', '{', '{"halladas":3}', 'null']) expect(leerHalladas(roto)).toEqual([])
  })
})

describe('sobre el mar', async () => {
  // La tierra de alrededor, que cubre 1200 unidades más que el mapa por cada lado.
  const [lado, margen] = [850, 1200]
  const alfa = await sharp('public/mapa/entorno.webp').extractChannel('alpha').resize(lado, lado).raw().toBuffer()
  const casilla = (n: number) => Math.floor(((n + margen) * lado) / (ANCHO + margen * 2))
  const hayTierra = ({ x, z }: { x: number; z: number }) => {
    const [i, j] = [casilla(x), casilla(z)]
    return i >= 0 && j >= 0 && i < lado && j < lado && alfa[j * lado + i] > 40
  }
  /** Lo que pisa tierra de un recuadro de la pantalla. */
  const pisa = (camara: Parameters<typeof suelo>[0], lienzo: Parameters<typeof suelo>[1], [x0, y0, x1, y1]: number[]) => {
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) if (hayTierra(suelo(camara, lienzo, { x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * j) / 8 }))) return true
    return false
  }

  it('la bahía es mar y la sierra es tierra', () => {
    expect(hayTierra({ x: 350, z: 720 })).toBe(false)
    expect(hayTierra({ x: 640, z: -330 })).toBe(true)
  })
  it.each([[393, 852], [375, 667], [430, 932], [768, 1024], [1280, 800], [1920, 950], [852, 393]])('a %i × %i ninguna figura ni «sa Roqueta» pisan tierra', (ancho, alto) => {
    const lienzo = { ancho, alto }
    const vista = encuadrar(ISLA, lienzo, { x0: 0, y0: 84, x1: ancho, y1: alto - 24 })
    const entera = vista.d * 1.05
    for (const k of [0.65, 1, 1.4, 1.9]) {
      const camara = { ...vista, d: entera * k }
      const talla = escalaFigura(ANCHO / grano(entera, lienzo), k)
      for (const l of LEYENDAS) {
        const [x, z] = ancho > alto ? l.tumbada : l.dePie
        const p = proyectar(camara, lienzo, x, 0, z)
        const [w, h] = [(l.ancho * talla) / 2, (l.ancho * talla) / 2.4]
        expect(pisa(camara, lienzo, [p.x - w, p.y - h, p.x + w, p.y + h]), `${l.id} a ${k}`).toBe(false)
      }
    }
    const camara = { ...vista, d: entera * MAR_ADENTRO }
    const [x, z] = sitioRoqueta(lienzo)
    const p = proyectar(camara, lienzo, x, 0, z)
    // Lo que mide el texto, según mar.css.
    const [w, h] = ancho <= alto ? [92, 190] : alto <= 500 ? [85, 110] : [120, 140]
    expect(pisa(camara, lienzo, [p.x - w, p.y, p.x + w, p.y + h]), 'sa Roqueta').toBe(false)
  })
})

describe('tamaño', () => {
  it('encogen al alejarse, menos que el mapa', () => {
    const [cerca, lejos] = [escalaFigura(370, 1), escalaFigura(370, 2)]
    expect(lejos).toBeLessThan(cerca)
    expect(lejos).toBeGreaterThan(cerca / 2)
  })
  it('nunca pasan de su tamaño completo', () => expect(escalaFigura(2000, 0.3)).toBe(1))
})

describe('gestos', () => {
  const [inicio, centro] = [{ x: 100, y: 60 }, { x: 100, y: 100 }]
  const crear = (tipo: TipoGesto) => new Gesto(tipo, inicio, centro, { x: 0, y: -1 })
  const a = (x: number, y: number) => ({ x: inicio.x + x, y: inicio.y + y })

  it('un toque basta en todas', () => {
    for (const tipo of ['tocar', 'empujar', 'esperar', 'tensar', 'girar', 'frotar'] as const) expect(crear(tipo).sube(), tipo).toBe('hecho')
  })
  it('arrastrar sobre una que no se arrastra mueve el mapa', () => {
    for (const tipo of ['tocar', 'esperar'] as const) {
      const g = crear(tipo)
      expect(g.mueve(a(4, 0))).toBe('sigue')
      expect(g.mueve(a(14, 0))).toBe('suelta')
    }
  })
  it('se empuja hacia su destino, y al revés se mueve el mapa', () => {
    const bien = crear('empujar')
    expect(bien.mueve(a(5, -30))).toBe('sigue')
    expect(bien.mueve(a(5, -60))).toBe('hecho')
    expect(crear('empujar').mueve(a(0, 30))).toBe('suelta')
  })
  it('se tensa y sale al soltar', () => {
    const g = crear('tensar')
    expect(g.mueve(a(30, 20))).toBe('sigue')
    expect(g.sube()).toBe('hecho')
  })
  it('se frota de un lado a otro', () => {
    const g = crear('frotar')
    const pasos = [30, -30, 30, -30, 30].map((x) => g.mueve(a(x, 3)))
    expect(pasos.at(-1)).toBe('hecho')
    expect(pasos[0]).toBe('sigue')
  })
  it('se gira alrededor del centro, también al pasar de medio giro a menos medio', () => {
    const g = crear('girar')
    for (let i = 1; i <= 30; i++) {
      const r = (i * 10 * Math.PI) / 180
      g.mueve({ x: centro.x + 40 * Math.sin(r), y: centro.y - 40 * Math.cos(r) })
    }
    expect(g.giro).toBeCloseTo(300)
    expect(g.sube()).toBe('hecho')
  })
  it('empezar a girar justo en el centro no cuenta como media vuelta', () => {
    const g = new Gesto('girar', centro, { x: centro.x + 1, y: centro.y })
    g.mueve({ x: centro.x - 30, y: centro.y })
    expect(g.giro).toBe(0)
  })
  it('la rosa se para señalando el viento que dice', () => {
    for (const giro of [40, -40, 500, -500])
      for (const azar of [0, 0.3, 0.6, 0.99]) {
        const { viento, grados } = pararRosa(giro, () => azar)
        expect((((grados / 45) % 8) + 8) % 8).toBe(viento)
        expect(Math.sign(grados - giro)).toBe(Math.sign(giro))
      }
  })
})
