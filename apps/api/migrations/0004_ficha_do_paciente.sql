-- A ficha do paciente passa a existir por si: o medico abre uma ficha so
-- com o nome, sem e-mail e sem conta. Se o paciente criar conta depois
-- (convite), a ficha passa a ser dele (user_id).
--
-- Producao estava vazia (sem contas) quando esta migracao entrou, entao
-- vinculo e convite sao refeitos apontando para a ficha.

DROP TABLE IF EXISTS convite;
DROP TABLE IF EXISTS vinculo;

CREATE TABLE paciente (
  id         TEXT NOT NULL PRIMARY KEY,
  nome       TEXT NOT NULL,
  -- a conta do proprio paciente, quando ele tem uma (no maximo uma ficha por conta)
  user_id    TEXT UNIQUE REFERENCES "user"("id") ON DELETE SET NULL,
  criado_por TEXT REFERENCES "user"("id") ON DELETE SET NULL,
  criado_em  INTEGER NOT NULL
);

-- O prontuario, uma linha por chave do app antigo (mybody_profile,
-- mybody_systems_v1, ...). Valor e o texto JSON que o app grava.
CREATE TABLE prontuario (
  paciente_id TEXT NOT NULL REFERENCES paciente(id) ON DELETE CASCADE,
  chave       TEXT NOT NULL,
  valor       TEXT NOT NULL,
  atualizado  INTEGER NOT NULL,
  por         TEXT,
  PRIMARY KEY (paciente_id, chave)
);

-- Quem acompanha qual ficha. O medico so ve a ficha com vinculo.
--   criou:   o medico abriu a ficha
--   codigo:  o paciente digitou o codigo do medico
--   convite: o paciente aceitou o convite do medico
CREATE TABLE vinculo (
  medico_id   TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  paciente_id TEXT NOT NULL REFERENCES paciente(id) ON DELETE CASCADE,
  origem      TEXT NOT NULL CHECK (origem IN ('criou', 'codigo', 'convite')),
  criado_em   INTEGER NOT NULL,
  PRIMARY KEY (medico_id, paciente_id)
);
CREATE INDEX vinculo_paciente ON vinculo (paciente_id);

-- Convite do medico para o e-mail do paciente assumir a ficha.
CREATE TABLE convite (
  id          TEXT NOT NULL PRIMARY KEY,
  medico_id   TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  paciente_id TEXT NOT NULL REFERENCES paciente(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  nome        TEXT NOT NULL,
  token_hash  TEXT NOT NULL UNIQUE,
  criado_em   INTEGER NOT NULL,
  expira      INTEGER NOT NULL,
  usado_em    INTEGER
);
CREATE INDEX convite_email ON convite (email);
CREATE INDEX convite_medico ON convite (medico_id);
