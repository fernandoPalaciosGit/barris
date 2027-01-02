import type { Motivo } from '../consulta/avisos.ts'
import type { Opcion } from './idiomas.ts'
import { enLista, enPlural, fecha } from './formatos.ts'

const lista = enLista('es-ES')
const visitas = enPlural('es-ES', { one: 'visita', other: 'visitas' })
const minuscula = (o: Opcion) => o.toLowerCase()
const opciones: Record<Opcion, string> = {
  'Con mis padres': 'Con mis padres',
  'Con niños': 'Con niños',
  'En pareja': 'En pareja',
  'A mi aire': 'A mi aire',
  'Casi nada': 'Casi nada',
  'Un paseo': 'Un paseo',
  'Media jornada': 'Media jornada',
  'Naturaleza escondida': 'Naturaleza escondida',
  'Raíces y linajes': 'Raíces y linajes',
  'Oficios y piedra': 'Oficios y piedra',
  'Leyendas y lugares con nombre': 'Leyendas y lugares con nombre',
  'Mercado y mesa': 'Mercado y mesa',
  'Fiesta y tradición': 'Fiesta y tradición',
  'Una curiosidad': 'Una curiosidad',
  'Con su historia': 'Con su historia',
  'A fondo': 'A fondo',
}
const avisos: Record<Exclude<Motivo, 'codigo'>, string> = {
  'sin-configurar': 'La búsqueda aún no está conectada. Falta poner la clave de la API en el servidor.',
  'sin-base': 'El cuaderno de hallazgos no responde, y sin él no se puede buscar. Prueba más tarde.',
  tope: 'Por hoy se han acabado las búsquedas de toda la familia. Mañana habrá más.',
  limite: 'Demasiadas búsquedas seguidas. Espera un minuto y vuelve a probar.',
  peticion: 'Esta búsqueda no es válida. Recarga la página y vuelve a probar.',
  red: 'No hay conexión con el buscador. Comprueba tu red y vuelve a probar.',
  servicio: 'El buscador no responde ahora mismo. No es cosa de tu red. Prueba más tarde.',
  cuenta: 'La búsqueda está parada: hay que revisar la clave o el saldo de Claude. Repetirla no servirá.',
  rechazo: 'El buscador no ha querido contestar a esta búsqueda. Prueba con otro tema.',
  corte: 'La búsqueda se ha cortado antes de terminar. Vuelve a probar.',
}

