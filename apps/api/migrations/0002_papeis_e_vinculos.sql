-- MYBODY: contas de paciente e de medico, e o vinculo entre eles.
--
-- O paciente usa o app (ve o avatar, manda os dados do dia); o medico
-- acompanha e e o unico que lanca exames, remedios e consultas. Um
-- paciente pode ter varios medicos.

ALTER TABLE "user" ADD COLUMN "papel" TEXT NOT NULL DEFAULT 'paciente';

-- Uma conta = no maximo uma senha. Sem isto, dois links usados ao mesmo
-- tempo podiam criar duas senhas para a mesma pessoa.
CREATE UNIQUE INDEX account_user_provider ON account ("userId", "providerId");

-- O codigo curto que o medico passa aos pacientes (ex.: K7M2QX).
CREATE TABLE medico (
  user_id TEXT NOT NULL PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  codigo  TEXT NOT NULL UNIQUE
);

-- Vinculo = consentimento. So existe depois que o PACIENTE agiu: digitou
-- o codigo do medico, ou aceitou o convite dele. Enquanto existir, o
-- medico ve os dados do paciente; o paciente pode apagar quando quiser.
CREATE TABLE vinculo (
  medico_id   TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  paciente_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  origem      TEXT NOT NULL CHECK (origem IN ('codigo', 'convite')),
  criado_em   INTEGER NOT NULL,
  PRIMARY KEY (medico_id, paciente_id)
);
CREATE INDEX vinculo_paciente ON vinculo (paciente_id);

-- Convite: o medico digita nome e e-mail; o link vai PARA O E-MAIL do
-- paciente (o medico nunca recebe o link). Abrir o link prova que a
-- pessoa e dona do e-mail. Guardamos so o hash do token.
CREATE TABLE convite (
  id         TEXT NOT NULL PRIMARY KEY,
  medico_id  TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  email      TEXT NOT NULL,
  nome       TEXT NOT NULL,          -- como o medico chamou o paciente
  token_hash TEXT NOT NULL UNIQUE,
  criado_em  INTEGER NOT NULL,
  expira     INTEGER NOT NULL,
  usado_em   INTEGER
);
CREATE INDEX convite_email ON convite (email);
CREATE INDEX convite_medico ON convite (medico_id);
