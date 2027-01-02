import type { Opcion, Textos } from './idiomas.ts'
import { enLista, enPlural, fecha } from './formatos.ts'

const lista = enLista('sv-SE')
const opciones: Record<Opcion, string> = {
  'Con mis padres': 'Med mina föräldrar',
  'Con niños': 'Med barn',
  'En pareja': 'Som par',
  'A mi aire': 'På egen hand',
  'Casi nada': 'Nästan inget',
  'Un paseo': 'En promenad',
  'Media jornada': 'En halvdag',
  'Naturaleza escondida': 'Gömd natur',
  'Raíces y linajes': 'Rötter och släkter',
  'Oficios y piedra': 'Hantverk och sten',
  'Leyendas y lugares con nombre': 'Legender och platser med namn',
  'Mercado y mesa': 'Marknad och mat',
  'Fiesta y tradición': 'Fest och tradition',
  'Una curiosidad': 'En kuriositet',
  'Con su historia': 'Med historien',
  'A fondo': 'På djupet',
}
const minuscula = (o: Opcion) => opciones[o].toLowerCase()
const platser = enPlural('sv-SE', { one: 'plats', other: 'platser' })

/** Sueco de Suecia, de tú y sencillo. */
export const sv: Textos = {
  idioma: 'Språk',
  cerrar: 'Stäng',
  fuente: (titulo) => `Källa: ${titulo}`,

  /** La pegatina de la esquina. */
  compartir: {
    compartir: 'Dela appen',
    volver: 'Klistra fast appen igen',
    cerrar: 'Stäng',
    titulo: 'Visa den',
    guia: 'Rikta kameran mot koden',
    enviar: 'Skicka till någon',
    copiada: 'Länken är kopierad',
    fallo: 'Det gick inte att skicka. Visa koden.',
  },
  mensaje: 'Utforska Palma i relief, en stadsdel i taget.',

  buscarPueblo: 'Sök en stadsdel',
  ningunPueblo: 'Ingen stadsdel heter så.',
  creditos:
    'Stadsdelar: egen indelning av de statistiska områdena från Ajuntament de Palma (IMI, 2018). Gator, kvarter och skuggor: bearbetning av BTIB 2021 och LIDAR-modellen, CC BY icgib.org. Byggnader, stigar, parker och gatunamn: © OpenStreetMaps bidragsgivare med flera, via Overture Maps, ODbL. Träd och takfärger: uppmätta i ortofotot PNOA 2024, CC BY 4.0 scne.es. Relief EU-DEM: Copernicusdata finansierade av Europeiska unionen. Fönster och fasadfärger är påhittade. Distrikt: Ajuntament de Palma (BOIB, 21-11-2015).',

  mapa: {
    pueblos: 'Stadsdelar i Palma',
    nucleos: (pueblo) => `Områden i ${pueblo}`,
    sinRelieve: 'Kartan kunde inte laddas. Här är stadsdelarna så länge.',
    sinGrafica: 'Den här webbläsaren kan inte rita kartan. Här är stadsdelarna.',
  },

  ubicacion: {
    encender: 'Visa var jag är',
    apagar: 'Sluta visa var jag är',
    centrar: 'Tillbaka till mig',
    despertar: 'Hitta mig igen',
    dormida: 'Vilar för att spara batteri. Tryck på knappen så letar jag upp dig.',
    buscando: 'Letar efter dig…',
    en: (barrio) => `Du är i ${barrio}`,
    aqui: 'Du är här',
    margen: (metros) => `med ${metros} m marginal`,
    denegada: 'Mobilen visar inte var du är. Tillåt plats för barris i inställningarna och tryck igen.',
    sinSenal: 'Ingen signal. Prova utomhus.',
    fuera: 'Just nu är du utanför den här kartan.',
  },

  areas: {
    lista: 'Palmas distrikt',
    clase: 'Distrikt',
    enMapa: 'Se distriktet på kartan',
  },

  leyendas: {
    figuras: 'Figurer i havet',
    clases: { leyenda: 'Legend', historia: 'Historia', dicho: 'Det som sägs' },
  },

  fallos: {
    roto: 'Något gick fel och barris kan inte fortsätta.',
    recargar: 'Ladda om',
    versionNueva: 'Det finns en ny version av barris. Ladda om sidan för att fortsätta.',
    reintentar: 'Försök igen',
  },

  panel: {
    leer: 'Läs historien',
    cerrarHistoria: 'Stäng historien',
    queHacer: (pueblo) => `Att göra i ${pueblo}`,
    verEncontrado: 'Visa det som hittats',
    buscarEscondido: 'Sök det gömda',
    filtrar: 'Filtrera platser',
    ver: 'Visa platser',
    verMientras: 'Se besök under tiden',
    verTantas: (n) => `Visa ${platser(n)}`,
    paraTuSalida: (n, total) => `För din utflykt, ${n} av ${platser(total)}`,
    quitar: 'Ta bort',
    quitarFiltros: 'Ta bort filter',
  },

  preguntas: {
    titulo: 'Hurdan är din utflykt?',
    compania: 'Med vem',
    fechas: 'När',
    temas: 'Teman, ett eller två',
    andar: 'Till fots',
    hondura: 'Historia',
  },
  opciones,
  y: 'och',

  fechas: {
    titulo: 'Datum',
    dias: ['Må', 'Ti', 'On', 'To', 'Fr', 'Lö', 'Sö'],
    atajos: {
      hoy: 'i dag',
      manana: 'i morgon',
      finde: 'i helgen',
      findeQueViene: 'nästa helg',
      semana: 'de närmaste sju dagarna',
    },
    dia: (dia) => fecha('sv-SE', dia, { weekday: 'long', day: 'numeric', month: 'long' }),
    plazo: (desde, hasta) => {
      const corto = (dia: string) => fecha('sv-SE', dia, { weekday: 'short', day: 'numeric', month: 'short' })
      return `från ${corto(desde)} till ${corto(hasta)}`
    },
    mesCorto: (dia) => fecha('sv-SE', dia, { month: 'short' }),
    primerDia: 'Eller tryck på den första dagen i kalendern.',
    ultimoDia: 'Tryck på den sista dagen, eller på samma dag om det bara är en.',
  },

  visitas: {
    noLlegan: 'Platserna kunde inte laddas. Kontrollera din uppkoppling.',
    sinTraducir: 'Översättningen kunde inte laddas. Så länge är det på spanska.',
    porEscribir: (pueblo) => `Platserna i ${pueblo} är inte beskrivna än.`,
    tambien: (pueblo) => `Också i ${pueblo}`,
    masDetalle: 'Historien och hur du tar dig dit',
    verMas: (n) => `Visa ${n} till`,
    recienEncontrado: 'Nyss hittat',
    sinPublicar: 'Sparat, inte publicerat än',
    loBusco: (quien) => `Söktes av ${quien}`,
    abrirMapa: 'Öppna i kartor',
    todoElAno: 'Hela året',
    cuando: (dias, meses) =>
      [
        dias && lista(dias.map((d) => `${fecha('sv-SE', d, { weekday: 'long' })}ar`)),
        meses && `i ${lista(meses.map((m) => fecha('sv-SE', m, { month: 'long' })))}`,
      ]
        .filter(Boolean)
        .join(', '),
    otrasFechas: (cuando) => `Bara ${cuando}`,
    masAndar: (andar) => `Mer att gå: ${minuscula(andar)}`,
    mejorCon: (companias) => `Bäst ${lista(companias.map(minuscula))}`,
    otroTema: (temas) => `Tema: ${temas.map(minuscula).join(' · ')}`,
  },

  datos: {
    Dónde: 'Var',
    Andar: 'Till fots',
    Vigencia: 'Period',
    Cuándo: 'När',
    Certeza: 'Tillförlitlighet',
    'Antes de ir': 'Innan du åker',
    'Para contar': 'Att berätta',
  },

  quitar: {
    quitar: 'Ta bort det här fyndet',
    seguro: 'Ta bort det för alla?',
    aviso: 'Gör det bara om du vet att det inte stämmer eller inte borde synas. Det försvinner från alla mobiler och föreslås inte igen.',
    si: 'Ja, ta bort',
    cancelar: 'Avbryt',
    fallo: 'Det gick inte att ta bort. Kontrollera anslutningen och försök igen.',
  },

  busqueda: {
    nombre: 'Familjens sökning',
    palabra: 'Ordet är',
    escondido: (pueblo) => `Det gömda i ${pueblo}`,
    noEsLaPalabra: 'Det är inte rätt ord. Försök igen.',
    buscar: 'Sök',
    hastaAqui: 'Hit men inte längre går berättelserna.',
    hayAlgo: (pueblo) => `Något är gömt i ${pueblo}`,
    yaLaSabes: 'Du kan redan ordet. Tryck för att leta.',
    seAbreCon: 'Det öppnas med ett ord som bara familjen kan.',
    quien: 'Vem söker',
    quienNota: 'Om du skriver ett namn kan alla se det vid fyndet.',
    buscandoEn: (pueblo) => `Söker i ${pueblo}…`,
    mientrasTanto: 'Det tar en minut eller två. Du kan läsa om andra besök eller stänga panelen: det som hittas läggs till i listan. Om du lämnar appen finns sökningen kvar när du kommer tillbaka.',
    verComoVa: 'Se hur det går',
    toponimos: 'Ortnamn',
    especies: 'Arter',
  },
  avisos: {
    'sin-configurar': 'Sökningen är inte ansluten än. API-nyckeln saknas på servern.',
    'sin-base': 'Anteckningsboken med fynd svarar inte, och utan den går det inte att söka. Försök senare.',
    tope: 'Hela familjens sökningar är slut för i dag. I morgon finns det fler.',
    limite: 'För många sökningar i rad. Vänta en minut och försök igen.',
    peticion: 'Den här sökningen är inte giltig. Ladda om sidan och försök igen.',
    red: 'Ingen kontakt med sökningen. Kontrollera din uppkoppling och försök igen.',
    servicio: 'Sökningen svarar inte just nu. Det beror inte på din uppkoppling. Försök senare.',
    cuenta: 'Sökningen står still: nyckeln eller saldot hos Claude måste ses över. Det hjälper inte att försöka igen.',
    rechazo: 'Sökningen ville inte svara på det här. Försök med ett annat tema.',
    corte: 'Sökningen bröts innan den var klar. Försök igen.',
  },
  avisoDesconocido: 'Sökningen gick inte att göra. Ladda om sidan och försök igen.',

  sinConexion: {
    usar: 'Använd offline',
    listo: 'Redo offline',
    guardando: (porciento) => `Sparar, ${porciento} %`,
    porciento: (n) => `${n} %`,
    notas: {
      'sin-copia': 'Spara kartan och alla stadsdelar för att öppna dem utan nät. Helst på wifi.',
      bajando: 'Sparar. Låt barris vara öppen tills det är klart.',
      lista: 'Kartan, historierna och platserna öppnas utan nät. Bara sökningen behöver nät.',
      'hay-nueva': 'Det finns en ny version av kartan, helst på wifi. Så länge gäller den sparade.',
      fallo: 'Det blev inte klart. Se om det finns nät och plats i mobilen: det fortsätter där det slutade.',
    },
    guardar: 'Spara i den här mobilen',
    ponerAlDia: 'Uppdatera',
    seguir: 'Fortsätt spara',
    enSafari: 'Tryck först på Dela och ”Lägg till på hemskärmen”. Öppna barris från den ikonen och tryck på den här flygplansikonen igen.',
    borrar: 'Radera från den här mobilen',
    seguro: 'Radera från den här mobilen?',
    alBorrar: 'Utan nät går barris inte längre att öppna. Med nät kan du spara den igen.',
    siBorrar: 'Ja, radera',
    cancelar: 'Avbryt',
  },
}
