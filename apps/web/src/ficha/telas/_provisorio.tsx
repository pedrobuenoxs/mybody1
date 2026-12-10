/* aba ainda nao refeita: abre a tela antiga (some quando todas estiverem prontas) */
import { useFicha } from "../FichaContexto";

export function AindaNoAntigo({ titulo }: { titulo: string }) {
  const { id, salvaTudo } = useFicha();
  return (
    <section className="cartao">
      <h2>{titulo}</h2>
      <p className="miudo">Esta parte ainda abre no formato antigo.</p>
      <button
        type="button"
        className="botao claro"
        onClick={async () => {
          await salvaTudo();
          location.href = `/prontuario/?p=${encodeURIComponent(id)}`;
        }}
      >
        Abrir no formato antigo
      </button>
    </section>
  );
}
