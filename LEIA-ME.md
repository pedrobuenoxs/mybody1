# MYBODY

Endereço: **https://mybody.pedrobuenoxs.com**

## O que é agora

O MYBODY virou um app do paciente, compartilhado com os médicos dele:

- **O paciente** entra no app, vê o próprio corpo (o avatar) e as
  informações dele, e manda os dados do dia e os sinais vitais.
- **O médico** acompanha os pacientes vinculados a ele e é **o único** que
  registra exames, remédios e consultas. O paciente só vê.
- Um paciente pode ter **mais de um médico**.

Hoje já funcionam as **contas e o vínculo** entre paciente e médico. O
avatar e a ficha clínica estão sendo trazidos do app antigo para o novo.

## Contas

- **Médico:** abra o endereço, toque em "criar conta" e escolha
  **Sou médico**. Você ganha um **código** (ex.: `K7M2QX`).
- **Paciente:** cria a conta escolhendo **Sou paciente** e digita o código
  do médico. O app mostra o nome do médico para ele conferir.
- **Ou o médico cadastra o paciente** pelo e-mail. O app gera um link para
  mandar pelo WhatsApp; o paciente abre, cria a senha, e pronto. Se o
  paciente já tinha conta, recebe um pedido e aceita dentro do app.
- O médico só vê os pacientes vinculados a ele. O paciente pode remover um
  médico quando quiser.

## Cuidados

- **Esqueceu a senha?** Ainda não existe troca por e-mail. Fale com o Pedro.
- **Onde ficam os dados:** nos servidores da Cloudflare, fora do Brasil
  (Estados Unidos). A página de privacidade do app diz isso.
- No celular, use "Adicionar à tela inicial" para o app virar um ícone.

## O app antigo

O arquivo antigo (o `index.html` com o avatar) não está mais no ar. Ele
continua guardado na pasta `legacy/` como base para trazer o avatar e os
cálculos para o app novo.

## Para quem mexe no código

Leia o `CLAUDE.md`. Os planos e decisões técnicas estão em `docs/`.
