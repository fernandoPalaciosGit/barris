-- Cada hallazgo firme se traduce a las demás lenguas de la app. Lo hace el Worker cada pocos minutos.
CREATE TABLE traducciones (
  hallazgo INTEGER NOT NULL REFERENCES hallazgos (id) ON DELETE CASCADE,
  idioma   TEXT NOT NULL,
  texto    TEXT NOT NULL, -- con las marcas [1] y [[Pueblo]] del original
  PRIMARY KEY (hallazgo, idioma)
) STRICT, WITHOUT ROWID;
-- Intentos de traducirlo que quedan. Con 0, terminado. Los ya guardados empiezan con todos, y al añadir un idioma se vuelven a poner.
ALTER TABLE hallazgos ADD COLUMN por_traducir INTEGER NOT NULL DEFAULT 3;
CREATE INDEX hallazgos_por_traducir ON hallazgos (id) WHERE firme = 1 AND por_traducir > 0;
