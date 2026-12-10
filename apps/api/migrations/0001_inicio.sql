-- MYBODY: tabelas iniciais.
-- Parte 1: as quatro tabelas do Better Auth (contas e sessoes).
-- Parte 2: os dados do app, sempre com a coluna "dono" (id do usuario).
-- Toda consulta aos dados do app filtra por dono: e isso que impede um
-- medico de ver o paciente de outro. Ver apps/api/src/db.ts.

CREATE TABLE "user" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL,
  "image" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE TABLE "session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" DATE NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);
CREATE INDEX "session_userId_idx" ON "session" ("userId");

CREATE TABLE "account" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" DATE,
  "refreshTokenExpiresAt" DATE,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "account_userId_idx" ON "account" ("userId");

CREATE TABLE "verification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");

-- Registro do medico: a lista de pacientes (o mesmo JSON que o app guarda
-- em mybody_pts_v1), a versao do consentimento e a hora da ultima gravacao.
CREATE TABLE registro (
  dono       TEXT NOT NULL PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  dados      TEXT NOT NULL,          -- JSON
  atualizado INTEGER NOT NULL        -- ms desde 1970
);

-- Um paciente = um pacote JSON com as chaves de sempre do app
-- (mybody_profile, mybody_systems_v1, ...). Sem limite de 1 MiB.
CREATE TABLE paciente (
  dono       TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  id         TEXT NOT NULL,
  dados      TEXT NOT NULL,          -- JSON
  atualizado INTEGER NOT NULL,
  PRIMARY KEY (dono, id)
);
