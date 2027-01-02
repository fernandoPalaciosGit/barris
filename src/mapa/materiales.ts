import { Color, DataTexture, DoubleSide, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform, type Texture } from 'three'
import { ALCANCE_ORLA, COLOR_ORLA } from '../areas/orla.ts'
import { ALTO, ANCHO } from './marco.ts'
import type { Caja } from '../pueblos/pueblos.ts'
import { EXAGERACION } from './relieve.ts'
import { HOJA, LADO, MARGEN as MARGEN_TESELA, NIVELES, type Nivel } from './teselas.ts'

// Los colores se escriben tal como salen en pantalla: aquí no hay luces que calcular, el sombreado ya viene
// en relieve.webp. Así cada fotograma cuesta poco también en un móvil modesto.
const color = (hex: string) => {
  const { r, g, b } = new Color().setStyle(hex, '')
  return new Vector3(r, g, b)
}

const comun = /* glsl */ `
  uniform vec3 uDedo;   // x, z y fuerza
  uniform vec3 uOnda;   // x, z y avance de 0 a 1
  uniform float uRadio; // alcance de la luz del dedo

  float curvas(float valor, float px) {
    float ancho = fwidth(valor);
    float linea = 1.0 - smoothstep(px * 0.5, px, abs(fract(valor - 0.5) - 0.5) / max(ancho, 1e-5));
    // Donde se amontonan, desaparecen en vez de hacer una mancha.
    return linea * (1.0 - smoothstep(0.14, 0.34, ancho));
  }
  uniform sampler2D uSombra;
  uniform vec4 uSombraCaja; // esquina, lado y fuerza
  /** Sombra que deja el pueblo levantado sobre lo que tiene debajo. */
  float sombra(vec2 p) {
    if (uSombraCaja.w == 0.0) return 0.0;
    vec2 q = (p - uSombraCaja.xy) / uSombraCaja.z;
    return q == clamp(q, 0.0, 1.0) ? texture2D(uSombra, q).a * uSombraCaja.w : 0.0;
  }
  float luz(vec2 p) { float d = distance(p, uDedo.xy) / uRadio; return uDedo.z * exp(-d * d * 2.2); }
  float onda(vec2 p) {
    float d = distance(p, uOnda.xy) / uRadio;
    float r = uOnda.z * 2.6;
    return step(0.001, uOnda.z) * (1.0 - uOnda.z) * exp(-pow((d - r) * 5.0, 2.0));
  }
`

/** Píxeles por unidad del mapa de una tesela, en log2. */
const enLog = (mide: number) => Math.log2((LADO - MARGEN_TESELA * 2) / mide).toFixed(4)

/** Un punto por tesela: en qué hueco del atlas está (rojo y verde) y cuánto se ve (alfa). */
const indice = (nivel: Nivel) => {
  const { hay } = NIVELES[nivel]
  const [columnas, filas] = [hay[0].length, hay.length]
  const textura = new DataTexture(new Uint8Array(columnas * filas * 4), columnas, filas)
  textura.needsUpdate = true
  return textura
}

export const uniformes = {
  uDedo: { value: new Vector3() },
  uOnda: { value: new Vector3() },
  uRadio: { value: 100 },
  /** El relieve crece al abrir la página, de 0 a 1. */
  uAlza: { value: 1 },
  /** Cuánto se apaga el resto cuando hay un pueblo levantado. */
  uCalma: { value: 0 },
  /** Cuánto mandan las áreas: las juntas entre pueblos se borran. */
  uAreas: { value: 0 },
  /** Distancia a los límites entre distritos, y el trozo del mapa que cubre. */
  uOrla: { value: null as Texture | null },
  uOrlaCaja: { value: new Vector4(0, 0, 1, 1) },
  uSombra: { value: null as Texture | null },
  uSombraCaja: { value: new Vector4() },
  uLindes: { value: null as Texture | null },
  /** Unidades del mapa por píxel de la pantalla. */
  uGrano: { value: 1 },
  /** Segundos de oleaje. */
  uOleaje: { value: 0 },
  /** El dibujo de toda la isla, y cuánto se ve ya. */
  uHoja: { value: null as Texture | null },
  uConHoja: { value: 0 },
  /** Las teselas que hay en la gráfica, todas en una textura de tantas columnas y filas de huecos. */
  uAtlas: { value: null as Texture | null },
  uHuecos: { value: new Vector2(1, 1) },
  uIndiceMedia: { value: indice('media') },
  uIndiceFina: { value: indice('fina') },
  uIndiceCalle: { value: indice('calle') },
  uIndiceAcera: { value: indice('acera') },
  /** Sombras del terreno: 0,5 deja el color como está. */
  uLadera: { value: null as Texture | null },
} satisfies Record<string, IUniform>

