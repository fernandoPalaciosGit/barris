import type { Opcion, Textos } from './idiomas.ts'
import { enLista, enPlural, fecha } from './formatos.ts'

const lista = enLista('en-GB')
const opciones: Record<Opcion, string> = {
  'Con mis padres': 'With my parents',
  'Con niños': 'With children',
  'En pareja': 'As a couple',
  'A mi aire': 'On my own',
  'Casi nada': 'Hardly any',
  'Un paseo': 'A stroll',
  'Media jornada': 'Half a day',
  'Naturaleza escondida': 'Hidden nature',
  'Raíces y linajes': 'Roots and lineages',
  'Oficios y piedra': 'Trades and stone',
  'Leyendas y lugares con nombre': 'Legends and named places',
  'Mercado y mesa': 'Market and table',
  'Fiesta y tradición': 'Festivals and traditions',
  'Una curiosidad': 'A curious fact',
  'Con su historia': 'With its story',
  'A fondo': 'In depth',
}
const minuscula = (o: Opcion) => opciones[o].toLowerCase()
const places = enPlural('en-GB', { one: 'place', other: 'places' })

/** British English, plain. */
export const en: Textos = {
  idioma: 'Language',
  cerrar: 'Close',
  fuente: (titulo) => `Source: ${titulo}`,

  /** La pegatina de la esquina. */
  compartir: {
    compartir: 'Share the app',
    volver: 'Stick the app back down',
    cerrar: 'Close',
    titulo: 'Show it',
    guia: 'They can point their camera at it',
    enviar: 'Send it to someone',
    copiada: 'Link copied',
    fallo: 'It couldn’t be sent. Show the code instead.',
  },
  mensaje: 'Explore Palma in relief, one neighbourhood at a time.',

  buscarPueblo: 'Find a neighbourhood',
  ningunPueblo: 'No neighbourhood has that name.',
  creditos:
    'Neighbourhoods: our own grouping of the statistical areas of Ajuntament de Palma (IMI, 2018). Streets, blocks and shading: work derived from BTIB 2021 and the LIDAR model, CC BY icgib.org. Buildings, paths, parks and street names: © OpenStreetMap contributors and others, via Overture Maps, ODbL. Trees and roof colours: measured on the PNOA 2024 orthophoto, CC BY 4.0 scne.es. EU-DEM relief: Copernicus data funded by the European Union. Windows and façade colours are invented. Districts: Ajuntament de Palma (BOIB, 21-11-2015).',

  mapa: {
    pueblos: 'Neighbourhoods of Palma',
    nucleos: (pueblo) => `Areas of ${pueblo}`,
    sinRelieve: 'The map has not loaded. Meanwhile, here are the neighbourhoods.',
    sinGrafica: 'This browser cannot draw the map. Here are the neighbourhoods.',
  },

  ubicacion: {
    encender: 'See where I am',
    apagar: 'Stop showing where I am',
    centrar: 'Back to where I am',
    despertar: 'Find me again',
    dormida: 'Resting to save battery. Tap the button and I’ll find you.',
    buscando: 'Finding you…',
    en: (barrio) => `You are in ${barrio}`,
    aqui: 'You are here',
    margen: (metros) => `give or take ${metros} m`,
    denegada: 'Your phone is not sharing where you are. Allow location for barris in the settings and tap again.',
    sinSenal: 'No signal. Try outdoors.',
    fuera: 'Right now you are outside this map.',
  },

  areas: {
    lista: 'Districts of Palma',
    clase: 'District',
    enMapa: 'See the district on the map',
  },

  leyendas: {
    figuras: 'Figures in the sea',
    clases: { leyenda: 'Legend', historia: 'History', dicho: 'What people say' },
  },

  fallos: {
    roto: 'Something went wrong and barris cannot carry on.',
    recargar: 'Reload',
    versionNueva: 'There is a new version of barris. Reload the page to carry on.',
    reintentar: 'Try again',
  },

  panel: {
    leer: 'Read its story',
    cerrarHistoria: 'Close the story',
    queHacer: (pueblo) => `What to do in ${pueblo}`,
    verEncontrado: 'See what was found',
    buscarEscondido: 'Look for what is hidden',
    filtrar: 'Filter places',
    ver: 'See places',
    verMientras: 'See visits meanwhile',
    verTantas: (n) => `See ${places(n)}`,
    paraTuSalida: (n, total) => `For your outing, ${n} of ${places(total)}`,
    quitar: 'Clear',
    quitarFiltros: 'Clear filters',
  },

  preguntas: {
    titulo: 'What kind of outing is it?',
    compania: 'Who with',
    fechas: 'When',
    temas: 'Themes, one or two',
    andar: 'Walking',
    hondura: 'Story',
  },
  opciones,
  y: 'and',

  fechas: {
    titulo: 'Dates',
    dias: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
    atajos: {
      hoy: 'today',
      manana: 'tomorrow',
      finde: 'this weekend',
      findeQueViene: 'next weekend',
      semana: 'in the next seven days',
    },
    dia: (dia) => `on ${fecha('en-GB', dia, { weekday: 'long', day: 'numeric', month: 'long' })}`,
    plazo: (desde, hasta) => {
      const corto = (dia: string) => fecha('en-GB', dia, { weekday: 'short', day: 'numeric', month: 'short' })
      return `from ${corto(desde)} to ${corto(hasta)}`
    },
    mesCorto: (dia) => fecha('en-GB', dia, { month: 'short' }),
    primerDia: 'Or tap the first day on the calendar.',
    ultimoDia: 'Tap the last day, or the same one if it is just one.',
  },

  visitas: {
    noLlegan: 'The places could not be loaded. Check your connection.',
    sinTraducir: 'The translation has not loaded. Meanwhile, this is in Spanish.',
    porEscribir: (pueblo) => `The places to visit in ${pueblo} are still to be written up.`,
    tambien: (pueblo) => `Also in ${pueblo}`,
    masDetalle: 'Its story and how to get there',
    verMas: (n) => `See ${n} more`,
    recienEncontrado: 'Just found',
    sinPublicar: 'Saved, not published yet',
    loBusco: (quien) => `Found by ${quien}`,
    abrirMapa: 'Open in maps',
    todoElAno: 'All year',
    cuando: (dias, meses) =>
      [
        dias && lista(dias.map((d) => fecha('en-GB', d, { weekday: 'long' }))),
        meses && `in ${lista(meses.map((m) => fecha('en-GB', m, { month: 'long' })))}`,
      ]
        .filter(Boolean)
        .join(', '),
    otrasFechas: (cuando) => `Only ${cuando}`,
    masAndar: (andar) => `More walking: ${minuscula(andar)}`,
    mejorCon: (companias) => `Best ${lista(companias.map(minuscula))}`,
    otroTema: (temas) => `Theme: ${temas.map(minuscula).join(' · ')}`,
  },

  datos: {
    Dónde: 'Where',
    Andar: 'Walking',
    Vigencia: 'Season',
    Cuándo: 'When',
    Certeza: 'Certainty',
    'Antes de ir': 'Before you go',
    'Para contar': 'To share',
  },

  quitar: {
    quitar: 'Remove this find',
    seguro: 'Remove it for everyone?',
    aviso: 'Only do this if you know it is not reliable or should not be seen. It disappears from every phone and will not be suggested again.',
    si: 'Yes, remove',
    cancelar: 'Cancel',
    fallo: 'It could not be removed. Check your connection and try again.',
  },

  busqueda: {
    nombre: 'Family search',
    palabra: 'The word is',
    escondido: (pueblo) => `What is hidden in ${pueblo}`,
    noEsLaPalabra: 'That is not the word. Try again.',
    buscar: 'Search',
    hastaAqui: 'That is as far as the stories go.',
    hayAlgo: (pueblo) => `Something is hidden in ${pueblo}`,
    yaLaSabes: 'You already know the word. Tap to look for it.',
    seAbreCon: 'It opens with a word only the family knows.',
    quien: 'Who is searching',
    quienNota: 'If you add a name, anyone can see it on the page.',
    buscandoEn: (pueblo) => `Searching in ${pueblo}…`,
    mientrasTanto: 'It takes a minute or two. You can read other visits or close this panel: whatever turns up will be added to the list. If you leave the app, it will still be here when you come back.',
    verComoVa: 'See how it’s going',
    toponimos: 'Place names',
    especies: 'Species',
  },
  avisos: {
    'sin-configurar': 'The search is not connected yet. The API key is missing on the server.',
    'sin-base': 'The notebook of finds is not answering, and without it there is no search. Try later.',
    tope: 'The whole family’s searches are used up for today. There will be more tomorrow.',
    limite: 'Too many searches in a row. Wait a minute and try again.',
    peticion: 'This search is not valid. Reload the page and try again.',
    red: 'There is no connection to the search. Check your network and try again.',
    servicio: 'The search is not answering right now. It is not your network. Try later.',
    cuenta: 'The search is on hold: the Claude key or balance needs checking. Repeating it will not help.',
    rechazo: 'The search declined to answer this one. Try another theme.',
    corte: 'The search was cut off before it finished. Try again.',
  },
  avisoDesconocido: 'The search could not be done. Reload the page and try again.',

  sinConexion: {
    usar: 'Use offline',
    listo: 'Ready offline',
    guardando: (porciento) => `Saving, ${porciento}%`,
    porciento: (n) => `${n}%`,
    notas: {
      'sin-copia': 'Save the map and all the neighbourhoods to open them without a connection. Best on wifi.',
      bajando: 'Saving. Leave barris open until it finishes.',
      lista: 'The map, the stories and the places open without a connection. The search does need one.',
      'hay-nueva': 'There is a new version of the map, best on wifi. Meanwhile, the saved one works.',
      fallo: 'It did not finish. Check the connection and the space on your phone: it will carry on from where it was.',
    },
    guardar: 'Save on this phone',
    ponerAlDia: 'Update',
    seguir: 'Carry on saving',
    enSafari: 'First tap Share and “Add to Home Screen”. Open barris from that icon and tap this plane again.',
    borrar: 'Delete from this phone',
    seguro: 'Delete from this phone?',
    alBorrar: 'Without a connection, barris will stop opening. With one, you can save it again.',
    siBorrar: 'Yes, delete',
    cancelar: 'Cancel',
  },
}
