import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import "./estilo.css";
import { SessaoProvider } from "./sessao";
import { Convite } from "./telas/Convite";
import { CriarConta } from "./telas/CriarConta";
import { Entrar } from "./telas/Entrar";
import { Inicio } from "./telas/Inicio";
import { Privacidade } from "./telas/Privacidade";
import { EsqueciSenha, NovaSenha } from "./telas/Senha";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessaoProvider>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/criar-conta" element={<CriarConta />} />
          <Route path="/convite" element={<Convite />} />
          <Route path="/esqueci-senha" element={<EsqueciSenha />} />
          <Route path="/nova-senha" element={<NovaSenha />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SessaoProvider>
    </BrowserRouter>
  </StrictMode>,
);
