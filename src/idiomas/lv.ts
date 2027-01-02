import type { Opcion, Textos } from './idiomas.ts'
import { enLista, enPlural, fecha } from './formatos.ts'

const lista = enLista('lv-LV')
const opciones: Record<Opcion, string> = {
  'Con mis padres': 'Ar vecākiem',
  'Con niños': 'Ar bērniem',
  'En pareja': 'Divatā',
  'A mi aire': 'Savā nodabā',
  'Casi nada': 'Gandrīz nemaz',
  'Un paseo': 'Pastaiga',
  'Media jornada': 'Pusi dienas',
  'Naturaleza escondida': 'Apslēptā daba',
  'Raíces y linajes': 'Saknes un dzimtas',
  'Oficios y piedra': 'Amati un akmens',
  'Leyendas y lugares con nombre': 'Leģendas un vietvārdi',
  'Mercado y mesa': 'Tirgus un galds',
  'Fiesta y tradición': 'Svētki un tradīcijas',
  'Una curiosidad': 'Interesants fakts',
  'Con su historia': 'Ar savu stāstu',
  'A fondo': 'Pamatīgi',
}
const minuscula = (o: Opcion) => opciones[o].toLowerCase()
/** «Skatīt» pide acusativo, y «no», dativo o genitivo. */
const vietas = enPlural('lv-LV', { zero: 'vietu', one: 'vietu', other: 'vietas' })
const noVietam = enPlural('lv-LV', { one: 'vietas', other: 'vietām' })

/** Intl solo da el nominativo, y las fechas van en locativo. De domingo a sábado y de enero a diciembre. */
const DIENA = ['svētdien', 'pirmdien', 'otrdien', 'trešdien', 'ceturtdien', 'piektdien', 'sestdien']
const DIENAS = ['svētdienās', 'pirmdienās', 'otrdienās', 'trešdienās', 'ceturtdienās', 'piektdienās', 'sestdienās']
const MENESI = ['janvārī', 'februārī', 'martā', 'aprīlī', 'maijā', 'jūnijā', 'jūlijā', 'augustā', 'septembrī', 'oktobrī', 'novembrī', 'decembrī']
const semana = (dia: string) => new Date(dia).getUTCDay()
const mes = (dia: string) => new Date(dia).getUTCMonth()

