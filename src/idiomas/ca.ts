import type { Opcion, Textos } from './idiomas.ts'
import { enLista, enPlural, fecha } from './formatos.ts'

const lista = enLista('ca-ES')
const opciones: Record<Opcion, string> = {
  'Con mis padres': 'Amb els meus pares',
  'Con niños': 'Amb infants',
  'En pareja': 'En parella',
  'A mi aire': 'Al meu aire',
  'Casi nada': 'Gairebé gens',
  'Un paseo': 'Una passejada',
  'Media jornada': 'Mitja jornada',
  'Naturaleza escondida': 'Natura amagada',
  'Raíces y linajes': 'Arrels i llinatges',
  'Oficios y piedra': 'Oficis i pedra',
  'Leyendas y lugares con nombre': 'Llegendes i llocs amb nom',
  'Mercado y mesa': 'Mercat i taula',
  'Fiesta y tradición': 'Festa i tradició',
  'Una curiosidad': 'Una curiositat',
  'Con su historia': 'Amb la seva història',
  'A fondo': 'A fons',
}
const minuscula = (o: Opcion) => opciones[o].toLowerCase()
/** «d’Alaró», «de Petra». */
const de = (nombre: string) => (/^h?[aeiouàèéíòóú]/i.test(nombre) ? `d’${nombre}` : `de ${nombre}`)
const visites = enPlural('ca-ES', { one: 'visita', other: 'visites' })

