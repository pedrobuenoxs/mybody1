-- MYBODY: contas de paciente e de medico, e o vinculo entre eles.
--
-- Cada usuario tem um papel. O paciente usa o app (ve o avatar, manda os
-- dados do dia); o medico acompanha e e o unico que lanca exames,
-- remedios e consultas. Um paciente pode ter varios medicos.

ALTER TABLE "user" ADD COLUMN "papel" TEXT NOT NULL DEFAULT 'paciente';

-- O codigo curto que o medico passa aos pacientes (ex.: K7M2QX).
CREATE TABLE medico (
  user_id TEXT NOT NULL PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  codigo  TEXT NOT NULL UNIQUE
);

-- ativo:    o medico enxerga e cuida do paciente.
-- pendente: o medico pediu para acompanhar um paciente que ja tinha conta;
--           so vale depois que o paciente aceitar.
CREATE TABLE vinculo (
  medico_id   TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  paciente_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  status      TEXT NOT NULL CHECK (status IN ('ativo', 'pendente')),
  criado_por  TEXT NOT NULL CHECK (criado_por IN ('medico', 'paciente')),
  criado_em   INTEGER NOT NULL,
  PRIMARY KEY (medico_id, paciente_id)
);
CREATE INDEX vinculo_paciente ON vinculo (paciente_id);

-- Link de ativacao: o medico criou a conta do paciente e manda o link;
-- o paciente abre, define a senha, e a conta passa a ser dele.
-- Guardamos so o hash do token: quem le o banco nao consegue usar o link.
CREATE TABLE convite (
  token_hash  TEXT NOT NULL PRIMARY KEY,
  paciente_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  medico_id   TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  expira      INTEGER NOT NULL,
  usado_em    INTEGER
);
CREATE INDEX convite_paciente ON convite (paciente_id);