/** Busca en las teselas el dibujo de un sitio del mapa. Lo usan el suelo y los tejados. */
const pintado = /* glsl */ `
  uniform sampler2D uHoja, uAtlas, uIndiceMedia, uIndiceFina, uIndiceCalle, uIndiceAcera, uLadera;
  uniform vec2 uHuecos;
  uniform float uConHoja;
  const vec2 MAPA = vec2(${ANCHO}.0, ${ALTO}.0);
  const float UTIL = ${((LADO - MARGEN_TESELA * 2) / LADO).toFixed(6)};
  /** La tesela que cubre un sitio y cuánto se ve. t cuenta teselas; escala, unidades del mapa por píxel, en log2. */
  vec4 tesela(sampler2D indice, vec2 t, float escala) {
    ivec2 casilla = ivec2(floor(t));
    if (any(lessThan(casilla, ivec2(0))) || any(greaterThanEqual(casilla, textureSize(indice, 0)))) return vec4(0.0);
    vec4 i = texelFetch(indice, casilla, 0);
    if (i.a == 0.0) return vec4(0.0);
    vec2 uv = (floor(i.rg * 255.0 + 0.5) + ${(MARGEN_TESELA / LADO).toFixed(6)} + fract(t) * UTIL) / uHuecos;
    return vec4(textureLod(uAtlas, uv, escala).rgb, i.a);
  }
  /** El tamaño se elige a mano y no por las derivadas de la textura, que saltan en cada junta. */
  float escalaDe(vec2 p) { return 0.5 * log2(max(1e-9, length(dFdx(p)) * length(dFdy(p)))); }
  /** De la capa más fina a la más basta: lo que tapa una no se busca en las de debajo. */
  vec3 dibujoEn(vec2 p, float escala, vec3 debajo) {
    vec3 c = vec3(0.0);
    float falta = 1.0;
    vec4 t;
    ${(['acera', 'calle', 'fina', 'media'] as const)
      .map((nivel) => {
        const { mide } = NIVELES[nivel]
        const indice = `uIndice${nivel[0].toUpperCase()}${nivel.slice(1)}`
        return `if (falta > 0.0) { t = tesela(${indice}, p / ${mide}.0, escala + ${enLog(mide)}); c += t.rgb * t.a * falta; falta *= 1.0 - t.a; }`
      })
      .join('\n    ')}
    if (falta > 0.0) c += mix(debajo, textureLod(uHoja, p / MAPA, escala + ${Math.log2(HOJA.ancho / ANCHO).toFixed(4)}).rgb, uConHoja) * falta;
    return c;
  }
  uniform float uGrano;
  /** De cerca la sombra del terreno se ampliaría hasta ser una mancha: casi se va. */
  float ladera(vec2 p) { return min(1.16, 1.0 + (texture2D(uLadera, vec2(p.x / MAPA.x, 1.0 - p.y / MAPA.y)).r * 2.0 - 1.0) * mix(0.14, 0.85, smoothstep(0.03, 0.2, uGrano))); }
`

