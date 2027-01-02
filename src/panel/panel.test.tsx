import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEMAS } from '@pobles/textos'
import { diaDeSemana } from '../consulta/fechas.ts'
import { CABECERA_QUEDAN, type Aviso, type Busqueda, type Guardado } from '../consulta/protocolo.ts'
import { VACIA } from '../consulta/respuesta.ts'
import { es } from '../idiomas/es.ts'
import { TEXTOS } from '../idiomas/idiomas.ts'
import { puebloLlamado } from '../pueblos/pueblos.ts'
import { olvidarPalabra } from '../palabra.ts'
import { Brujula } from './Brujula.tsx'
import { Fechas } from './Fechas.tsx'
import { elegirTemas, mismaBusqueda, resumir } from './formulario.ts'
import { Hallazgos } from './Hallazgos.tsx'
import { Panel } from './Panel.tsx'
import { Preguntas } from './Preguntas.tsx'
import { atajos, decir, semanas, tocarDia } from './plazos.ts'
import { Secreto } from './Secreto.tsx'
import { guardarFrase, recordarFrase, useFrase } from './useFrase.ts'

// Estas dos se prueban con textos fijos, para que no dependan de los que se escriban.
vi.mock('@pobles/textos', async (original) => {
  const textos = await original<typeof import('@pobles/textos')>()
  const muestras: Record<string, string> = { 'pere-garau': '07060', 'el-rafal': '07019' }
  return { ...textos, visitasDe: (id: string) => textos.visitasDe(muestras[id] ?? id) }
})

afterEach(cleanup)

const BUSQUEDA: Busqueda = { pueblo: 'Pere Garau', desde: '2027-01-02', hasta: '2027-01-03', compania: 'En pareja', andar: 'Un paseo', temas: [TEMAS[0]], hondura: 'A fondo', idioma: 'es' }

it('un toque en la brújula basta, también con teclado o lector de pantalla', () => {
  const onToque = vi.fn()
  render(<Brujula etiqueta="Qué hacer" buscando={false} onToque={onToque} />)
  fireEvent.click(screen.getByRole('button', { name: 'Qué hacer' }))
  expect(onToque).toHaveBeenCalledTimes(1)
})

describe('hallazgos', () => {
  it('solo enlaza pueblos que existen, y nunca el propio', () => {
    const onPueblo = vi.fn()
    const texto = '## Título\nEntre [[Pere Garau]], [[Son Gotleu]] y [[Atlántida]].'
    render(<Hallazgos pueblo="Pere Garau" consulta={{ busqueda: BUSQUEDA, respuesta: { ...VACIA, texto, estado: 'lista' } }} onPueblo={onPueblo} />)
    const enlaces = screen.getAllByRole('button')
    expect(enlaces.map((e) => e.textContent)).toEqual(['Son Gotleu'])
    fireEvent.click(enlaces[0])
    expect(onPueblo).toHaveBeenCalledWith(puebloLlamado('Son Gotleu')!.id)
    expect(screen.getByText(/Atlántida/).textContent).toBe('Entre Pere Garau, Son Gotleu y Atlántida.')
  })
  it('cada cita abre su página, sin números ni lista de fuentes', () => {
    const respuesta = { ...VACIA, texto: '## Título\nUn dato.[1]', fuentes: [{ url: 'https://uno.example', titulo: 'Uno' }], estado: 'lista' as const }
    render(<Hallazgos pueblo="Pere Garau" consulta={{ busqueda: BUSQUEDA, respuesta }} onPueblo={() => {}} />)
    expect(screen.getAllByRole('link').map((e) => e.getAttribute('href'))).toEqual(['https://uno.example'])
    expect(screen.getByRole('link', { name: 'Fuente: Uno' }).textContent).toBe('↗')
    expect(screen.queryByText('Fuentes')).toBeNull()
  })
  it('un motivo que esta versión no conoce también se explica', () => {
    render(<Hallazgos pueblo="Pere Garau" consulta={{ busqueda: BUSQUEDA, respuesta: VACIA, error: 'nuevo' as 'red' }} onPueblo={() => {}} />)
    expect(screen.getByText(/Recarga la página/)).toBeTruthy()
  })
})