/** Lo que dice la app. Las traducciones tienen que traer las mismas claves, o no compila. */
export const es = {
  idioma: 'Idioma',
  cerrar: 'Cerrar',
  fuente: (titulo: string) => `Fuente: ${titulo}`,

  /** La pegatina de la esquina. */
  compartir: {
    compartir: 'Compartir la app',
    volver: 'Volver a pegar la app',
    cerrar: 'Cerrar',
    titulo: 'Enséñala',
    guia: 'Que apunten con la cámara',
    enviar: 'Enviarla a alguien',
    copiada: 'Enlace copiado',
    fallo: 'No se ha podido enviar. Enseña el código.',
  },
  mensaje: 'Recorre Palma en relieve, barrio a barrio.',

  buscarPueblo: 'Buscar un barrio',
  ningunPueblo: 'Ningún barrio se llama así.',
  creditos:
    'Barriadas: elaboración propia con las zonas estadísticas del Ajuntament de Palma (IMI, 2018). Calles, manzanas y sombras: obra derivada de BTIB 2021 y del modelo LIDAR, CC BY icgib.org. Edificios, caminos, parques y nombres de las calles: © colaboradores de OpenStreetMap y otros, a través de Overture Maps, ODbL. Árboles y color de los tejados: medidos en la ortofoto PNOA 2024, CC BY 4.0 scne.es. Relieve EU-DEM: datos de Copernicus financiados por la Unión Europea. Ventanas y colores de fachada, inventados. Distritos: Ajuntament de Palma (BOIB, 21-11-2015).',

  mapa: {
    pueblos: 'Barrios de Palma',
    nucleos: (pueblo: string) => `Zonas de ${pueblo}`,
    sinRelieve: 'El mapa no ha llegado. Mientras, aquí están los barrios.',
    sinGrafica: 'Este navegador no puede dibujar el mapa. Aquí están los barrios.',
  },

  ubicacion: {
    encender: 'Ver dónde estoy',
    apagar: 'Dejar de ver dónde estoy',
    centrar: 'Volver a donde estoy',
    despertar: 'Volver a buscarme',
    dormida: 'Descanso para no gastar batería. Toca el botón y te busco.',
    buscando: 'Buscándote…',
    en: (barrio: string) => `Estás en ${barrio}`,
    aqui: 'Estás aquí',
    margen: (metros: number) => `con un margen de ${metros} m`,
    denegada: 'El móvil no deja ver dónde estás. Permite la ubicación para barris en los ajustes y vuelve a tocar.',
    sinSenal: 'No llega la señal. Prueba al aire libre.',
    fuera: 'Ahora mismo estás fuera de este mapa.',
  },

  areas: {
    lista: 'Distritos de Palma',
    clase: 'Distrito',
    enMapa: 'Ver el distrito en el mapa',
  },

  leyendas: {
    figuras: 'Figuras en el mar',
    clases: { leyenda: 'Leyenda', historia: 'Historia', dicho: 'Lo que se dice' },
  },

  fallos: {
    roto: 'Algo ha fallado y barris no puede seguir.',
    recargar: 'Recargar',
    versionNueva: 'Hay una versión nueva de barris. Recarga la página para seguir.',
    reintentar: 'Volver a probar',
  },

  panel: {
    leer: 'Leer su historia',
    cerrarHistoria: 'Cerrar la historia',
    queHacer: (pueblo: string) => `Qué hacer en ${pueblo}`,
    verEncontrado: 'Ver lo encontrado',
    buscarEscondido: 'Buscar lo escondido',
    filtrar: 'Filtrar visitas',
    ver: 'Ver visitas',
    /** Mientras se busca. */
    verMientras: 'Ver visitas mientras tanto',
    verTantas: (n: number) => `Ver ${visitas(n)}`,
    /** Solo lo oyen los lectores de pantalla. */
    paraTuSalida: (n: number, total: number) => `Para tu salida, ${n} de ${visitas(total)}`,
    quitar: 'Quitar',
    quitarFiltros: 'Quitar filtros',
  },

  preguntas: {
    titulo: '¿Cómo es tu salida?',
    compania: 'Con quién',
    fechas: 'Cuándo',
    temas: 'Temas, uno o dos',
    andar: 'Andar',
    hondura: 'Historia',
  },
  opciones,
  /** Une los dos temas elegidos. */
  y: 'y',

  fechas: {
    titulo: 'Fechas',
    /** De lunes a domingo. */
    dias: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
    atajos: {
      hoy: 'hoy',
      manana: 'mañana',
      finde: 'este fin de semana',
      findeQueViene: 'el fin de semana que viene',
      semana: 'en los próximos siete días',
    },
    dia: (dia: string) => `el ${fecha('es-ES', dia, { weekday: 'long', day: 'numeric' })}`,
    plazo: (desde: string, hasta: string) => {
      const corto = (dia: string) => fecha('es-ES', dia, { weekday: 'short', day: 'numeric', month: 'short' })
      return `del ${corto(desde)} al ${corto(hasta)}`
    },
    mesCorto: (dia: string) => fecha('es-ES', dia, { month: 'short' }),
    primerDia: 'O toca el primer día en el calendario.',
    ultimoDia: 'Toca el último día, o el mismo si es solo uno.',
  },

  visitas: {
    noLlegan: 'No se han podido cargar las visitas. Comprueba tu red.',
    sinTraducir: 'No ha llegado la traducción. Mientras, está en castellano.',
    porEscribir: (pueblo: string) => `Las visitas de ${pueblo} están por escribir.`,
    tambien: (pueblo: string) => `También en ${pueblo}`,
    masDetalle: 'Su historia y cómo ir',
    verMas: (n: number) => `Ver ${n} más`,
    recienEncontrado: 'Recién encontrado',
    sinPublicar: 'Guardado, aún sin publicar',
    loBusco: (quien: string) => `Lo buscó ${quien}`,
    abrirMapa: 'Abrir en el mapa',
    todoElAno: 'Todo el año',
    /** `dias` y `meses` son fechas cualesquiera que caen en ellos. */
    cuando: (dias?: string[], meses?: string[]) =>
      [
        dias && lista(dias.map((d) => fecha('es-ES', d, { weekday: 'long' }))),
        meses && `en ${lista(meses.map((m) => fecha('es-ES', m, { month: 'long' })))}`,
      ]
        .filter(Boolean)
        .join(', '),
    otrasFechas: (cuando: string) => `Solo ${cuando}`,
    masAndar: (andar: Opcion) => `Se anda más: ${minuscula(andar)}`,
    mejorCon: (companias: Opcion[]) => `Mejor ${lista(companias.map(minuscula))}`,
    otroTema: (temas: Opcion[]) => `Tema: ${temas.map(minuscula).join(' · ')}`,
  },

  /** Etiquetas de los datos de una visita y de un hallazgo. Claude las escribe siempre en castellano. */
  datos: {
    Dónde: 'Dónde',
    Andar: 'Andar',
    Vigencia: 'Vigencia',
    Cuándo: 'Cuándo',
    Certeza: 'Certeza',
    'Antes de ir': 'Antes de ir',
    'Para contar': 'Para contar',
  },

  quitar: {
    quitar: 'Quitar este hallazgo',
    seguro: '¿Quitarlo para todos?',
    aviso: 'Hazlo solo si sabes que no es fidedigno o que no debería verse. Desaparece de todos los móviles y no se volverá a proponer.',
    si: 'Sí, quitar',
    cancelar: 'Cancelar',
    fallo: 'No se ha podido quitar. Comprueba tu red y vuelve a probar.',
  },

  busqueda: {
    nombre: 'Búsqueda de la familia',
    palabra: 'La palabra es',
    escondido: (pueblo: string) => `Lo escondido en ${pueblo}`,
    noEsLaPalabra: 'Esa no es la palabra. Prueba otra vez.',
    buscar: 'Buscar',
    hastaAqui: 'Hasta aquí, lo que se cuenta.',
    hayAlgo: (pueblo: string) => `Hay algo escondido en ${pueblo}`,
    yaLaSabes: 'Ya sabes la palabra. Toca para buscarlo.',
    seAbreCon: 'Se abre con una palabra que solo sabe la familia.',
    quien: 'Quién busca',
    quienNota: 'Si pones un nombre, lo verá cualquiera en la ficha.',
    buscandoEn: (pueblo: string) => `Buscando en ${pueblo}…`,
    mientrasTanto: 'Tarda uno o dos minutos. Puedes leer otras visitas o cerrar este panel: lo que salga se añadirá a la lista. Si sales de la app, al volver seguirá aquí.',
    verComoVa: 'Ver cómo va',
    toponimos: 'Nombres de lugar',
    especies: 'Especies',
  },
  avisos,
  /** Una pestaña abierta desde antes de publicar puede recibir motivos que aún no conoce. */
  avisoDesconocido: 'La búsqueda no ha podido hacerse. Recarga la página y vuelve a probar.',

  sinConexion: {
    usar: 'Usar sin conexión',
    listo: 'Listo sin conexión',
    guardando: (porciento: number) => `Guardando, ${porciento} %`,
    porciento: (n: number) => `${n} %`,
    notas: {
      'sin-copia': 'Guarda el mapa y todos los barrios para abrirlos sin red. Mejor con wifi.',
      bajando: 'Guardando. Deja barris abierto hasta que termine.',
      lista: 'El mapa, las lecturas y las visitas se abren sin red. La búsqueda sí la necesita.',
      'hay-nueva': 'Hay una versión nueva del mapa, mejor con wifi. Mientras, vale la guardada.',
      fallo: 'No ha terminado. Mira si hay red y espacio en el móvil: seguirá por donde iba.',
    },
    guardar: 'Guardar en este móvil',
    ponerAlDia: 'Poner al día',
    seguir: 'Seguir guardando',
    enSafari: 'Primero toca Compartir y «Añadir a pantalla de inicio». Abre barris desde ese icono y vuelve a tocar este avión.',
    borrar: 'Borrar de este móvil',
    seguro: '¿Borrar de este móvil?',
    alBorrar: 'Sin red, barris dejará de abrirse. Con red podrás guardarlo otra vez.',
    siBorrar: 'Sí, borrar',
    cancelar: 'Cancelar',
  },
}
