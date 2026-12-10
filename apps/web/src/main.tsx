import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from "react-router";
import "./estilo.css";
import { SessaoProvider } from "./sessao";
import { Ficha } from "./ficha/Ficha";
import { Convite } from "./telas/Convite";
import { CriarConta } from "./telas/CriarConta";
import { Entrar } from "./telas/Entrar";
import { Inicio } from "./telas/Inicio";
import { Privacidade } from "./telas/Privacidade";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessaoProvider>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/criar-conta" element={<CriarConta />} />
          <Route path="/convite" element={<Convite />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/ficha/:id/*" element={<Ficha />} />
          {/* link antigo da ficha (app antigo embutido, ja removido) */}
          <Route path="/prontuario/*" element={<FichaAntiga />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SessaoProvider>
    </BrowserRouter>
  </StrictMode>,
);

function FichaAntiga() {
  const [q] = useSearchParams();
  const p = q.get("p");
  return <Navigate to={p ? `/ficha/${encodeURIComponent(p)}` : "/"} replace />;
}