/** Letón, de tú. Los nombres de los pueblos quedan como en el mapa: la frase se construye para no declinarlos. */
export const lv: Textos = {
  idioma: 'Valoda',
  cerrar: 'Aizvērt',
  fuente: (titulo) => `Avots: ${titulo}`,

  /** La pegatina de la esquina. */
  compartir: {
    compartir: 'Kopīgot lietotni',
    volver: 'Pielīmēt lietotni atpakaļ',
    cerrar: 'Aizvērt',
    titulo: 'Parādi to',
    guia: 'Lai pavērš kameru pret kodu',
    enviar: 'Nosūtīt kādam',
    copiada: 'Saite nokopēta',
    fallo: 'Neizdevās nosūtīt. Parādi kodu.',
  },
  mensaje: 'Izpēti Palmu reljefā, vienu apkaimi pēc otras.',

  buscarPueblo: 'Meklēt apkaimi',
  ningunPueblo: 'Neviena apkaime tā nesaucas.',
  creditos:
    'Apkaimes: pašu veidots Ajuntament de Palma (IMI, 2018) statistikas zonu sadalījums. Ielas, kvartāli un ēnas: atvasināts darbs no BTIB 2021 un LIDAR modeļa, CC BY icgib.org. Ēkas, celiņi, parki un ielu nosaukumi: © OpenStreetMap dalībnieki un citi, ar Overture Maps starpniecību, ODbL. Koki un jumtu krāsas: izmērīti PNOA 2024 ortofoto, CC BY 4.0 scne.es. Reljefs EU-DEM: Copernicus dati, ko finansē Eiropas Savienība. Logi un fasāžu krāsas ir izdomātas. Distrikti: Ajuntament de Palma (BOIB, 21-11-2015).',

  mapa: {
    pueblos: 'Palmas apkaimes',
    nucleos: (pueblo) => `Zonas: ${pueblo}`,
    sinRelieve: 'Karti neizdevās ielādēt. Pagaidām šeit ir apkaimes.',
    sinGrafica: 'Šī pārlūkprogramma nevar uzzīmēt karti. Šeit ir apkaimes.',
  },

  ubicacion: {
    encender: 'Rādīt, kur esmu',
    apagar: 'Vairs nerādīt, kur esmu',
    centrar: 'Atpakaļ pie manis',
    despertar: 'Meklēt mani vēlreiz',
    dormida: 'Atpūšos, lai taupītu bateriju. Pieskaries pogai, un es tevi atradīšu.',
    buscando: 'Meklē tevi…',
    en: (barrio) => `Tu esi šeit: ${barrio}`,
    aqui: 'Tu esi šeit',
    margen: (metros) => `ar ${metros} m precizitāti`,
    denegada: 'Telefons nerāda, kur tu esi. Iestatījumos atļauj barris izmantot atrašanās vietu un pieskaries vēlreiz.',
    sinSenal: 'Nav signāla. Pamēģini ārā.',
    fuera: 'Šobrīd tu esi ārpus šīs kartes.',
  },

  areas: {
    lista: 'Palmas distrikti',
    clase: 'Distrikts',
    enMapa: 'Skatīt distriktu kartē',
  },

  leyendas: {
    figuras: 'Figūras jūrā',
    clases: { leyenda: 'Leģenda', historia: 'Vēsture', dicho: 'Ko mēdz teikt' },
  },

  fallos: {
    roto: 'Kaut kas nogāja greizi, un barris nevar turpināt.',
    recargar: 'Pārlādēt',
    versionNueva: 'Ir jauna barris versija. Pārlādē lapu, lai turpinātu.',
    reintentar: 'Mēģināt vēlreiz',
  },

  panel: {
    leer: 'Lasīt stāstu',
    cerrarHistoria: 'Aizvērt stāstu',
    queHacer: (pueblo) => `Ko darīt: ${pueblo}`,
    verEncontrado: 'Skatīt atrasto',
    buscarEscondido: 'Meklēt apslēpto',
    filtrar: 'Filtrēt vietas',
    ver: 'Skatīt vietas',
    verMientras: 'Pa to laiku skatīt vietas',
    verTantas: (n) => `Skatīt ${vietas(n)}`,
    paraTuSalida: (n, total) => `Tavam izbraucienam: ${n} no ${noVietam(total)}`,
    quitar: 'Noņemt',
    quitarFiltros: 'Noņemt filtrus',
  },

  preguntas: {
    titulo: 'Kāds būs tavs izbrauciens?',
    compania: 'Ar ko kopā',
    fechas: 'Kad',
    temas: 'Tēmas, viena vai divas',
    andar: 'Iešana',
    hondura: 'Stāsts',
  },
  opciones,
  y: 'un',

  fechas: {
    titulo: 'Datumi',
    dias: ['P', 'O', 'T', 'C', 'Pk', 'S', 'Sv'],
    atajos: {
      hoy: 'šodien',
      manana: 'rīt',
      finde: 'šajā nedēļas nogalē',
      findeQueViene: 'nākamajā nedēļas nogalē',
      semana: 'tuvākajās septiņās dienās',
    },
    dia: (dia) => `${DIENA[semana(dia)]}, ${new Date(dia).getUTCDate()}. ${MENESI[mes(dia)]}`,
    plazo: (desde, hasta) => {
      const corto = (dia: string) => fecha('lv-LV', dia, { day: 'numeric', month: 'short' })
      return `${corto(desde)} – ${corto(hasta)}`
    },
    mesCorto: (dia) => fecha('lv-LV', dia, { month: 'short' }),
    primerDia: 'Vai arī pieskaries pirmajai dienai kalendārā.',
    ultimoDia: 'Pieskaries pēdējai dienai vai tai pašai, ja tā ir tikai viena.',
  },

  visitas: {
    noLlegan: 'Vietas neizdevās ielādēt. Pārbaudi savienojumu.',
    sinTraducir: 'Tulkojumu neizdevās ielādēt. Pagaidām teksts ir spāniski.',
    porEscribir: (pueblo) => `${pueblo}: vietas vēl nav aprakstītas.`,
    tambien: (pueblo) => `Arī šeit: ${pueblo}`,
    masDetalle: 'Stāsts un kā nokļūt',
    verMas: (n) => `Skatīt vēl ${n}`,
    recienEncontrado: 'Tikko atrasts',
    sinPublicar: 'Saglabāts, vēl nav publicēts',
    loBusco: (quien) => `Meklēja ${quien}`,
    abrirMapa: 'Atvērt kartēs',
    todoElAno: 'Visu gadu',
    cuando: (dias, meses) => [dias && lista(dias.map((d) => DIENAS[semana(d)])), meses && lista(meses.map((m) => MENESI[mes(m)]))].filter(Boolean).join(', '),
    otrasFechas: (cuando) => `Tikai ${cuando}`,
    masAndar: (andar) => `Vairāk jāiet: ${minuscula(andar)}`,
    mejorCon: (companias) => `Vislabāk ${lista(companias.map(minuscula))}`,
    otroTema: (temas) => `Tēma: ${temas.map(minuscula).join(' · ')}`,
  },

  datos: {
    Dónde: 'Kur',
    Andar: 'Iešana',
    Vigencia: 'Laiks',
    Cuándo: 'Kad',
    Certeza: 'Ticamība',
    'Antes de ir': 'Pirms dodies',
    'Para contar': 'Ko pastāstīt',
  },

  quitar: {
    quitar: 'Noņemt šo atradumu',
    seguro: 'Noņemt to visiem?',
    aviso: 'Dari to tikai tad, ja zini, ka tas nav ticams vai to nevajadzētu rādīt. Tas pazudīs no visiem telefoniem un vairs netiks piedāvāts.',
    si: 'Jā, noņemt',
    cancelar: 'Atcelt',
    fallo: 'Neizdevās noņemt. Pārbaudi savienojumu un mēģini vēlreiz.',
  },

  busqueda: {
    nombre: 'Ģimenes meklēšana',
    palabra: 'Vārds ir',
    escondido: (pueblo) => `Apslēptais: ${pueblo}`,
    noEsLaPalabra: 'Tas nav īstais vārds. Mēģini vēlreiz.',
    buscar: 'Meklēt',
    hastaAqui: 'Līdz šejienei sniedzas stāsti.',
    hayAlgo: (pueblo) => `${pueblo}: šeit kaut kas ir apslēpts`,
    yaLaSabes: 'Vārdu tu jau zini. Pieskaries, lai meklētu.',
    seAbreCon: 'To atver vārds, ko zina tikai ģimene.',
    quien: 'Kas meklē',
    quienNota: 'Ja ierakstīsi vārdu, to atradumā redzēs visi.',
    buscandoEn: (pueblo) => `Meklēju šeit: ${pueblo}…`,
    mientrasTanto: 'Tas aizņem minūti vai divas. Vari lasīt par citām vietām vai aizvērt šo paneli: atrastais tiks pievienots sarakstam. Ja iziesi no lietotnes, atgriežoties meklēšana joprojām būs šeit.',
    verComoVa: 'Skatīt, kā veicas',
    toponimos: 'Vietvārdi',
    especies: 'Sugas',
  },
  avisos: {
    'sin-configurar': 'Meklēšana vēl nav pieslēgta. Serverī trūkst API atslēgas.',
    'sin-base': 'Atradumu burtnīca neatbild, un bez tās meklēt nevar. Mēģini vēlāk.',
    tope: 'Visas ģimenes meklējumi šodienai ir beigušies. Rīt būs jauni.',
    limite: 'Pārāk daudz meklējumu pēc kārtas. Pagaidi minūti un mēģini vēlreiz.',
    peticion: 'Šis meklējums nav derīgs. Pārlādē lapu un mēģini vēlreiz.',
    red: 'Nav savienojuma ar meklēšanu. Pārbaudi tīklu un mēģini vēlreiz.',
    servicio: 'Meklēšana pašlaik neatbild. Tavs tīkls nav vainīgs. Mēģini vēlāk.',
    cuenta: 'Meklēšana ir apturēta: jāpārbauda Claude atslēga vai atlikums. Atkārtot nepalīdzēs.',
    rechazo: 'Meklētājs uz šo jautājumu negribēja atbildēt. Pamēģini citu tēmu.',
    corte: 'Meklēšana pārtrūka, pirms bija pabeigta. Mēģini vēlreiz.',
  },
  avisoDesconocido: 'Meklēt neizdevās. Pārlādē lapu un mēģini vēlreiz.',

  sinConexion: {
    usar: 'Lietot bez tīkla',
    listo: 'Gatavs bez tīkla',
    guardando: (porciento) => `Saglabā, ${porciento} %`,
    porciento: (n) => `${n} %`,
    notas: {
      'sin-copia': 'Saglabā karti un visas apkaimes, lai tās atvērtu bez tīkla. Vislabāk ar wifi.',
      bajando: 'Saglabā. Atstāj barris atvērtu, līdz tas ir pabeigts.',
      lista: 'Karte, stāsti un vietas atveras bez tīkla. Meklēšanai tas ir vajadzīgs.',
      'hay-nueva': 'Ir jauna kartes versija, vislabāk ar wifi. Pagaidām der saglabātā.',
      fallo: 'Tas netika pabeigts. Paskaties, vai ir tīkls un vieta telefonā: turpinās no tās pašas vietas.',
    },
    guardar: 'Saglabāt šajā telefonā',
    ponerAlDia: 'Atjaunināt',
    seguir: 'Turpināt saglabāt',
    enSafari: 'Vispirms pieskaries „Kopīgot” un „Pievienot sākuma ekrānam”. Atver barris no šīs ikonas un vēlreiz pieskaries šai lidmašīnai.',
    borrar: 'Dzēst no šī telefona',
    seguro: 'Vai dzēst no šī telefona?',
    alBorrar: 'Bez tīkla barris vairs nevarēs atvērt. Ar tīklu to varēsi saglabāt no jauna.',
    siBorrar: 'Jā, dzēst',
    cancelar: 'Atcelt',
  },
}
