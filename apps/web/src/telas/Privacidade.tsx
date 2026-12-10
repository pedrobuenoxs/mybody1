import { useNavigate } from "react-router";
import { Marca } from "../componentes";

export function Privacidade() {
  const ir = useNavigate();
  return (
    <main className="pagina texto">
      <Marca />
      <h1>Privacidade</h1>

      <h2>O que guardamos</h2>
      <p>Nome e e-mail. Não há senha: você entra com um código que chega no seu e-mail. Para pacientes, também os dados de saúde registrados no app: os que você envia e os que os seus médicos registram, como exames, remédios e consultas.</p>

      <h2>Quem vê</h2>
      <p>Você, e os médicos que você autorizou: digitando o código deles ou aceitando o convite deles. Você pode remover um médico a qualquer momento, e ele deixa de ver seus dados.</p>
      <p>Um médico pode abrir uma ficha com o seu nome antes de você ter conta. Se você aceitar o convite dele, a ficha passa a ser sua e ele continua vendo, até você removê-lo.</p>

      <h2>Onde fica</h2>
      <p>Nos servidores da Cloudflare, fora do Brasil (Estados Unidos), com conexão sempre criptografada. Isso inclui os arquivos de exame (PDF ou foto) que o médico anexa. O app não deixa a ficha guardada no aparelho depois que você sai dela. Arquivos que você abrir ou baixar ficam no aparelho, como qualquer download.</p>
      <p>Os e-mails do app (código de entrada e convites de médicos) são enviados pelo Resend, também fora do Brasil. Ele recebe o seu e-mail, o código ou o link e, no convite, o seu nome e o nome do médico que convidou. Nenhum dado de saúde registrado no app passa por ele.</p>

      <h2>Seus direitos</h2>
      <p>Você pode pedir uma cópia dos seus dados, correção ou exclusão da conta a qualquer momento, falando com o seu médico ou com o responsável pelo MYBODY.</p>

      <h2>O MYBODY não substitui o médico</h2>
      <p>É uma ferramenta de acompanhamento. Não faz diagnóstico e não substitui consulta nem o prontuário oficial.</p>

      <h2>Anatomia</h2>
      <p>
        Os órgãos do avatar vêm do <a href="https://github.com/Z-Anatomy/models-of-human-anatomy">Z-Anatomy</a> e do{" "}
        <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/">BodyParts3D</a>, sob licença{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br">CC BY-SA 4.0</a>.
      </p>

      <button type="button" className="botao claro" onClick={() => (history.length > 1 ? ir(-1) : ir("/"))}>
        Voltar
      </button>
    </main>
  );
}
