# MYBODY

Endereço: **https://mybody.pedrobuenoxs.com**

## O que é agora

O MYBODY virou um app do paciente, compartilhado com os médicos dele:

- **O paciente** entra no app, vê o próprio corpo (o avatar) e as
  informações dele, e manda os dados do dia e os sinais vitais.
- **O médico** acompanha os pacientes vinculados a ele e é **o único** que
  registra exames, remédios e consultas. O paciente só vê.
- Um paciente pode ter **mais de um médico**.

Hoje já funcionam as **contas e o vínculo** entre paciente e médico, a
**ficha** inteira no app novo (avatar com os sistemas, exames com anexo,
doenças e remédios, evolução, feridas e dor, diário), salva no servidor.
Os cálculos clínicos são os mesmos do app antigo, conferidos por testes.

## Contas

- **Médico:** abra o endereço, toque em "criar conta" e escolha
  **Sou médico**. Você ganha um **código** (ex.: `K7M2QX`).
- **Paciente:** cria a conta escolhendo **Sou paciente** e digita o código
  do médico. O app mostra o nome do médico para ele conferir.
- **O médico abre a ficha só com o nome** ("Novo paciente"), sem e-mail e
  sem conta do paciente, como uma ficha de papel. A ficha tem o avatar,
  os sistemas, exames, feridas: o que o app antigo tinha, agora salvo no
  servidor (o "Salvo ✓" no alto da tela confirma).
- **Se quiser, o médico convida o paciente** pelo e-mail (na hora ou
  depois). O paciente abre o convite, entra com o código e aceita: a ficha
  passa a ser dele, e ele vê no app o que o médico registra.
- **Não existe senha.** Para entrar, digite o e-mail: chega um código de 6
  números, que vale por 10 minutos.
- O médico só vê os pacientes vinculados a ele. O paciente pode remover um
  médico quando quiser.

## Cuidados

- **Os e-mails** saem pelo Resend (um serviço de envio), pela conta do Pedro. Ele recebe o e-mail, o código ou o link do convite e os nomes; nunca os dados de saúde do app.
- **Onde ficam os dados:** nos servidores da Cloudflare, fora do Brasil
  (Estados Unidos). A página de privacidade do app diz isso.
- No celular, use "Adicionar à tela inicial" para o app virar um ícone.

## Cópia de segurança

O banco (contas, fichas) tem cópia automática na Cloudflare: dá para voltar
a qualquer minuto dos últimos 30 dias (7 dias no plano gratuito). Se algo
for apagado por engano, peça para quem cuida do código rodar
`wrangler d1 time-travel restore mybody --timestamp=<data e hora>`. Isso
volta o banco **inteiro** para aquele momento: o que foi feito depois se
perde. Os arquivos de exame (PDF, foto) não têm essa cópia: apagou, sumiu.

## O app antigo

O arquivo antigo (o `index.html` com o avatar) não está mais no ar: todas
as telas dele foram refeitas no app novo. Ele continua guardado na pasta
`legacy/` como referência, e de lá saem os arquivos 3D do avatar.

## Como o site é atualizado

Toda mudança que entra na branch `main` do GitHub vai sozinha para o ar,
depois de duas coisas: todos os testes passarem e o dono do repositório
aprovar no GitHub (aba Actions, botão "Review deployments"). Sem aprovação,
nada é publicado.

## Para quem mexe no código

Leia o `CLAUDE.md`. Os planos e decisões técnicas estão em `docs/`.