export const materialPieza = (relieve: Texture, [x0, z0, x1, z1]: Caja) =>
  new ShaderMaterial({
    uniforms: {
      ...uniformes,
      uRelieve: { value: relieve },
      uElegido: { value: 0 },
      /** Cuánto se apaga porque se está leyendo otra área. El segundo es para la parte que cae en otro distrito. */
      uCallada: { value: new Vector2() },
      /** 1 mientras la pieza está en el aire: no recibe su propia sombra. */
      uVuela: { value: 0 },
      uCaja: { value: new Vector4(x0, z0, x1, z1) },
      /** Cuánto deja el relieve paso al dibujo, de 0 a 1. */
      uDibujo: { value: 0 },
      /** Luz de la guía: de dónde sale, hasta dónde llega y con qué fuerza. */
      uOrigen: { value: new Vector2() },
      uMarca: { value: new Vector2() },
      uLuz: { value: color('#2f97a0') },
      uTintaOrla: { value: color(COLOR_ORLA) },
      uMapa: { value: new Vector2(ANCHO, ALTO) },
      uMares: { value: color('#f3dfb0') },
      uMaresHondo: { value: color('#b98f58') },
      uPapel: { value: color('#eef3ea') },
    },
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    vertexShader: /* glsl */ `
      attribute float pared;
      attribute float aparte;
      uniform float uAlza;
      varying float vAparte;
      varying vec3 vSitio;
      varying float vPared;
      varying float vNivel;
      void main() {
        vPared = pared;
        vAparte = aparte;
        vec3 p = position;
        if (p.y > 0.0) p.y *= uAlza;
        vSitio = p;
        vNivel = (modelMatrix * vec4(p, 1.0)).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${comun}
      ${pintado}
      uniform sampler2D uRelieve, uLindes, uOrla;
      uniform vec4 uOrlaCaja;
      uniform vec4 uCaja;
      uniform float uDibujo;
      uniform vec2 uMapa;
      uniform vec3 uMares, uMaresHondo, uPapel, uLuz, uTintaOrla;
      uniform vec2 uOrigen, uMarca;
      uniform float uElegido, uVuela, uCalma;
      uniform vec2 uCallada;
      uniform float uAreas;
      varying float vAparte;
      varying vec3 vSitio;
      varying float vPared;
      varying float vNivel;
      const float METROS = ${(25 / EXAGERACION).toFixed(3)};
      void main() {
        // El mar se pinta sin profundidad, así que lo sumergido se descarta aquí.
        if (vNivel < 0.0) discard;
        if (vPared > -0.5) {
          vec3 n = normalize(cross(dFdx(vSitio), dFdy(vSitio)));
          float cara = 0.78 + 0.22 * dot(n, normalize(vec3(-0.75, 0.3, 0.6)));
          // Vetas horizontales de la piedra de marés.
          float veta = 0.965 + 0.035 * sin(vSitio.y * 2.1 + sin(vSitio.x * 0.13 + vSitio.z * 0.11) * 1.5);
          gl_FragColor = vec4(mix(uMares, uMaresHondo, smoothstep(0.0, 0.9, vPared)) * cara * veta, 1.0);
          return;
        }
        vec2 enRelieve = vec2(vSitio.x / uMapa.x, 1.0 - vSitio.z / uMapa.y);
        vec3 c = vec3(0.0);
        // Con el dibujo entero, el relieve queda tapado y no hace falta buscarlo.
        bool tapado = uDibujo == 1.0 && uConHoja == 1.0;
        if (!tapado) c = texture2D(uRelieve, enRelieve).rgb;
        if (uDibujo > 0.0) {
          float escala = escalaDe(vSitio.xz);
          vec2 enCaja = (vSitio.xz - uCaja.xy) / (uCaja.zw - uCaja.xy);
          if (enCaja == clamp(enCaja, 0.0, 1.0)) {
            vec3 dibujo = dibujoEn(vSitio.xz, escala, c) * ladera(vSitio.xz);
            c = mix(c, dibujo, uDibujo);
          } else if (tapado) {
            c = textureLod(uRelieve, enRelieve, escala + 1.6).rgb;
          }
        }
        // Junta entre piezas: sombra pegada al linde, de grosor fijo en pantalla.
        float alLinde = (1.0 - texture2D(uLindes, enRelieve).r) * 16.0 / (uGrano * 5.0);
        float junta = pow(max(0.0, 1.0 - alLinde), 1.6) * (1.0 - uVuela) * (1.0 - 0.85 * uAreas);
        c *= 1.0 - junta * vec3(0.46, 0.38, 0.40);
        // Orla de los distritos: del mismo grosor en pantalla, salvo muy cerca, donde se queda en una calle y se aclara.
        vec2 enOrla = (vSitio.xz - uOrlaCaja.xy) / (uOrlaCaja.zw - uOrlaCaja.xy);
        if (enOrla == clamp(enOrla, 0.0, 1.0)) {
          float alLimite = (1.0 - texture2D(uOrla, enOrla).r) * ${ALCANCE_ORLA}.0;
          float banda = 1.0 - smoothstep(0.25, 1.0, alLimite / clamp(uGrano * 9.0, 1.1, ${(ALCANCE_ORLA * 0.92).toFixed(1)}));
          vec3 tinta = uTintaOrla * (0.55 + 0.6 * dot(c, vec3(0.3, 0.59, 0.11)));
          c = mix(c, tinta, banda * mix(0.4, 0.74, smoothstep(0.02, 0.12, uGrano)));
        }
        c = mix(c, c * vec3(0.38, 0.48, 0.52), sombra(vSitio.xz) * (1.0 - uVuela));
        float gris = dot(c, vec3(0.3, 0.59, 0.11));
        float apagado = uCalma * (1.0 - uElegido);
        c = mix(c, mix(vec3(gris), uPapel, 0.35), apagado * 0.62);
        c = mix(c, mix(vec3(gris), uPapel, 0.3), mix(uCallada.x, uCallada.y, vAparte) * 0.7);
        float metros = vSitio.y * METROS;
        float l = luz(vSitio.xz);
        float o = onda(vSitio.xz);
        float finas = max(curvas(metros / 20.0, 1.3) * 0.75, curvas(metros / 100.0, 1.9));
        // De lejos las curvas se amontonan y parecen borrones: solo salen de cerca.
        finas *= 1.0 - smoothstep(0.3, 0.5, uGrano);
        c += vec3(1.0, 0.97, 0.86) * (l * 0.12 + o * 0.22 + uElegido * 0.05);
        c = mix(c, vec3(1.0), finas * clamp((l * 0.95 + uElegido * 0.42) * (1.0 - 0.75 * uDibujo) + o, 0.0, 1.0));
        float hasta = distance(vSitio.xz, uOrigen);
        float llena = uMarca.y * (1.0 - smoothstep(uMarca.x * 0.8, uMarca.x + 0.01, hasta));
        c = mix(c, uLuz * (0.55 + 0.9 * gris), llena * 0.8);
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
/** Hueco que deja la pieza al levantarse: el tablero, con su sombra. Usa la misma malla, aplastada. */
export const materialHueco = new ShaderMaterial({
  uniforms: { ...uniformes, uTablero: { value: color('#3f97a0') } },
  vertexShader: /* glsl */ `
    attribute float pared;
    varying float vPared;
    varying vec2 vSitio;
    void main() {
      vPared = pared;
      vSitio = position.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, 0.0, position.z, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    ${comun}
    uniform vec3 uTablero;
    varying float vPared;
    varying vec2 vSitio;
    void main() {
      if (vPared > -0.5) discard;
      gl_FragColor = vec4(uTablero * (1.0 - vec3(0.62, 0.5, 0.44) * sombra(vSitio)), 1.0);
    }`,
})

/** Margen de mar que cubre costa.webp a cada lado. */
const MARGEN = 1200

export const materialMar = (costa: Texture, entorno: Texture) =>
  new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      ...uniformes,
      uCosta: { value: costa },
      uEntorno: { value: entorno },
      uOrilla: { value: color('#8fd6cd') },
      uMedio: { value: color('#2f97a0') },
      uHondo: { value: color('#0b5468') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vSitio;
      void main() {
        vSitio = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${comun}
      uniform sampler2D uCosta, uEntorno;
      uniform vec3 uOrilla, uMedio, uHondo;
      varying vec2 vSitio;
      uniform float uOleaje, uGrano;
      float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      /** Olitas sueltas de buril, al tresbolillo, que derivan y respiran cada una a su aire. */
      float olitas(vec2 p, float px) {
        p.x += uOleaje * 0.035;
        p.y += 0.05 * sin(p.x * 1.1 + uOleaje * 0.5);
        float fila = floor(p.y);
        p.x += azar(vec2(fila, 7.0)) * 2.0;
        vec2 celda = vec2(floor(p.x / 1.7), fila);
        vec2 q = vec2(fract(p.x / 1.7), fract(p.y) - 0.5);
        float r = azar(celda);
        float t = clamp((q.x - 0.12 - r * 0.2) / 0.56, 0.0, 1.0);
        float curva = (r - 0.5) * 0.4 + 0.075 * sin(t * 6.2832 + 0.6);
        float linea = 1.0 - smoothstep(px * 0.35, px * 1.25, abs(q.y - curva));
        float punta = smoothstep(0.0, 0.3, t) * (1.0 - smoothstep(0.6, 1.0, t));
        return linea * punta * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uOleaje * (0.55 + r * 0.35) + r * 40.0), 1.5));
      }
      /** Se ven del mismo tamaño a cualquier distancia: hay un dibujo por cada doble de escala, y se relevan al hacer zoom. */
      float oleaje(vec2 p) {
        float nivel = log2(uGrano * 19.0);
        float base = floor(nivel);
        float pasa = smoothstep(0.35, 0.65, nivel - base);
        float a = exp2(base);
        float b = a * 2.0;
        // Cada dibujo depende solo de su escala, así que el relevo no da saltos.
        float o = 0.0;
        if (pasa < 1.0) o += (1.0 - pasa) * olitas(p / a + base * 31.7, uGrano / a);
        if (pasa > 0.0) o += pasa * olitas(p / b + (base + 1.0) * 31.7, uGrano / b);
        return o;
      }
      void main() {
        vec2 uv = (vSitio + ${MARGEN}.0) / ${ANCHO + MARGEN * 2}.0;
        uv.y = 1.0 - uv.y;
        vec2 dentro = step(vec2(0.0), uv) * step(uv, vec2(1.0));
        float lejos = 1.0 - texture2D(uCosta, uv).r * dentro.x * dentro.y;
        vec3 c = mix(uMedio, uHondo, smoothstep(0.03, 0.8, lejos));
        c = mix(uOrilla, c, smoothstep(0.0, 0.17, lejos) * 0.85 + 0.15);
        // Mar de fondo: una luz muy ancha que va pasando.
        c *= 1.0 + 0.028 * (sin(vSitio.x * 0.0035 + vSitio.y * 0.0055 + uOleaje * 0.32) + sin(vSitio.y * 0.008 - vSitio.x * 0.0018 - uOleaje * 0.23));
        c = mix(c, vec3(0.86, 0.97, 0.95), oleaje(vSitio) * 0.24);
        c *= 1.0 - 0.5 * sombra(vSitio);
        float l = luz(vSitio);
        float o = onda(vSitio);
        c += vec3(0.75, 1.0, 0.95) * (l * 0.1 + o * 0.16);
        // Líneas de agua paralelas a la costa, como en las cartas náuticas grabadas.
        float agua = curvas(pow(lejos, 0.62) * 9.0, 1.2) * (1.0 - smoothstep(0.35, 0.95, lejos));
        c = mix(c, vec3(1.0), agua * clamp(0.14 + l * 0.5 + o * 0.6, 0.0, 1.0));
        vec4 e = texture2D(uEntorno, uv) * dentro.x * dentro.y;
        vec3 vecinos = mix(e.rgb, vec3(0.80, 0.86, 0.80), 0.28) * (1.0 - 0.5 * sombra(vSitio));
        c = mix(c, vecinos, smoothstep(0.35, 0.65, e.a));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
/** Lo que apaga a los vecinos del elegido, igual que en su suelo. */
const calmar = /* glsl */ `
  uniform float uCalma, uElegido;
  vec3 calmar(vec3 c) {
    float g = dot(c, vec3(0.3, 0.59, 0.11));
    return mix(c, mix(vec3(g), vec3(0.933, 0.953, 0.918), 0.35), uCalma * (1.0 - uElegido) * 0.62) + vec3(1.0, 0.97, 0.86) * uElegido * 0.04;
  }`

/** Edificios. El tejado enseña el mismo dibujo que el suelo, y las ventanas se pintan aquí: así no pesan nada. */
export const materialEdificio = () =>
  new ShaderMaterial({
    side: DoubleSide,
    uniforms: { ...uniformes, uCrece: { value: 0 }, uElegido: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aPie;
      attribute vec2 aFachada;
      attribute vec4 aTinta;
      uniform float uCrece;
      varying vec2 vFachada, vSitio;
      varying vec4 vTinta;
      varying float vAlto;
      void main() {
        vFachada = aFachada;
        vTinta = aTinta;
        vec3 p = position;
        vAlto = max(0.0, p.y - aPie);
        if (p.y > aPie) p.y = mix(aPie - 0.05, p.y, uCrece);
        vSitio = p.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${pintado}
      ${calmar}
      varying vec2 vFachada, vSitio;
      varying vec4 vTinta;
      varying float vAlto;
      /** 1 dentro de un recuadro de la casilla, con el borde suave. */
      float hueco(vec2 f, vec2 a, vec2 b, vec2 suave) {
        vec2 d = smoothstep(a - suave, a + suave, f) * (1.0 - smoothstep(b - suave, b + suave, f));
        return d.x * d.y;
      }
      void main() {
        float escala = escalaDe(vSitio);
        if (vFachada.x < -0.5) {
          gl_FragColor = vec4(calmar(dibujoEn(vSitio, escala, vec3(0.84, 0.72, 0.58)) * ladera(vSitio) * 1.03), 1.0);
          return;
        }
        vec3 muro = vTinta.rgb;
        vec2 suave = clamp(fwidth(vFachada), 0.001, 0.5);
        // Cuando una ventana ocupa menos de unos píxeles, se funde con el muro en vez de centellear.
        float nitido = 1.0 - smoothstep(0.22, 0.6, max(suave.x, suave.y));
        vec2 f = fract(vFachada);
        float planta = floor(vFachada.y);
        if (nitido > 0.0 && planta >= 0.0 && vFachada.x > 0.0) {
          suave *= 0.7;
          float bajos = 1.0 - step(0.5, planta);
          float ventana = hueco(f, vec2(0.34, mix(0.3, 0.02, bajos)), vec2(0.66, mix(0.8, 0.78, bajos)), suave);
          float persiana = hueco(f, vec2(0.17, 0.28), vec2(0.83, 0.82), suave) * (1.0 - bajos);
          // Persianas verdes, marrones o de madera, según la casa.
          float azar = fract(vTinta.r * 37.0 + vTinta.b * 91.0);
          vec3 madera = azar < 0.6 ? vec3(0.33, 0.47, 0.36) : azar < 0.8 ? vec3(0.55, 0.38, 0.26) : vec3(0.62, 0.60, 0.54);
          muro = mix(muro, madera, persiana * nitido * 0.85);
          muro = mix(muro, vec3(0.27, 0.32, 0.37), ventana * nitido * 0.9);
          muro *= 1.0 - (1.0 - smoothstep(0.0, 0.06 + suave.y, f.y)) * 0.12 * nitido * (1.0 - bajos);
        } else if (vFachada.x > 0.0) muro *= mix(0.9, 1.0, smoothstep(0.0, 1.0, nitido));
        // La calle da sombra al pie de la fachada.
        muro *= 0.82 + 0.18 * smoothstep(0.0, 0.5, vAlto);
        muro *= mix(vec3(0.62, 0.60, 0.68), vec3(1.04, 1.01, 0.96), smoothstep(0.58, 0.98, vTinta.a));
        gl_FragColor = vec4(calmar(muro), 1.0);
      }`,
  })

/** Copas de los árboles: una por instancia, con su sitio, su radio y su verde. */
export const materialArbol = () =>
  new ShaderMaterial({
    uniforms: { ...uniformes, uCrece: { value: 0 }, uElegido: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aArbol;
      attribute float aTono;
      uniform float uCrece;
      varying vec3 vNormal;
      varying float vTono;
      void main() {
        vNormal = position;
        vTono = aTono;
        // Ninguna copa es redonda del todo.
        float bulto = 1.0 + 0.16 * sin(position.x * 5.0 + aArbol.x * 9.0) * cos(position.z * 4.0 + aArbol.z * 7.0);
        vec3 p = position * aArbol.w * bulto * uCrece;
        p.y = p.y * 1.25 + aArbol.w * 1.15 * uCrece;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p + aArbol.xyz, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${calmar}
      varying vec3 vNormal;
      varying float vTono;
      void main() {
        vec3 n = normalize(vNormal);
        float luz = dot(n, normalize(vec3(-0.55, 0.75, -0.2))) * 0.5 + 0.5;
        vec3 claro = mix(vec3(0.44, 0.63, 0.34), vec3(0.67, 0.74, 0.41), vTono);
        vec3 hondo = mix(vec3(0.19, 0.36, 0.26), vec3(0.34, 0.43, 0.24), vTono);
        gl_FragColor = vec4(calmar(mix(hondo, claro, smoothstep(0.25, 0.95, luz))), 1.0);
      }`,
  })
