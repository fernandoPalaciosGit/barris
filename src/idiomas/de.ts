import type { Opcion, Textos } from './idiomas.ts'
import { enLista, enPlural, fecha } from './formatos.ts'

const lista = enLista('de-DE')
const opciones: Record<Opcion, string> = {
  'Con mis padres': 'Mit meinen Eltern',
  'Con niños': 'Mit Kindern',
  'En pareja': 'Zu zweit',
  'A mi aire': 'Allein',
  'Casi nada': 'Kaum',
  'Un paseo': 'Ein Spaziergang',
  'Media jornada': 'Ein halber Tag',
  'Naturaleza escondida': 'Verborgene Natur',
  'Raíces y linajes': 'Wurzeln und Familien',
  'Oficios y piedra': 'Handwerk und Stein',
  'Leyendas y lugares con nombre': 'Legenden und Orte mit Namen',
  'Mercado y mesa': 'Markt und Küche',
  'Fiesta y tradición': 'Fest und Tradition',
  'Una curiosidad': 'Eine Kuriosität',
  'Con su historia': 'Mit Geschichte',
  'A fondo': 'Ausführlich',
}
/** Solo la primera letra: los sustantivos alemanes siguen en mayúscula. */
const seguido = (o: Opcion) => opciones[o].charAt(0).toLowerCase() + opciones[o].slice(1)
const ziele = enPlural('de-DE', { one: 'Ziel', other: 'Ziele' })
const zielen = enPlural('de-DE', { one: 'Ziel', other: 'Zielen' })

