import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

/* Fase 3 do plano: as telas novas nascem aqui, uma por vez.
   Ate la, o app de verdade e o antigo, em /legacy/. */
function App() {
  return (
    <main style={{ fontFamily: "system-ui", padding: 24, maxWidth: 480, margin: "0 auto" }}>
      <h1>MYBODY</h1>
      <p>A versão nova está em construção.</p>
      <p>
        <a href="/legacy/">Abrir o MYBODY</a>
      </p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