/** Català estàndard amb lèxic de Mallorca. */
export const ca: Textos = {
  idioma: 'Idioma',
  cerrar: 'Tancar',
  fuente: (titulo) => `Font: ${titulo}`,

  /** La pegatina de la esquina. */
  compartir: {
    compartir: 'Compartir l’app',
    volver: 'Tornar a aferrar l’app',
    cerrar: 'Tancar',
    titulo: 'Mostra-la',
    guia: 'Que hi apuntin amb la càmera',
    enviar: 'Enviar-la a algú',
    copiada: 'Enllaç copiat',
    fallo: 'No s’ha pogut enviar. Mostra el codi.',
  },
  mensaje: 'Recorre Palma en relleu, barri a barri.',

  buscarPueblo: 'Cercar un barri',
  ningunPueblo: 'Cap barri no es diu així.',
  creditos:
    'Barriades: elaboració pròpia amb les zones estadístiques de l’Ajuntament de Palma (IMI, 2018). Carrers, illes de cases i ombres: obra derivada de BTIB 2021 i del model LIDAR, CC BY icgib.org. Edificis, camins, parcs i noms dels carrers: © col·laboradors d’OpenStreetMap i altres, a través d’Overture Maps, ODbL. Arbres i color de les teulades: mesurats a l’ortofoto PNOA 2024, CC BY 4.0 scne.es. Relleu EU-DEM: dades de Copernicus finançades per la Unió Europea. Finestres i colors de façana, inventats. Districtes: Ajuntament de Palma (BOIB, 21-11-2015).',

  mapa: {
    pueblos: 'Barris de Palma',
    nucleos: (pueblo) => `Zones ${de(pueblo)}`,
    sinRelieve: 'El mapa no ha arribat. Mentrestant, aquí tens els barris.',
    sinGrafica: 'Aquest navegador no pot dibuixar el mapa. Aquí tens els barris.',
  },

  ubicacion: {
    encender: 'Veure on soc',
    apagar: 'Deixar de veure on soc',
    centrar: 'Tornar on soc',
    despertar: 'Tornar-me a cercar',
    dormida: 'Descans per no gastar bateria. Toca el botó i et cerc.',
    buscando: 'Cercant-te…',
    en: (barrio) => `Ets a ${barrio}`,
    aqui: 'Ets aquí',
    margen: (metros) => `amb un marge de ${metros} m`,
    denegada: 'El mòbil no deixa veure on ets. Permet la ubicació per a barris als ajustos i torna a tocar.',
    sinSenal: 'No arriba el senyal. Prova-ho a l’aire lliure.',
    fuera: 'Ara mateix ets fora d’aquest mapa.',
  },

  areas: {
    lista: 'Districtes de Palma',
    clase: 'Districte',
    enMapa: 'Veure el districte al mapa',
  },

  leyendas: {
    figuras: 'Figures en la mar',
    clases: { leyenda: 'Llegenda', historia: 'Història', dicho: 'El que es diu' },
  },

  fallos: {
    roto: 'Alguna cosa ha fallat i barris no pot continuar.',
    recargar: 'Recarregar',
    versionNueva: 'Hi ha una versió nova de barris. Recarrega la pàgina per continuar.',
    reintentar: 'Tornar-ho a provar',
  },

  panel: {
    leer: 'Llegir-ne la història',
    cerrarHistoria: 'Tancar la història',
    queHacer: (pueblo) => `Què fer a ${pueblo}`,
    verEncontrado: 'Veure el que s’ha trobat',
    buscarEscondido: 'Cercar el que s’amaga',
    filtrar: 'Filtrar visites',
    ver: 'Veure visites',
    verMientras: 'Veure visites mentrestant',
    verTantas: (n) => `Veure ${visites(n)}`,
    paraTuSalida: (n, total) => `Per a la teva sortida, ${n} de ${visites(total)}`,
    quitar: 'Llevar',
    quitarFiltros: 'Llevar els filtres',
  },

  preguntas: {
    titulo: 'Com és la teva sortida?',
    compania: 'Amb qui',
    fechas: 'Quan',
    temas: 'Temes, un o dos',
    andar: 'Caminar',
    hondura: 'Història',
  },
  opciones,
  y: 'i',

  fechas: {
    titulo: 'Dates',
    dias: ['Dl', 'Dt', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg'],
    atajos: {
      hoy: 'avui',
      manana: 'demà',
      finde: 'aquest cap de setmana',
      findeQueViene: 'el cap de setmana que ve',
      semana: 'en els pròxims set dies',
    },
    dia: (dia) => `${fecha('ca-ES', dia, { weekday: 'long' })} dia ${Number(dia.slice(8))}`,
    plazo: (desde, hasta) => {
      const corto = (dia: string) => fecha('ca-ES', dia, { weekday: 'short', day: 'numeric', month: 'short' })
      return `del ${corto(desde)} al ${corto(hasta)}`
    },
    mesCorto: (dia) => fecha('ca-ES', dia, { month: 'short' }),
    primerDia: 'O toca el primer dia al calendari.',
    ultimoDia: 'Toca el darrer dia, o el mateix si és només un.',
  },

  visitas: {
    noLlegan: 'No s’han pogut carregar les visites. Comprova la xarxa.',
    sinTraducir: 'La traducció no ha arribat. Mentrestant, és en castellà.',
    porEscribir: (pueblo) => `Les visites ${de(pueblo)} encara s’han d’escriure.`,
    tambien: (pueblo) => `També a ${pueblo}`,
    masDetalle: 'La seva història i com anar-hi',
    verMas: (n) => `Veure’n ${n} més`,
    recienEncontrado: 'Acabat de trobar',
    sinPublicar: 'Desat, encara sense publicar',
    loBusco: (quien) => `Ho va cercar ${quien}`,
    abrirMapa: 'Obrir al mapa',
    todoElAno: 'Tot l’any',
    cuando: (dias, meses) =>
      [
        dias && lista(dias.map((d) => fecha('ca-ES', d, { weekday: 'long' }))),
        meses && `${lista(meses.map((m) => fecha('ca-ES', m, { month: 'long' })))}`,
      ]
        .filter(Boolean)
        .join(', '),
    otrasFechas: (cuando) => `Només ${cuando}`,
    masAndar: (andar) => `S’hi camina més: ${minuscula(andar)}`,
    mejorCon: (companias) => `Millor ${lista(companias.map(minuscula))}`,
    otroTema: (temas) => `Tema: ${temas.map(minuscula).join(' · ')}`,
  },

  datos: {
    Dónde: 'On',
    Andar: 'Caminar',
    Vigencia: 'Vigència',
    Cuándo: 'Quan',
    Certeza: 'Certesa',
    'Antes de ir': 'Abans d’anar-hi',
    'Para contar': 'Per contar',
  },

  quitar: {
    quitar: 'Llevar aquesta troballa',
    seguro: 'Llevar-la per a tothom?',
    aviso: 'Fes-ho només si saps que no és fidedigna o que no s’hauria de veure. Desapareix de tots els mòbils i no es tornarà a proposar.',
    si: 'Sí, llevar',
    cancelar: 'Cancel·lar',
    fallo: 'No s’ha pogut llevar. Comprova la xarxa i torna-ho a provar.',
  },

  busqueda: {
    nombre: 'Cerca de la família',
    palabra: 'La paraula és',
    escondido: (pueblo) => `El que s’amaga a ${pueblo}`,
    noEsLaPalabra: 'Aquesta no és la paraula. Torna-ho a provar.',
    buscar: 'Cercar',
    hastaAqui: 'Fins aquí, el que es conta.',
    hayAlgo: (pueblo) => `Hi ha alguna cosa amagada a ${pueblo}`,
    yaLaSabes: 'Ja saps la paraula. Toca per cercar-ho.',
    seAbreCon: 'S’obre amb una paraula que només sap la família.',
    quien: 'Qui cerca',
    quienNota: 'Si poses un nom, el veurà tothom a la fitxa.',
    buscandoEn: (pueblo) => `Cercant a ${pueblo}…`,
    mientrasTanto: 'Tarda un minut o dos. Pots llegir altres visites o tancar aquest panell: el que surti s’afegirà a la llista. Si surts de l’app, en tornar encara serà aquí.',
    verComoVa: 'Veure com va',
    toponimos: 'Noms de lloc',
    especies: 'Espècies',
  },
  avisos: {
    'sin-configurar': 'La cerca encara no està connectada. Falta posar la clau de l’API al servidor.',
    'sin-base': 'El quadern de troballes no respon, i sense ell no es pot cercar. Prova-ho més tard.',
    tope: 'Per avui s’han acabat les cerques de tota la família. Demà n’hi haurà més.',
    limite: 'Massa cerques seguides. Espera un minut i torna-ho a provar.',
    peticion: 'Aquesta cerca no és vàlida. Recarrega la pàgina i torna-ho a provar.',
    red: 'No hi ha connexió amb el cercador. Comprova la xarxa i torna-ho a provar.',
    servicio: 'El cercador no respon ara mateix. No és cosa de la teva xarxa. Prova-ho més tard.',
    cuenta: 'La cerca està aturada: s’ha de revisar la clau o el saldo de Claude. Repetir-la no servirà.',
    rechazo: 'El cercador no ha volgut respondre aquesta cerca. Prova amb un altre tema.',
    corte: 'La cerca s’ha tallat abans d’acabar. Torna-ho a provar.',
  },
  avisoDesconocido: 'La cerca no s’ha pogut fer. Recarrega la pàgina i torna-ho a provar.',

  sinConexion: {
    usar: 'Usar sense connexió',
    listo: 'Llest sense connexió',
    guardando: (porciento) => `Desant, ${porciento} %`,
    porciento: (n) => `${n} %`,
    notas: {
      'sin-copia': 'Desa el mapa i tots els barris per obrir-los sense xarxa. Millor amb wifi.',
      bajando: 'Desant. Deixa barris obert fins que acabi.',
      lista: 'El mapa, les lectures i les visites s’obren sense xarxa. La cerca sí que la necessita.',
      'hay-nueva': 'Hi ha una versió nova del mapa, millor amb wifi. Mentrestant, val la desada.',
      fallo: 'No ha acabat. Mira si hi ha xarxa i espai al mòbil: continuarà per on anava.',
    },
    guardar: 'Desar en aquest mòbil',
    ponerAlDia: 'Posar al dia',
    seguir: 'Continuar desant',
    enSafari: 'Primer toca Compartir i «Afegir a la pantalla d’inici». Obre barris des d’aquella icona i torna a tocar aquest avió.',
    borrar: 'Esborrar d’aquest mòbil',
    seguro: 'Esborrar d’aquest mòbil?',
    alBorrar: 'Sense xarxa, barris deixarà d’obrir-se. Amb xarxa el podràs tornar a desar.',
    siBorrar: 'Sí, esborrar',
    cancelar: 'Cancel·lar',
  },
}