/** Alemán de Alemania, de tú. */
export const de: Textos = {
  idioma: 'Sprache',
  cerrar: 'Schließen',
  fuente: (titulo) => `Quelle: ${titulo}`,

  /** La pegatina de la esquina. */
  compartir: {
    compartir: 'App teilen',
    volver: 'App wieder ankleben',
    cerrar: 'Schließen',
    titulo: 'Zeig sie her',
    guia: 'Einfach die Kamera daraufhalten',
    enviar: 'An jemanden senden',
    copiada: 'Link kopiert',
    fallo: 'Senden hat nicht geklappt. Zeig den Code.',
  },
  mensaje: 'Entdecke Palma im Relief, Viertel für Viertel.',

  buscarPueblo: 'Viertel suchen',
  ningunPueblo: 'Kein Viertel heißt so.',
  creditos:
    'Viertel: eigene Zusammenstellung der statistischen Zonen des Ajuntament de Palma (IMI, 2018). Straßen, Häuserblocks und Schatten: abgeleitet von BTIB 2021 und dem LIDAR-Modell, CC BY icgib.org. Gebäude, Wege, Parks und Straßennamen: © OpenStreetMap-Mitwirkende und andere, über Overture Maps, ODbL. Bäume und Dachfarben: gemessen im Orthofoto PNOA 2024, CC BY 4.0 scne.es. Relief EU-DEM: Copernicus-Daten, finanziert von der Europäischen Union. Fenster und Fassadenfarben sind erfunden. Bezirke: Ajuntament de Palma (BOIB, 21-11-2015).',

  mapa: {
    pueblos: 'Viertel von Palma',
    nucleos: (pueblo) => `Zonen von ${pueblo}`,
    sinRelieve: 'Die Karte wurde nicht geladen. Hier sind solange die Viertel.',
    sinGrafica: 'Dieser Browser kann die Karte nicht zeichnen. Hier sind die Viertel.',
  },

  ubicacion: {
    encender: 'Zeigen, wo ich bin',
    apagar: 'Nicht mehr zeigen, wo ich bin',
    centrar: 'Zurück zu mir',
    despertar: 'Mich wieder suchen',
    dormida: 'Ich ruhe, um Akku zu sparen. Tippe auf den Knopf, dann suche ich dich.',
    buscando: 'Du wirst gesucht…',
    en: (barrio) => `Du bist in ${barrio}`,
    aqui: 'Du bist hier',
    margen: (metros) => `auf ${metros} m genau`,
    denegada: 'Das Handy gibt deinen Standort nicht frei. Erlaube ihn für barris in den Einstellungen und tippe noch einmal.',
    sinSenal: 'Kein Signal. Versuch es im Freien.',
    fuera: 'Du bist gerade außerhalb dieser Karte.',
  },

  areas: {
    lista: 'Bezirke von Palma',
    clase: 'Bezirk',
    enMapa: 'Den Bezirk auf der Karte ansehen',
  },

  leyendas: {
    figuras: 'Figuren im Meer',
    clases: { leyenda: 'Legende', historia: 'Geschichte', dicho: 'Was man sagt' },
  },

  fallos: {
    roto: 'Etwas ist schiefgegangen, und barris kann nicht weitermachen.',
    recargar: 'Neu laden',
    versionNueva: 'Es gibt eine neue Version von barris. Lade die Seite neu, um weiterzumachen.',
    reintentar: 'Noch einmal versuchen',
  },

  panel: {
    leer: 'Geschichte lesen',
    cerrarHistoria: 'Geschichte schließen',
    queHacer: (pueblo) => `Was tun in ${pueblo}`,
    verEncontrado: 'Gefundenes ansehen',
    buscarEscondido: 'Verborgenes suchen',
    filtrar: 'Ziele filtern',
    ver: 'Ziele ansehen',
    verMientras: 'Solange Ausflüge ansehen',
    verTantas: (n) => `${ziele(n)} ansehen`,
    paraTuSalida: (n, total) => `Für deinen Ausflug, ${n} von ${zielen(total)}`,
    quitar: 'Entfernen',
    quitarFiltros: 'Filter entfernen',
  },

  preguntas: {
    titulo: 'Wie wird dein Ausflug?',
    compania: 'Mit wem',
    fechas: 'Wann',
    temas: 'Themen (1–2)',
    andar: 'Zu Fuß',
    hondura: 'Geschichte',
  },
  opciones,
  y: 'und',

  fechas: {
    titulo: 'Datum',
    dias: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
    atajos: {
      hoy: 'heute',
      manana: 'morgen',
      finde: 'dieses Wochenende',
      findeQueViene: 'nächstes Wochenende',
      semana: 'in den nächsten sieben Tagen',
    },
    dia: (dia) => `am ${fecha('de-DE', dia, { weekday: 'long' })}, ${fecha('de-DE', dia, { day: 'numeric', month: 'long' })}`,
    plazo: (desde, hasta) => {
      const corto = (dia: string) => fecha('de-DE', dia, { weekday: 'short', day: 'numeric', month: 'short' })
      return `von ${corto(desde)} bis ${corto(hasta)}`
    },
    mesCorto: (dia) => fecha('de-DE', dia, { month: 'short' }),
    primerDia: 'Oder tippe im Kalender auf den ersten Tag.',
    ultimoDia: 'Tippe auf den letzten Tag oder noch einmal auf denselben, wenn es nur einer ist.',
  },

  visitas: {
    noLlegan: 'Die Ziele konnten nicht geladen werden. Prüfe dein Netz.',
    sinTraducir: 'Die Übersetzung wurde nicht geladen. Solange steht es auf Spanisch.',
    porEscribir: (pueblo) => `Die Ziele in ${pueblo} sind noch nicht geschrieben.`,
    tambien: (pueblo) => `Auch in ${pueblo}`,
    masDetalle: 'Geschichte und Anfahrt',
    verMas: (n) => `${n} weitere ansehen`,
    recienEncontrado: 'Gerade gefunden',
    sinPublicar: 'Gespeichert, noch nicht veröffentlicht',
    loBusco: (quien) => `Gesucht von ${quien}`,
    abrirMapa: 'In Karten öffnen',
    todoElAno: 'Das ganze Jahr',
    cuando: (dias, meses) =>
      [
        dias && lista(dias.map((d) => fecha('de-DE', d, { weekday: 'long' }))),
        meses && `im ${lista(meses.map((m) => fecha('de-DE', m, { month: 'long' })))}`,
      ]
        .filter(Boolean)
        .join(', '),
    otrasFechas: (cuando) => `Nur ${cuando}`,
    masAndar: (andar) => `Mehr zu Fuß: ${seguido(andar)}`,
    mejorCon: (companias) => `Am besten ${lista(companias.map(seguido))}`,
    otroTema: (temas) => `Thema: ${temas.map((tema) => opciones[tema]).join(' · ')}`,
  },

  datos: {
    Dónde: 'Wo',
    Andar: 'Zu Fuß',
    Vigencia: 'Zeitraum',
    Cuándo: 'Wann',
    Certeza: 'Gewissheit',
    'Antes de ir': 'Vorher',
    'Para contar': 'Zum Erzählen',
  },

  quitar: {
    quitar: 'Diesen Fund entfernen',
    seguro: 'Für alle entfernen?',
    aviso: 'Tu das nur, wenn du weißt, dass er nicht stimmt oder nicht zu sehen sein sollte. Er verschwindet von allen Handys und wird nicht wieder vorgeschlagen.',
    si: 'Ja, entfernen',
    cancelar: 'Abbrechen',
    fallo: 'Das Entfernen hat nicht geklappt. Prüfe deine Verbindung und versuch es noch einmal.',
  },

  busqueda: {
    nombre: 'Suche der Familie',
    palabra: 'Das Wort ist',
    escondido: (pueblo) => `Verborgenes in ${pueblo}`,
    noEsLaPalabra: 'Das ist nicht das Wort. Versuch es noch einmal.',
    buscar: 'Suchen',
    hastaAqui: 'So weit, was man sich erzählt.',
    hayAlgo: (pueblo) => `In ${pueblo} ist etwas verborgen`,
    yaLaSabes: 'Du kennst das Wort schon. Tippe, um danach zu suchen.',
    seAbreCon: 'Es öffnet sich mit einem Wort, das nur die Familie kennt.',
    quien: 'Wer sucht',
    quienNota: 'Wenn du einen Namen angibst, können ihn alle beim Fund lesen.',
    buscandoEn: (pueblo) => `Suche in ${pueblo}…`,
    mientrasTanto: 'Es dauert ein bis zwei Minuten. Du kannst andere Ausflüge lesen oder dieses Feld schließen: Was gefunden wird, kommt auf die Liste. Wenn du die App verlässt, ist die Suche beim Zurückkommen noch da.',
    verComoVa: 'Zwischenstand ansehen',
    toponimos: 'Ortsnamen',
    especies: 'Arten',
  },
  avisos: {
    'sin-configurar': 'Die Suche ist noch nicht verbunden. Auf dem Server fehlt der API-Schlüssel.',
    'sin-base': 'Das Heft mit den Funden antwortet nicht, und ohne das Heft lässt sich nichts suchen. Versuch es später.',
    tope: 'Für heute sind die Suchen der ganzen Familie aufgebraucht. Morgen gibt es neue.',
    limite: 'Zu viele Suchen hintereinander. Warte eine Minute und versuch es noch einmal.',
    peticion: 'Diese Suche ist nicht gültig. Lade die Seite neu und versuch es noch einmal.',
    red: 'Keine Verbindung zur Suche. Prüfe dein Netz und versuch es noch einmal.',
    servicio: 'Die Suche antwortet gerade nicht. An deinem Netz liegt es nicht. Versuch es später.',
    cuenta: 'Die Suche steht still: Der Schlüssel oder das Guthaben bei Claude muss geprüft werden. Wiederholen hilft nicht.',
    rechazo: 'Die Suche wollte darauf nicht antworten. Versuch es mit einem anderen Thema.',
    corte: 'Die Suche brach ab, bevor sie fertig war. Versuch es noch einmal.',
  },
  avisoDesconocido: 'Die Suche war nicht möglich. Lade die Seite neu und versuch es noch einmal.',

  sinConexion: {
    usar: 'Offline nutzen',
    listo: 'Offline bereit',
    guardando: (porciento) => `Wird gespeichert, ${porciento} %`,
    porciento: (n) => `${n} %`,
    notas: {
      'sin-copia': 'Speichere die Karte und alle Viertel, um sie ohne Netz zu öffnen. Am besten mit WLAN.',
      bajando: 'Wird gespeichert. Lass barris offen, bis es fertig ist.',
      lista: 'Karte, Geschichten und Ziele öffnen sich ohne Netz. Nur die Suche braucht eine Verbindung.',
      'hay-nueva': 'Es gibt eine neue Version der Karte, am besten mit WLAN. Solange gilt die gespeicherte.',
      fallo: 'Es wurde nicht fertig. Prüfe Netz und Speicherplatz: Es geht dort weiter, wo es aufgehört hat.',
    },
    guardar: 'Auf diesem Handy speichern',
    ponerAlDia: 'Aktualisieren',
    seguir: 'Weiter speichern',
    enSafari: 'Tippe zuerst auf Teilen und „Zum Home-Bildschirm“. Öffne barris über dieses Symbol und tippe wieder auf dieses Flugzeug.',
    borrar: 'Von diesem Handy löschen',
    seguro: 'Von diesem Handy löschen?',
    alBorrar: 'Ohne Netz lässt sich barris dann nicht mehr öffnen. Mit Netz kannst du es wieder speichern.',
    siBorrar: 'Ja, löschen',
    cancelar: 'Abbrechen',
  },
}
