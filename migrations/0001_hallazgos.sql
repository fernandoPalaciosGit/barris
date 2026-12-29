CREATE TABLE consultas (
  id       INTEGER PRIMARY KEY,
  dia      TEXT NOT NULL,                 -- día en Mallorca, AAAA-MM-DD
  pueblo   TEXT NOT NULL,
  peticion TEXT NOT NULL CHECK (json_valid(peticion)),
  estado   TEXT NOT NULL DEFAULT 'en-curso' CHECK (estado IN ('en-curso', 'hecha', 'cortada')),
  nuevos   INTEGER NOT NULL DEFAULT 0,    -- hallazgos firmes que no se conocían
  uso      TEXT CHECK (json_valid(uso))   -- tokens y búsquedas, para saber el coste
) STRICT;
CREATE INDEX consultas_dia ON consultas (dia);
CREATE INDEX consultas_pueblo ON consultas (pueblo, dia);

CREATE TABLE hallazgos (
  id         INTEGER PRIMARY KEY,
  consulta   INTEGER NOT NULL REFERENCES consultas (id),
  pueblo     TEXT NOT NULL,
  titulo     TEXT NOT NULL,
  temas      TEXT NOT NULL CHECK (json_valid(temas)),
  compania   TEXT NOT NULL,
  andar      INTEGER NOT NULL CHECK (andar BETWEEN 0 AND 2),
  hondura    INTEGER NOT NULL CHECK (hondura BETWEEN 0 AND 2),
  vigencia   TEXT NOT NULL CHECK (vigencia IN ('siempre', 'temporada', 'fechas')),
  meses      TEXT CHECK (json_valid(meses)),   -- solo temporada: [11,12,1]
  desde      TEXT,                             -- solo fechas
  hasta      TEXT,
  comprobado TEXT NOT NULL,
  caduca     TEXT NOT NULL,
  firme      INTEGER NOT NULL CHECK (firme IN (0, 1)),
  reparos    TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(reparos)),
  avisos     TEXT NOT NULL CHECK (json_valid(avisos)), -- texto y citas, tal como los lee la web
  CHECK ((vigencia = 'temporada') = (meses IS NOT NULL)),
  CHECK ((vigencia = 'fechas') = (desde IS NOT NULL AND hasta IS NOT NULL))
) STRICT;
CREATE INDEX hallazgos_pueblo ON hallazgos (pueblo, firme, caduca);
