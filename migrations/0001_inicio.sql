-- Parte del esquema de pobles. `zona`, `sitio` y `por_revisar` aún no los usa el Worker: esperan a los datos de Palma y a la segunda revisión.
CREATE TABLE consultas (
  id       INTEGER PRIMARY KEY,
  dia      TEXT NOT NULL,                 -- día en Mallorca, AAAA-MM-DD
  barriada TEXT NOT NULL,                 -- identificador fijo de la barriada, no su nombre
  peticion TEXT NOT NULL CHECK (json_valid(peticion)),
  estado   TEXT NOT NULL DEFAULT 'en-curso' CHECK (estado IN ('en-curso', 'hecha', 'cortada')),
  motivo   TEXT,                          -- por qué se cortó o no se pudo guardar
  nuevos   INTEGER NOT NULL DEFAULT 0,
  dudosos  INTEGER NOT NULL DEFAULT 0,    -- guardados que no se enseñan
  uso      TEXT CHECK (json_valid(uso))
) STRICT;
CREATE INDEX consultas_dia ON consultas (dia);
CREATE INDEX consultas_barriada ON consultas (barriada, dia);

CREATE TABLE hallazgos (
  id            INTEGER PRIMARY KEY,
  consulta      INTEGER NOT NULL REFERENCES consultas (id),
  barriada      TEXT NOT NULL,
  zona          INTEGER CHECK (zona BETWEEN 1 AND 89), -- zona estadística del Ayuntamiento, según las coordenadas
  sitio         TEXT,                     -- id de la institución o espacio público, si trata de uno
  latitud       REAL,
  longitud      REAL,
  idioma        TEXT NOT NULL,
  titulo        TEXT NOT NULL,
  temas         TEXT NOT NULL CHECK (json_valid(temas)),
  compania      TEXT NOT NULL,
  andar         INTEGER NOT NULL CHECK (andar BETWEEN 0 AND 2),
  hondura       INTEGER NOT NULL CHECK (hondura BETWEEN 0 AND 2),
  vigencia      TEXT NOT NULL CHECK (vigencia IN ('siempre', 'temporada', 'fechas')),
  meses         TEXT CHECK (json_valid(meses)),
  desde         TEXT,
  hasta         TEXT,
  comprobado    TEXT NOT NULL,
  caduca        TEXT NOT NULL,
  firme         INTEGER NOT NULL CHECK (firme IN (0, 1)),
  reparos       TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(reparos)),
  avisos        TEXT NOT NULL CHECK (json_valid(avisos)),
  por_traducir  INTEGER NOT NULL DEFAULT 3,
  por_revisar   INTEGER NOT NULL DEFAULT 2, -- segunda lectura de los dudosos
  CHECK ((vigencia = 'temporada') = (meses IS NOT NULL)),
  CHECK ((vigencia = 'fechas') = (desde IS NOT NULL AND hasta IS NOT NULL)),
  CHECK ((latitud IS NULL) = (longitud IS NULL))
) STRICT;
CREATE INDEX hallazgos_barriada ON hallazgos (barriada, firme, caduca);
CREATE INDEX hallazgos_sitio ON hallazgos (sitio, firme, caduca) WHERE sitio IS NOT NULL;
CREATE INDEX hallazgos_por_traducir ON hallazgos (id) WHERE firme = 1 AND por_traducir > 0;
CREATE INDEX hallazgos_por_revisar ON hallazgos (id) WHERE firme = 0 AND por_revisar > 0;

CREATE TABLE traducciones (
  hallazgo INTEGER NOT NULL REFERENCES hallazgos (id) ON DELETE CASCADE,
  idioma   TEXT NOT NULL,
  texto    TEXT NOT NULL,
  PRIMARY KEY (hallazgo, idioma)
) STRICT, WITHOUT ROWID;
