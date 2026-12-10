# MYBODY

Endereço: **https://mybody.pedrobuenoxs.com**

## O que mudou

O app é o mesmo que você conhece: mesmas telas, mesmos cálculos, mesmo
avatar. Mudou só onde as fichas ficam guardadas.

- **Antes:** Firebase (Google), com aquela configuração de domínios
  autorizados que travava a entrada.
- **Agora:** Cloudflare. Não tem nada para configurar: é abrir o endereço e
  entrar.

## Primeiro acesso (uma vez só)

1. Abra **https://mybody.pedrobuenoxs.com/legacy/?criar=1**
2. Toque em "Não tenho conta ainda — criar conta".
3. Use seu e-mail e uma senha de pelo menos 8 caracteres.

**A primeira conta criada vira a dona do app.** Depois dela o cadastro
fecha sozinho: ninguém mais consegue criar conta, nem com o `?criar=1`.

## No dia a dia

- Entre pelo endereço normal: https://mybody.pedrobuenoxs.com
- No celular, use "Adicionar à tela inicial" para virar um ícone.
- **Sem internet** o app continua funcionando. O que você registrar fica no
  aparelho e sobe sozinho quando a conexão voltar.
- Em outro aparelho, é só entrar com o mesmo e-mail e senha: os pacientes
  aparecem.

## Cuidados

- **Não edite o mesmo paciente em dois aparelhos ao mesmo tempo.** Vale a
  última gravação, e a do outro aparelho se perde.
- **Esqueceu a senha?** Ainda não existe troca por e-mail. Fale com o Pedro.
- **Onde ficam os dados:** nos servidores da Cloudflare, nos Estados Unidos.
  O aviso de privacidade do app já diz isso.

## Para quem mexe no código

Leia o `CLAUDE.md`. Os planos e decisões técnicas estão em `docs/`.