describe('entrada secreta', () => {
  const montar = (props: { conocida?: boolean; abierto?: boolean; fallida?: boolean } = {}) => {
    const onBuscar = vi.fn()
    render(<Secreto pueblo="Pere Garau" silueta={puebloLlamado('Pere Garau')!.silueta} peticion="En pareja, hoy." onBuscar={onBuscar} conocida={false} {...props} />)
    return onBuscar
  }
  const enviar = () => fireEvent.submit(screen.getByLabelText('La palabra es').closest('form')!)
  beforeEach(() => localStorage.clear())
  it('pide la palabra antes de buscar, y recuerda la firma', () => {
    const onBuscar = montar()
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByText('En pareja, hoy.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('La palabra es'), { target: { value: ' muestra ' } })
    fireEvent.change(screen.getByLabelText('Quién busca'), { target: { value: 'Ana ' } })
    expect(onBuscar).not.toHaveBeenCalled()
    enviar()
    expect(onBuscar).toHaveBeenCalledWith({ codigo: 'muestra', quien: 'Ana' })
    cleanup()
    const otraVez = montar({ abierto: true, conocida: true })
    expect(screen.queryByLabelText('La palabra es')).toBeNull()
    expect((screen.getByLabelText('Quién busca') as HTMLInputElement).value).toBe('Ana')
    fireEvent.submit(screen.getByRole('button', { name: 'Buscar' }).closest('form')!)
    expect(otraVez).toHaveBeenCalledWith({ quien: 'Ana' })
    localStorage.clear()
  })
  it('avisa si la palabra no era esa', () => {
    montar({ abierto: true, fallida: true })
    expect(screen.getByRole('alert').textContent).toContain('Esa no es la palabra')
  })
})

describe('formulario', () => {
  it('reconoce la misma búsqueda y la resume', () => {
    expect(mismaBusqueda(BUSQUEDA, { ...BUSQUEDA, temas: [...BUSQUEDA.temas] })).toBe(true)
    expect(mismaBusqueda(BUSQUEDA, { ...BUSQUEDA, andar: 'Casi nada' })).toBe(false)
    expect(mismaBusqueda(BUSQUEDA, { ...BUSQUEDA, idioma: 'ca' })).toBe(true)
    expect(resumir(BUSQUEDA, '2026-12-30', es)).toBe('En pareja, este fin de semana. Naturaleza escondida.')
    expect(resumir({ ...BUSQUEDA, hasta: '2027-01-05' }, '2026-12-30', TEXTOS.ca)).toMatch(/ al dt\. 5 de gen\. Natura amagada\.$/)
  })
  it('guarda uno o dos temas', () => {
    const [a, b, c] = TEMAS
    expect(elegirTemas([a], [])).toEqual([a])
    expect(elegirTemas([a, b], [a, b, c])).toEqual([b, c])
  })
  it('entiende el fin de semana desde cualquier día', () => {
    const finde = (hoy: string) => atajos(hoy)[2].plazo
    expect(finde('2026-12-30')).toEqual({ desde: '2027-01-02', hasta: '2027-01-03' }) // miércoles
    expect(finde('2027-01-02')).toEqual({ desde: '2027-01-02', hasta: '2027-01-03' }) // sábado
    expect(finde('2027-01-03')).toEqual({ desde: '2027-01-09', hasta: '2027-01-10' }) // domingo
  })
  it('elige un día o un plazo de hasta catorce días con dos toques', () => {
    const uno = tocarDia(null, '2027-01-05')
    expect(uno).toEqual({ desde: '2027-01-05', hasta: '2027-01-05' })
    expect(tocarDia('2027-01-05', '2027-01-07')).toEqual({ desde: '2027-01-05', hasta: '2027-01-07' })
    expect(tocarDia('2027-01-05', '2027-01-18').desde).toBe('2027-01-05')
    expect(tocarDia('2027-01-05', '2027-01-19').desde).toBe('2027-01-19')
    expect(tocarDia('2027-01-05', '2027-01-02').desde).toBe('2027-01-02')
    expect(decir(uno, '2026-12-30', es)).toBe('el martes 5')
  })
  it('el calendario empieza en lunes e incluye hoy', () => {
    for (const hoy of ['2026-12-27', '2026-12-28', '2026-12-30']) {
      const dias = semanas(hoy)
      expect(diaDeSemana(dias[0])).toBe(1)
      expect(dias.indexOf(hoy)).toBeLessThan(7)
      expect(dias).toContain(hoy)
    }
  })
  it('las fechas se eligen desde su pregunta', () => {
    const onPlazo = vi.fn()
    render(<Fechas hoy="2026-12-30" plazo={{ desde: '2027-01-02', hasta: '2027-01-03' }} onPlazo={onPlazo} onHecha={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cuándo Este fin de semana' }))
    fireEvent.click(screen.getByRole('button', { name: 'el martes 5' }))
    expect(onPlazo).toHaveBeenLastCalledWith({ desde: '2027-01-05', hasta: '2027-01-05' })
    fireEvent.click(screen.getByRole('button', { name: 'el jueves 7' }))
    expect(onPlazo).toHaveBeenLastCalledWith({ desde: '2027-01-05', hasta: '2027-01-07' })
    expect(screen.queryByRole('button', { name: 'el jueves 7' })).toBeNull()
  })
})

it('las preguntas dicen qué se elige y qué hay elegido', () => {
  render(<Preguntas hoy="2026-12-30" gustos={BUSQUEDA} onGustos={vi.fn()} recogidas={false} onHecha={vi.fn()} onQuitar={vi.fn()} />)
  expect(screen.getByRole('combobox', { name: /Con quién/ }).textContent).toContain('En pareja')
  expect(screen.getAllByRole('combobox')).toHaveLength(4)
  // Safari estira un dibujo sin medidas y rompe el renglón.
  for (const flecha of document.querySelectorAll('.renglon svg')) expect(flecha.getAttribute('width')).toBe('22')
})

it('al elegir una respuesta, las preguntas se recogen en etiquetas y no queda nada que pulsar', async () => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn())
  // jsdom no sabe desplazar.
  Element.prototype.scrollTo = vi.fn()
  render(<Panel id="el-rafal" lateral={false} onCerrar={vi.fn()} onPueblo={vi.fn()} onLanzar={vi.fn()} onArea={vi.fn()} />)
  const elegir = async (pregunta: RegExp, opcion: string) => {
    const pestana = screen.getByRole('combobox', { name: pregunta })
    fireEvent.click(pestana)
    const elegida = await screen.findByRole('option', { name: opcion })
    fireEvent.mouseMove(elegida)
    fireEvent.click(elegida)
  }
  fireEvent.click(await screen.findByRole('button', { name: 'Filtrar visitas' }))
  await screen.findByRole('button', { name: 'Ver 4 visitas' })
  // Lo que ya venía puesto también vale como respuesta.
  await elegir(/Con quién/, 'Con mis padres')
  expect((await screen.findByRole('status')).textContent).toBe('Para tu salida, 4 de 6 visitas')
  expect(screen.queryByRole('button', { name: /^Ver|Cambiar|Filtrar/ })).toBeNull()
  await elegir(/Con quién/, 'Con niños')
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Para tu salida, 3 de 6 visitas'))
  // Filtrar no pregunta a Claude ni vuelve a la base: lo guardado se pide una vez, al abrir el pueblo.
  expect(fetch).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }))
  await screen.findByRole('button', { name: 'Filtrar visitas' })
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('si nada coincide del todo, la lista habla sola', async () => {
  localStorage.clear()
  guardarFrase({ ...BUSQUEDA, compania: 'Con mis padres' }, '2026-12-30')
  // La muestra no tiene ninguna visita de naturaleza escondida.
  render(<Panel id="pere-garau" lateral={false} onCerrar={vi.fn()} onPueblo={vi.fn()} onLanzar={vi.fn()} onArea={vi.fn()} />)
  await waitFor(() => expect(document.querySelectorAll('.visitas article').length).toBeGreaterThan(0))
  expect(screen.queryByText(/encaja|parecido/)).toBeNull()
  expect(document.querySelectorAll('.visitas .reparo')).toHaveLength(document.querySelectorAll('.visitas article').length)
  localStorage.clear()
})

