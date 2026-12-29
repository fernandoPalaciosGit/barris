import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ANDARES, COMPANIAS, IDIOMAS, PRESENTACIONES, TEMAS, type Visita } from '@pobles/textos'
import { HONDURAS } from '../consulta/protocolo.ts'
import { decir } from '../panel/plazos.ts'
import { BARRIADAS } from '../pueblos/pueblos.ts'
import { useFicha } from '../visitas/useFicha.ts'
import { enPlural } from './formatos.ts'
import { deEntrada, elegirIdioma, useTextos } from './idioma.ts'
import { NOMBRES, TEXTOS } from './idiomas.ts'
import { Selector } from './Selector.tsx'

afterEach(() => {
  cleanup()
  act(() => elegirIdioma('es'))
  localStorage.clear()
  vi.restoreAllMocks()
})

it('empieza en lo elegido a mano, luego en lo que diga el móvil', () => {
  expect(deEntrada('ca', ['es-ES'])).toBe('ca')
  expect(deEntrada(null, ['eu-ES', 'ca-ES-valencia', 'es'])).toBe('ca')
  expect(deEntrada('xx', ['CA'])).toBe('ca')
  expect(deEntrada(null, [])).toBe('es')
})

it('elegir cambia los textos al momento, lo dice la página y se recuerda', async () => {
  const Muestra = () => <p>{useTextos().buscarPueblo}</p>
  render(
    <>
      <Selector oculto={false} />
      <Muestra />
    </>,
  )
  fireEvent.click(screen.getByRole('combobox', { name: 'Idioma: Castellano' }))
  const opcion = await screen.findByRole('option', { name: 'Català' })
  fireEvent.mouseMove(opcion)
  fireEvent.click(opcion)
  await waitFor(() => expect(screen.getByText('Cercar un barri')).toBeTruthy())
  expect(document.documentElement.lang).toBe('ca')
  expect(localStorage.getItem('barris:idioma')).toBe('ca')
})

it('la ficha de un pueblo llega traducida, con los datos del original', async () => {
  const { result } = renderHook(() => useFicha('07019'))
  expect(result.current.presentacion?.lema).toBe(PRESENTACIONES['07019']!.lema)
  await waitFor(() => expect(result.current.visitas).toBeInstanceOf(Array))
  const enCastellano = result.current.visitas as Visita[]
  act(() => elegirIdioma('ca'))
  // Nunca se ve el castellano mientras llega lo demás.
  expect(result.current).toMatchObject({ presentacion: null, visitas: 'cargando' })
  await waitFor(() => expect(result.current.visitas).toBeInstanceOf(Array))
  const enCatalan = result.current.visitas as Visita[]
  expect(enCatalan[0].dato).not.toBe(enCastellano[0].dato)
  expect(enCatalan.map((v) => [v.lugar, v.temas, v.fuentes])).toEqual(enCastellano.map((v) => [v.lugar, v.temas, v.fuentes]))
  expect(result.current.presentacion).toMatchObject({ idioma: 'ca', fuentes: PRESENTACIONES['07019']!.fuentes })
})

/** Todos los textos de un idioma, con las funciones ya llamadas. */
const decirTodo = (valor: unknown, ruta = ''): [string, string][] => {
  if (typeof valor === 'string') return [[ruta, valor]]
  if (typeof valor === 'object' && valor) return Object.entries(valor).flatMap(([k, v]) => decirTodo(v, `${ruta}.${k}`))
  return []
}

it.each(IDIOMAS)('%s lo dice todo', (idioma) => {
  const t = TEXTOS[idioma]
  expect(NOMBRES[idioma]).toBeTruthy()
  for (const [ruta, texto] of decirTodo(t)) expect(texto.trim(), ruta).not.toBe('')
  expect(decirTodo(t).map(([ruta]) => ruta)).toEqual(decirTodo(TEXTOS.es).map(([ruta]) => ruta))
  const opciones = [...COMPANIAS, ...ANDARES, ...TEMAS, ...HONDURAS]
  // Dos opciones con el mismo texto no se distinguirían en la lista.
  expect(new Set(opciones.map((o) => t.opciones[o])).size).toBe(opciones.length)
  expect(t.fechas.dias).toHaveLength(7)
})

it('dice las fechas como se dicen en cada lengua', () => {
  const dia = { desde: '2027-01-05', hasta: '2027-01-05' }
  const varios = { desde: '2027-01-05', hasta: '2027-01-07' }
  const dichas = IDIOMAS.map((i) => [
    decir(dia, '2026-12-30', TEXTOS[i]),
    decir(varios, '2026-12-30', TEXTOS[i]),
    TEXTOS[i].visitas.cuando(['2027-01-03', '2027-01-06'], ['2027-11-01', '2027-12-01']),
  ])
  expect(dichas).toMatchInlineSnapshot(`
    [
      [
        "el martes 5",
        "del mar 5 ene al jue 7 ene",
        "domingo y miércoles, en noviembre y diciembre",
      ],
      [
        "dimarts dia 5",
        "del dt. 5 de gen. al dj. 7 de gen.",
        "diumenge i dimecres, novembre i desembre",
      ],
      [
        "on Tuesday 5 January",
        "from Tue 5 Jan to Thu 7 Jan",
        "Sunday and Wednesday, in November and December",
      ],
      [
        "am Dienstag, 5. Januar",
        "von Di. 5. Jan. bis Do. 7. Jan.",
        "Sonntag und Mittwoch, im November und Dezember",
      ],
      [
        "tisdag 5 januari",
        "från tis 5 jan. till tors 7 jan.",
        "söndagar och onsdagar, i november och december",
      ],
      [
        "otrdien, 5. janvārī",
        "5. janv. – 7. janv.",
        "svētdienās un trešdienās, novembrī un decembrī",
      ],
    ]
  `)
})

it.each(IDIOMAS)('una barriada por escribir no falla ni enseña textos de otro sitio: %s', async (idioma) => {
  act(() => elegirIdioma(idioma))
  const porEscribir = BARRIADAS.filter(({ id }) => !PRESENTACIONES[id])
  for (const { id } of porEscribir.slice(0, 2)) {
    const { result } = renderHook(() => useFicha(id))
    await waitFor(() => expect(result.current).toMatchObject({ presentacion: null, visitas: [] }))
  }
})

it('los plurales siguen las reglas de cada lengua', () => {
  const vietas = enPlural('lv', { zero: 'vietu', one: 'vieta', other: 'vietas' })
  expect([0, 1, 2, 11, 21].map(vietas)).toEqual(['0 vietu', '1 vieta', '2 vietas', '11 vietu', '21 vieta'])
  // Sin forma propia para un caso, vale la general.
  expect(enPlural('lv', { one: 'vieta', other: 'vietas' })(0)).toBe('0 vietas')
})