it('al final de la lectura se ve el distrito, y tocarlo lleva a él en el mapa', async () => {
  localStorage.clear()
  const onArea = vi.fn()
  render(<Panel id="santa-catalina-i-el-jonquet" lateral={false} onCerrar={vi.fn()} onPueblo={vi.fn()} onLanzar={vi.fn()} onArea={onArea} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Leer su historia' }))
  const ver = await screen.findByRole('button', { name: 'Ver el distrito en el mapa' })
  expect(screen.getByRole('heading', { name: 'Ponent' })).toBeTruthy()
  expect(document.querySelectorAll('.situa .este')).toHaveLength(1)
  expect(document.querySelectorAll('.situa .suya')).toHaveLength(9)
  fireEvent.click(ver)
  expect(onArea).toHaveBeenCalledWith('ponent')
  localStorage.clear()
})

it('una barriada por escribir lo dice, y se puede elegir qué buscar en ella', async () => {
  localStorage.clear()
  Element.prototype.scrollTo = vi.fn()
  render(<Panel id="aeroport" lateral={false} onCerrar={vi.fn()} onPueblo={vi.fn()} onLanzar={vi.fn()} onArea={vi.fn()} />)
  expect(await screen.findByText('Las visitas de Aeroport están por escribir.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Filtrar visitas' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Leer su historia' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '¿Cómo es tu salida?' }))
  expect(screen.getByRole('combobox', { name: /Naturaleza escondida/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Buscar lo escondido' }))
  expect(screen.getByLabelText('La palabra es')).toBeTruthy()
  localStorage.clear()
})

describe('lo guardado en la base', () => {
  const guardado = (id: number): Guardado => ({
    id,
    texto: `## Guardado ${id}\nUn dato.[1]\n- Dónde: Es Pou (39.6401, 3.0112)\n- Vigencia: todo el año`,
    fuentes: [{ url: 'https://uno.example', titulo: 'Uno' }],
    temas: [TEMAS[0]],
    compania: 'Con mis padres',
    andar: 'Casi nada',
  })
  const lineas = (...avisos: Aviso[]) => avisos.map((a) => JSON.stringify(a) + '\n').join('')
  const titulos = () => [...document.querySelectorAll('.visitas h3')].map((h) => h.textContent)
  const montar = () => render(<Panel id="pere-garau" lateral={false} onCerrar={vi.fn()} onPueblo={vi.fn()} onLanzar={vi.fn()} onArea={vi.fn()} />)
  beforeEach(() => {
    localStorage.clear()
    olvidarPalabra()
    Element.prototype.scrollTo = vi.fn()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('va en la misma lista, con su mapa, y lo que no cabe espera a «Ver más»', async () => {
    vi.stubGlobal('fetch', async () => Response.json(Array.from({ length: 9 }, (_, i) => guardado(i + 1))))
    montar()
    const mas = await screen.findByRole('button', { name: /^Ver \d+ más$/ })
    expect(titulos()).toHaveLength(8)
    expect(titulos()).toContain('Guardado 1')
    fireEvent.click(mas)
    expect(titulos()).toContain('Guardado 9')
    expect(screen.queryByRole('button', { name: /más$/ })).toBeNull()
    expect(document.querySelector('.en-mapa[href$="39.6401,3.0112"]')).toBeTruthy()
  })

  it('sin red, las visitas de siempre siguen', async () => {
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('Failed to fetch')))
    montar()
    await waitFor(() => expect(titulos().length).toBeGreaterThan(0))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([['si', true], ['no', false]])('con la cabecera en «%s», la búsqueda se ofrece o no existe', async (quedan, hay) => {
    vi.stubGlobal('fetch', async () => Response.json([guardado(1)], { headers: { [CABECERA_QUEDAN]: quedan } }))
    montar()
    await waitFor(() => expect(titulos()).toContain('Guardado 1'))
    expect(document.querySelector('.secreto') !== null).toBe(hay)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('una barriada vacía y sin búsquedas para hoy no enseña un botón que no lleva a nada', async () => {
    const cabecera = vi.fn(() => 'no')
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => [], headers: { get: cabecera } }))
    render(<Panel id="aeroport" lateral={false} onCerrar={vi.fn()} onPueblo={vi.fn()} onLanzar={vi.fn()} onArea={vi.fn()} />)
    expect(await screen.findByText('Las visitas de Aeroport están por escribir.')).toBeTruthy()
    await waitFor(() => expect(cabecera).toHaveBeenCalled())
    await waitFor(() => expect(document.querySelector('.pie')).toBeNull())
    expect(document.querySelector('.secreto')).toBeNull()
  })

  it('mientras se busca se puede leer la lista, y al acabar lo encontrado va delante', async () => {
    let flujo!: ReadableStreamDefaultController<Uint8Array>
    let guardados: Guardado[] = []
    vi.stubGlobal('fetch', async (url: string) =>
      url.startsWith('/api/hallazgos') ? Response.json(guardados) : new Response(new ReadableStream<Uint8Array>({ start: (c) => void (flujo = c) })),
    )
    const decir = (...avisos: Aviso[]) => flujo.enqueue(new TextEncoder().encode(lineas(...avisos)))
    montar()
    fireEvent.click(await screen.findByRole('button', { name: /Hay algo escondido/ }))
    fireEvent.change(screen.getByLabelText('La palabra es'), { target: { value: 'muestra' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Buscar' }).closest('form')!)
    fireEvent.click(await screen.findByRole('button', { name: 'Ver visitas mientras tanto' }))
    expect((await screen.findByRole('status')).textContent).toBe('Buscando en Pere Garau…')
    // No se ofrece otra búsqueda, que cortaría esta.
    expect(document.querySelector('.secreto')).toBeNull()
    expect(titulos().length).toBeGreaterThan(0)

    guardados = [guardado(1)]
    decir({ tipo: 'texto', texto: '## Guardado 1\nUn dato.\n- Vigencia: todo el año\n## Delicado\nOtro.\n- Vigencia: todo el año' }, { tipo: 'fin' })
    await waitFor(() => expect(titulos().slice(0, 2)).toEqual(['Guardado 1', 'Delicado']))
    flujo.close()
    await screen.findByText('Guardado, aún sin publicar')
    expect(screen.getAllByText('Recién encontrado')).toHaveLength(1)
    expect(titulos().filter((t) => t === 'Guardado 1')).toHaveLength(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('la ficha dice de qué va, su tema y quién la buscó', async () => {
    const texto = guardado(1).texto.replace('\nUn dato', '\n- En breve: un pozo que canta\nUn dato')
    vi.stubGlobal('fetch', async () => Response.json([{ ...guardado(1), texto, quien: 'Ana' }]))
    montar()
    const ficha = (await screen.findByText('un pozo que canta')).closest('article')!
    expect(ficha.textContent).toContain('Naturaleza escondida · Casi nada')
    expect(ficha.textContent).toContain('Lo buscó Ana')
    expect(ficha.textContent).not.toContain('En breve')
  })

  it('quitar avisa, pide la palabra y la saca de la lista', async () => {
    const enviados: unknown[] = []
    vi.stubGlobal('fetch', async (url: string, init?: { body: string }) => {
      if (url !== '/api/quitar') return Response.json([guardado(1), guardado(2)])
      enviados.push(JSON.parse(init!.body))
      return enviados.length === 1 ? Response.json({ motivo: 'codigo' }, { status: 401 }) : new Response(null, { status: 204 })
    })
    montar()
    await waitFor(() => expect(titulos()).toContain('Guardado 1'))
    const ficha = screen.getByText('Guardado 1').closest('article')!
    fireEvent.click(within(ficha).getByText('Quitar este hallazgo'))
    expect(within(ficha).getByText(/no es fidedigno/)).toBeTruthy()
    const probar = (palabra: string) => {
      const campo = within(ficha).getByLabelText('La palabra es')
      fireEvent.change(campo, { target: { value: palabra } })
      fireEvent.submit(campo.closest('form')!)
    }
    probar('otra')
    await within(ficha).findByText(/Esa no es la palabra/)
    expect(titulos()).toContain('Guardado 1')
    probar('muestra')
    await waitFor(() => expect(titulos()).not.toContain('Guardado 1'))
    expect(titulos()).toContain('Guardado 2')
    // Con la palabra ya sabida, solo avisa; y vale también para buscar.
    const otra = screen.getByText('Guardado 2').closest('article')!
    fireEvent.click(within(otra).getByText('Quitar este hallazgo'))
    expect(within(otra).queryByLabelText('La palabra es')).toBeNull()
    fireEvent.click(within(otra).getByText('Sí, quitar'))
    await waitFor(() => expect(titulos()).not.toContain('Guardado 2'))
    expect(enviados).toEqual([{ id: 1, codigo: 'otra' }, { id: 1, codigo: 'muestra' }, { id: 2, codigo: 'muestra' }])
    expect(screen.getByRole('button', { name: 'Buscar lo escondido' })).toBeTruthy()
  })
})

describe('frase recordada', () => {
  beforeEach(() => localStorage.clear())
  const frase = { compania: 'En pareja', andar: 'Casi nada', temas: [TEMAS[1], TEMAS[4]], hondura: 'A fondo' } as const
  const guardar = (desde: string, hasta: string, dia: string) => guardarFrase({ ...frase, temas: [...frase.temas], desde, hasta }, dia)
  const fechas = (hoy: string) => {
    const { desde, hasta } = recordarFrase(hoy)
    return [desde, hasta]
  }
  it('vuelve con lo que se eligió', () => {
    guardar('2027-01-05', '2027-01-07', '2026-12-30')
    expect(recordarFrase('2026-12-30')).toEqual({ ...frase, desde: '2027-01-05', hasta: '2027-01-07' })
  })
  it('un atajo se mueve con el calendario', () => {
    guardar('2026-12-31', '2026-12-31', '2026-12-30') // mañana
    expect(fechas('2027-01-04')).toEqual(['2027-01-05', '2027-01-05'])
  })
  it('los días concretos se recortan al empezar y caducan al pasar', () => {
    guardar('2027-01-05', '2027-01-07', '2026-12-30')
    expect(fechas('2027-01-06')).toEqual(['2027-01-06', '2027-01-07'])
    expect(fechas('2027-01-08')).toEqual(['2027-01-09', '2027-01-10'])
  })
  it('no ordena nada hasta que alguien la ajusta, y se puede quitar', () => {
    const { result } = renderHook(useFrase)
    expect(result.current.ajustada).toBe(false)
    act(() => result.current.cambiar({ compania: 'En pareja' }))
    expect(result.current.ajustada).toBe(true)
    expect(renderHook(useFrase).result.current.ajustada).toBe(true)
    act(() => result.current.quitar())
    expect(result.current.ajustada).toBe(false)
    expect(result.current.gustos.compania).toBe('Con mis padres')
    expect(localStorage.getItem('barris:frase')).toBeNull()
  })
  it('no se fía de lo guardado', () => {
    const inicial = recordarFrase('2026-12-30')
    for (const roto of ['{', 'null', '[]', '{"compania":"Otra","temas":["Otro"],"desde":"ayer","hasta":3}']) {
      localStorage.setItem('barris:frase', roto)
      expect(recordarFrase('2026-12-30')).toEqual(inicial)
    }
  })
})
