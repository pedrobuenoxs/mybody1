/* ===== MOTOR FISIOLOGICO (v21) =============================================
   Cada sistema do corpo tem um modulo: campos de entrada com unidade e faixa,
   uma funcao que calcula a partir deles, e o estado que vai colorir o orgao
   no avatar. Porte fiel de legacy/index.html, FISIO (linhas 8118-8425).

   Diferenca de forma (nao de resultado): no legado, calc(v,hist) lia a idade
   (getAge()), o sexo (profile.sexo) e a hora (Date.now()) de variaveis
   globais. Aqui eles entram explicitos em `ctx`. Os textos sao os mesmos.
   ========================================================================== */
import { numBR, piorStatus, temNum, type Status } from './numero.js';
import { tfgCkdEpi2021, estagioG, categoriaA, KDIGO_RISCO, RISCO_ST, type RiscoKdigo } from './renal.js';
import { classePA, classeFC } from './cardio.js';
import { tendenciaAno, type Registro } from './tendencia.js';
import { classeSpO2, classeFR, gradGOLD } from './resp.js';
import { valorR, fib4, classeFib4, childPugh, meld3 } from './figado.js';
import { meemFaixa, classeRankin, MEEM_ESC } from './neuro.js';

/** Idade em anos (null se desconhecida), sexo biologico como gravado no
 *  perfil ('Feminino' / 'Masculino') e o instante da avaliacao (ms). */
export interface Contexto {
  idade: number | null;
  sexo?: string | null;
  agora: number;
}

export interface Campo {
  k: string;
  rot: string;
  un: string;
  min: number;
  max: number;
  casas: number;
  req?: boolean;
  ph?: string;
  pad?: number;
  coluna?: boolean;
  opcoes?: Array<[number, string]>;
}

/** Valores lidos dos campos: numero, ou null quando vazio. */
export type Valores = Record<string, number | null | undefined>;

export interface Tag { t: string; d: string }

export interface Resultado {
  principal: { val: string; un: string; rot: string } | null;
  serie: number | null;
  serieRot: string | null;
  bruto: Record<string, number | null | undefined>;
  tags: Tag[];
  risco: string | null;
  status: Status;
  conta: string;
  notas: string[];
}

export type Saida = { erro: string } | Resultado;

export interface ModuloFisio {
  titulo: string;
  campos: Campo[];
  fonte: string;
  calc(v: Valores, hist: ReadonlyArray<Registro | null | undefined> | null | undefined, ctx: Contexto): Saida;
}

export type SistemaFisio = 'snc' | 'gastro' | 'resp' | 'cardio' | 'renal';

/** Fonte: legado, `fem=!!(profile&&profile.sexo==='Feminino')`. */
function ehFeminino(ctx: Contexto): boolean {
  return ctx.sexo === 'Feminino';
}

export const FISIO: Record<SistemaFisio, ModuloFisio> = {
  /* ---- neurologico: MEEM (Brucki 2003) e Rankin (van Swieten 1988). Legado 8119 ---- */
  snc: {
    titulo: 'Avaliação neurológica',
    campos: [
      { k: 'meem', rot: 'MEEM (Mini-Exame do Estado Mental)', un: 'de 0 a 30', min: 0, max: 30, casas: 0, ph: 'ex.: 24' },
      { k: 'esc', rot: 'Escolaridade', un: '', min: 0, max: 4, casas: 0,
        opcoes: [[0, 'Analfabeto'], [1, '1 a 4 anos'], [2, '5 a 8 anos'], [3, '9 a 11 anos'], [4, 'Mais de 11']] },
      { k: 'rnk', rot: 'Escala de Rankin modificada', un: '', min: 0, max: 6, casas: 0, coluna: true,
        opcoes: [[0, '0 — sem sintomas'],
          [1, '1 — sintomas, sem incapacidade'],
          [2, '2 — incapacidade leve'],
          [3, '3 — incapacidade moderada'],
          [4, '4 — moderada a grave'],
          [5, '5 — grave, acamado'],
          [6, '6 — óbito']] },
    ],
    fonte: 'MEEM: Folstein 1975, com os valores brasileiros de Brucki e cols., Arq Neuropsiquiatr 2003 (medianas por escolaridade) · Rankin modificada: van Swieten e cols., Stroke 1988',
    calc(v, hist, ctx) {
      if (!temNum(v.meem) && !temNum(v.rnk))
        return { erro: 'Informe o MEEM, a escala de Rankin, ou os dois.' };

      const tags: Tag[] = [], notas: string[] = [];
      let status: Status = 'ok', principal: Resultado['principal'] = null, serie: number | null = null,
        serieRot: string | null = null, conta = '', risco: string | null = null;

      if (temNum(v.meem)) {
        if (!temNum(v.esc))
          return { erro: 'Escolha a escolaridade — no Brasil o MEEM só se interpreta à luz dos anos de estudo.' };
        /* escolaridade fora de 0–4 nao chega aqui pela tela; no legado daria
           TypeError em F.c, e aqui tambem (paridade). */
        const F = meemFaixa(v.meem, v.esc)!;
        tags.push({ t: F.c, d: F.d });
        status = piorStatus(status, F.st);
        principal = { val: numBR(v.meem, 0), un: 'de 30', rot: 'MEEM' };
        serie = v.meem; serieRot = 'MEEM ao longo do tempo (de 0 a 30)';
        conta = 'MEEM ' + numBR(v.meem, 0) + ' contra a mediana de ' + numBR(F.med, F.med % 1 ? 1 : 0) +
          ' para ' + MEEM_ESC[v.esc] + ' (Brucki e cols., 2003)';
        notas.push('Estes valores são MEDIANAS por escolaridade, não pontos de corte: o próprio artigo de Brucki optou por não delimitar corte diagnóstico. Estar abaixo da mediana não fecha diagnóstico, e estar acima não exclui.');
        notas.push('O MEEM é rastreio, não diagnóstico. Demência se diagnostica com história, exame, avaliação funcional e exclusão de causas reversíveis.');
        const T = tendenciaAno(hist, v.meem, ctx.agora);
        if (T && T.porAno <= -1)
          notas.push('O MEEM vem caindo cerca de ' + numBR(Math.abs(T.porAno), 1) + ' ponto(s) por ano — medido ao longo de ' + numBR(T.meses, 0) + ' meses, com ' + T.n + ' avaliações. A queda ao longo do tempo diz mais que um valor isolado.');
        else if (T && T.porAno >= 1)
          notas.push('O MEEM vem subindo cerca de ' + numBR(T.porAno, 1) + ' ponto(s) por ano, ao longo de ' + numBR(T.meses, 0) + ' meses. Vale conferir se houve mudança de examinador ou efeito de aprendizado do teste.');
      }

      if (temNum(v.rnk)) {
        const R = classeRankin(v.rnk)!;
        tags.push({ t: R.c, d: R.d });
        status = piorStatus(status, R.st);
        if (!principal) {
          principal = { val: String(v.rnk), un: 'de 6', rot: 'Rankin modificada' };
          serie = v.rnk; serieRot = 'Rankin modificada ao longo do tempo (0 a 6)';
        }
        if (v.rnk >= 3) risco = 'Rankin ' + v.rnk + ' — dependência para as atividades do dia a dia';
      }

      return { principal, serie, serieRot,
        bruto: { meem: v.meem, rankin: v.rnk },
        tags, risco, status, conta, notas };
    },
  },

  /* ---- figado: R (EASL 2019), FIB-4 (Sterling 2006 / AASLD 2023),
          Child-Pugh (Pugh 1973), MELD 3.0 (Kim 2021). Legado 8176 ---- */
  gastro: {
    titulo: 'Avaliação hepática',
    campos: [
      { k: 'tgp', rot: 'TGP / ALT', un: 'U/L', min: 1, max: 20000, casas: 0, req: true, ph: 'ex.: 68' },
      { k: 'tgo', rot: 'TGO / AST', un: 'U/L', min: 1, max: 20000, casas: 0, ph: 'ex.: 54' },
      { k: 'fa', rot: 'Fosfatase alcalina', un: 'U/L', min: 1, max: 5000, casas: 0, ph: 'ex.: 140' },
      { k: 'ltgp', rot: 'LSN da TGP no seu laboratório', un: 'U/L', min: 5, max: 200, casas: 0, pad: 40 },
      { k: 'lfa', rot: 'LSN da fosfatase alcalina', un: 'U/L', min: 20, max: 500, casas: 0, pad: 120 },
      { k: 'plaq', rot: 'Plaquetas', un: 'mil/mm³', min: 5, max: 1500, casas: 0, ph: 'ex.: 160' },
      { k: 'bt', rot: 'Bilirrubina total', un: 'mg/dL', min: 0.1, max: 60, casas: 2, ph: 'opcional' },
      { k: 'alb', rot: 'Albumina', un: 'g/dL', min: 0.5, max: 6, casas: 1, ph: 'opcional' },
      { k: 'inr', rot: 'INR', un: '', min: 0.5, max: 10, casas: 2, ph: 'opcional' },
      { k: 'nav', rot: 'Sódio', un: 'mEq/L', min: 100, max: 170, casas: 0, ph: 'para o MELD' },
      { k: 'crt', rot: 'Creatinina', un: 'mg/dL', min: 0.1, max: 30, casas: 2, ph: 'para o MELD' },
      { k: 'asc', rot: 'Ascite', un: '', min: 0, max: 2, casas: 0,
        opcoes: [[0, 'Ausente'], [1, 'Leve'], [2, 'Moderada ou refratária']] },
      { k: 'enc', rot: 'Encefalopatia', un: '', min: 0, max: 2, casas: 0,
        opcoes: [[0, 'Ausente'], [1, 'Grau I–II'], [2, 'Grau III–IV']] },
    ],
    fonte: 'Valor R: EASL, lesão hepática por fármacos (2019) · FIB-4: Sterling, Hepatology 2006, com os cortes da AASLD 2023 · Child-Pugh: Pugh, Br J Surg 1973, adaptado ao INR · MELD 3.0: Kim, Gastroenterology 2021 (o que a OPTN usa)',
    calc(v, _hist, ctx) {
      const idade = ctx.idade;
      const fem = ehFeminino(ctx);
      if (!temNum(v.tgp)) return { erro: 'Informe a TGP (ALT) em U/L.' };
      const tgp = v.tgp;

      const tags: Tag[] = [], notas: string[] = [];
      let status: Status = 'ok', principal: Resultado['principal'] = null, serie: number | null = null,
        serieRot: string | null = null, conta = '', risco: string | null = null;

      /* --- padrao da lesao ------------------------------------------ */
      let R = valorR(tgp, v.fa, v.ltgp || 40, v.lfa || 120);
      /* O valor R so quer dizer alguma coisa quando ha lesao: a EASL o usa
         para classificar o padrao de um caso, nao para rotular exames
         normais. Com TGP 45 e FA 140 a conta da 'colestatico', o que seria
         um rotulo sem sentido num exame praticamente normal. */
      if (R && R.vezesTgp <= 1 && R.vezesFa <= 1) R = null;
      if (R) {
        tags.push({ t: R.c, d: R.d });
        conta = 'R = (TGP ' + numBR(tgp, 0) + ' ÷ ' + numBR(v.ltgp || 40, 0) + ') ÷ (FA ' + numBR(v.fa, 0) + ' ÷ ' + numBR(v.lfa || 120, 0) + ') = ' + numBR(R.R, 2);
        if (R.vezesTgp >= 5 || R.vezesFa >= 2) status = piorStatus(status, 'alert');
        else if (R.vezesTgp > 1 || R.vezesFa > 1) status = piorStatus(status, 'warn');
        if (R.vezesTgp >= 5) notas.push('TGP em ' + numBR(R.vezesTgp, 1) + ' vezes o limite superior: pela EASL, já é o patamar que define um caso de lesão hepática por fármaco, se houver exposição.');
        else if (v.bt != null && R.vezesTgp >= 3 && v.bt > 2) notas.push('TGP acima de 3 vezes o limite com bilirrubina acima de 2 mg/dL: é a combinação que a EASL usa como critério de caso, e que a lei de Hy associa a pior prognóstico.');
      } else if (tgp > (v.ltgp || 40)) {
        status = piorStatus(status, 'warn');
        notas.push('Informe a fosfatase alcalina para o app classificar o padrão da lesão (hepatocelular, colestático ou misto).');
      }

      /* --- fibrose --------------------------------------------------- */
      const F = fib4(idade, v.tgo, tgp, v.plaq);
      if (F != null && idade != null && idade >= 18) {
        const CF = classeFib4(F, idade);
        tags.push({ t: CF.c, d: CF.d });
        status = piorStatus(status, CF.st);
        principal = { val: numBR(F, 2), un: '', rot: 'FIB-4' };
        serie = F; serieRot = 'FIB-4 ao longo do tempo';
        conta = (conta ? conta + '  ·  ' : '') + 'FIB-4 = (' + idade + ' × TGO ' + numBR(v.tgo, 0) + ') ÷ (' + numBR(v.plaq, 0) + ' × √' + numBR(tgp, 0) + ') = ' + numBR(F, 2);
        if (idade > 65) notas.push('Acima de 65 anos o FIB-4 perde especificidade, então o corte de baixo risco sobe de 1,3 para 2,0. O corte alto segue 2,67.');
        if (CF.st === 'warn') notas.push('FIB-4 na faixa indeterminada não decide nada sozinho: a AASLD recomenda seguir com elastografia hepática ou com o teste ELF.');
      } else if (F != null && idade != null && idade < 18) {
        notas.push('O FIB-4 foi desenvolvido e validado em adultos; não calculei para menores de 18 anos.');
      } else if (idade == null) {
        notas.push('Preencha a data de nascimento do paciente — o FIB-4 usa a idade.');
      }

      /* --- gravidade da cirrose -------------------------------------- */
      const CP = childPugh(v.bt, v.alb, v.inr, v.asc, v.enc);
      if (CP) {
        tags.push({ t: 'Child-Pugh ' + CP.classe, d: CP.pontos + ' pontos' });
        status = piorStatus(status, CP.st);
        if (CP.duvida) notas.push('INR entre 2,2 e 2,3: é a única faixa em que as fontes do Child-Pugh divergem. Usei o corte mais citado (3 pontos acima de 2,3); pelo StatPearls seria 1 ponto a mais, o que pode mudar a classe.');
        if (!principal) principal = { val: 'Child ' + CP.classe, un: '', rot: CP.pontos + ' pontos' };
      } else if (v.bt != null && v.alb != null && v.inr != null) {
        notas.push('Para o Child-Pugh faltam ascite e encefalopatia — são achados do exame, não do laboratório, por isso o app pergunta.');
      }

      /* --- prognostico na cirrose ------------------------------------ */
      if (idade != null && idade >= 18) {
        const M = meld3(v.bt, v.inr, v.crt, v.alb, v.nav, fem);
        if (M != null) {
          tags.push({ t: 'MELD 3.0 ' + M, d: 'prognóstico em 90 dias' });
          if (M >= 15) status = piorStatus(status, 'alert');
          else if (M >= 11) status = piorStatus(status, 'warn');
          risco = 'MELD 3.0 de ' + M + (M >= 15 ? ' — a partir de 15 o transplante costuma passar a trazer benefício de sobrevida' : '');
          /* M != null garante crt e nav presentes (podem ser NaN, como no legado) */
          if (v.crt! > 3) notas.push('Creatinina acima de 3,0 mg/dL entra no MELD como 3,0 — é o teto da equação.');
          if (v.nav! < 125 || v.nav! > 137) notas.push('O sódio entra no MELD limitado à faixa de 125 a 137 mEq/L.');
        }
      } else if (idade != null && idade < 18) {
        notas.push('O MELD 3.0 que implementei é o de 18 anos ou mais. Existe uma equação para 12 a 17 anos, mas eu não consegui confirmá-la em fonte primária e preferi não arriscar.');
      }

      if (!principal) {
        principal = { val: numBR(tgp, 0), un: 'U/L', rot: 'TGP' };
        serie = tgp; serieRot = 'TGP ao longo do tempo (U/L)';
      }
      notas.push('Transaminases normais não excluem doença hepática: boa parte da cirrose compensada cursa com enzimas normais.');

      return { principal, serie, serieRot,
        bruto: { fib4: F, meld: (idade != null && idade >= 18) ? meld3(v.bt, v.inr, v.crt, v.alb, v.nav, fem) : null,
          child: CP ? CP.pontos : null, R: R ? R.R : null },
        tags, risco, status, conta, notas };
    },
  },

  /* ---- pulmao: SpO2, FR, espirometria (GOLD). Legado 8277 ---- */
  resp: {
    titulo: 'Avaliação respiratória',
    campos: [
      { k: 'spo2', rot: 'Saturação de O₂', un: '%', min: 50, max: 100, casas: 0, req: true, ph: 'ex.: 96' },
      { k: 'fr', rot: 'Frequência respiratória', un: 'irpm', min: 5, max: 60, casas: 0, ph: 'opcional' },
      { k: 'rel', rot: 'VEF₁/CVF pós-BD', un: '0 a 1', min: 0.1, max: 1, casas: 2, ph: 'ex.: 0,62' },
      { k: 'vef1', rot: 'VEF₁ (% do previsto)', un: '%', min: 10, max: 160, casas: 0, ph: 'ex.: 54' },
      { k: 'cvf', rot: 'CVF (% do previsto)', un: '%', min: 10, max: 160, casas: 0, ph: 'ex.: 88' },
    ],
    fonte: 'Graduação GOLD (VEF₁ % do previsto, com VEF₁/CVF < 0,70 pós-broncodilatador). Percentuais do previsto conforme o laudo da espirometria.',
    calc(v, hist, ctx) {
      const S = classeSpO2(v.spo2);
      if (!S) return { erro: 'Informe a saturação de oxigênio.' };
      const spo2 = v.spo2 as number;
      const F = classeFR(v.fr);

      const tags: Tag[] = [{ t: S.c, d: S.d }], notas: string[] = [];
      let st: Status = S.st;
      if (F) { tags.push({ t: F.c, d: F.d }); st = piorStatus(st, F.st); }

      if (temNum(v.rel)) {
        if (v.rel < 0.70) {
          if (!temNum(v.vef1))
            return { erro: 'Com VEF₁/CVF abaixo de 0,70, informe também o VEF₁ em percentual do previsto para graduar.' };
          const espiro = gradGOLD(v.vef1);
          tags.push({ t: 'Obstrutivo', d: 'VEF₁/CVF ' + numBR(v.rel, 2) });
          tags.push({ t: espiro.c, d: espiro.d });
          st = piorStatus(st, espiro.st);
        } else if (temNum(v.cvf) && v.cvf < 80) {
          tags.push({ t: 'Sugere restrição', d: 'relação preservada com CVF ' + numBR(v.cvf, 0) + '%' });
          st = piorStatus(st, 'warn');
          notas.push('Restrição não se confirma por espirometria: é preciso medir volumes pulmonares (capacidade pulmonar total). Aqui fica só a suspeita.');
        } else {
          tags.push({ t: 'Sem distúrbio', d: 'relação e CVF preservadas' });
        }
        notas.push('A razão fixa de 0,70 é o critério GOLD. ATS/ERS e a SBPT recomendam o limite inferior da normalidade, que diverge nos extremos de idade — a razão fixa subestima obstrução no jovem e superestima no idoso.');
        notas.push('A graduação GOLD vale para espirometria pós-broncodilatador.');
      }

      notas.push('Oxímetro de dedo perde precisão com má perfusão, esmalte, e tende a superestimar a saturação em pele mais pigmentada.');

      const T = tendenciaAno(hist, spo2, ctx.agora);
      let risco: string | null = null;
      if (T && Math.abs(T.porAno) >= 0.8)
        risco = 'SpO₂ ' + (T.porAno > 0 ? 'subindo' : 'caindo') + ' cerca de ' + numBR(Math.abs(T.porAno), 1) + ' ponto por ano, ao longo de ' + numBR(T.meses, 0) + ' meses';

      const conta = 'SpO₂ ' + numBR(spo2, 0) + '% — normal ≥ 95, limítrofe 91 a 94, hipoxemia ≤ 90.' +
        (F ? ('   ·   FR ' + numBR(v.fr, 0) + ' irpm — normal 12 a 20.') : '') +
        (temNum(v.rel) ? ('   ·   VEF₁/CVF ' + numBR(v.rel, 2) + (v.rel < 0.70 ? ' < 0,70 → obstrução; graduação pelo VEF₁ ' + numBR(v.vef1, 0) + '% do previsto.' : ' ≥ 0,70 → sem obstrução.')) : '');

      return {
        principal: { val: numBR(spo2, 0), un: '%', rot: 'Saturação de oxigênio' },
        serie: spo2, serieRot: 'Saturação de O₂ ao longo do tempo (%)',
        bruto: { spo2: v.spo2, fr: v.fr, rel: v.rel, vef1: v.vef1, cvf: v.cvf },
        tags, risco, status: st, conta, notas,
      };
    },
  },

  /* ---- pressao arterial: Diretriz Brasileira de HA 2025. Legado 8333 ---- */
  cardio: {
    titulo: 'Avaliação da pressão arterial',
    campos: [
      { k: 'pas', rot: 'Pressão sistólica', un: 'mmHg', min: 50, max: 300, casas: 0, req: true, ph: 'ex.: 150' },
      { k: 'pad', rot: 'Pressão diastólica', un: 'mmHg', min: 30, max: 200, casas: 0, req: true, ph: 'ex.: 95' },
      { k: 'fc', rot: 'Frequência cardíaca', un: 'bpm', min: 20, max: 250, casas: 0, ph: 'opcional' },
    ],
    fonte: 'Diretriz Brasileira de Hipertensão Arterial 2025 (Sociedade Brasileira de Cardiologia)',
    calc(v) {
      const pas = v.pas, pad = v.pad;
      if (!temNum(pas)) return { erro: 'Informe a pressão sistólica.' };
      if (!temNum(pad)) return { erro: 'Informe a pressão diastólica.' };
      if (pad >= pas) return { erro: 'A diastólica (' + numBR(pad, 0) + ') precisa ser menor que a sistólica (' + numBR(pas, 0) + '). Confira se os dois valores não foram trocados.' };

      const C = classePA(pas, pad);
      /* PAM = PAD + (PAS − PAD)/3; pressao de pulso = PAS − PAD (mmHg) */
      const pam = pad + (pas - pad) / 3, pp = pas - pad;
      const F = classeFC(v.fc);

      const tags: Tag[] = [{ t: C.c, d: C.d }];
      if (pas >= 140 && pad < 90) tags.push({ t: 'Sistólica isolada', d: 'sistólica alta com diastólica normal' });
      if (F) tags.push({ t: F.c, d: F.d });

      const notas: string[] = [];
      notas.push('Uma medida de consultório não fecha diagnóstico: a diretriz pede medidas repetidas em dias diferentes e, quando possível, confirmação por MAPA ou MRPA.');
      if (pas >= 180 || pad >= 110) notas.push('Valores nesta faixa pedem avaliação do paciente agora. Crise hipertensiva se define pelo quadro clínico, não pelo número isolado.');
      if (pp >= 60) notas.push('Pressão de pulso de ' + numBR(pp, 0) + ' mmHg — pressão de pulso alargada costuma acompanhar rigidez arterial, sobretudo no idoso.');
      notas.push('Cor do órgão: normal fica em dia, pré-hipertensão fica em acompanhar, e qualquer estágio de hipertensão fica em atenção.');

      const conta = 'PAM = PAD + (PAS − PAD)/3 = ' + numBR(pad, 0) + ' + (' + numBR(pas, 0) + ' − ' + numBR(pad, 0) + ')/3 = ' + numBR(pam, 0) + ' mmHg' +
        '   ·   Pressão de pulso = PAS − PAD = ' + numBR(pas, 0) + ' − ' + numBR(pad, 0) + ' = ' + numBR(pp, 0) + ' mmHg' +
        '   ·   Classificação pelo maior entre sistólica e diastólica.';

      return {
        principal: { val: numBR(pas, 0) + '/' + numBR(pad, 0), un: 'mmHg', rot: 'Pressão arterial de consultório' },
        serie: pas, serieRot: 'Pressão sistólica ao longo do tempo (mmHg)',
        bruto: { pas, pad, pam, pp },
        tags,
        risco: 'PAM ' + numBR(pam, 0) + ' mmHg · pressão de pulso ' + numBR(pp, 0) + ' mmHg',
        status: C.st, conta, notas,
      };
    },
  },

  /* ---- rim: CKD-EPI 2021 (NIDDK), G/A e risco KDIGO 2012. Legado 8375 ---- */
  renal: {
    titulo: 'Avaliação da função renal',
    campos: [
      { k: 'creat', rot: 'Creatinina sérica', un: 'mg/dL', min: 0.1, max: 30, casas: 2, req: true,
        ph: 'ex.: 1,40' },
      { k: 'rac', rot: 'Albumina/creatinina urinária', un: 'mg/g', min: 0, max: 20000, casas: 0,
        ph: 'opcional' },
    ],
    fonte: 'CKD-EPI 2021 (NIDDK/NIH) · estágios e risco KDIGO (National Kidney Foundation)',
    calc(v, hist, ctx) {
      const idade = ctx.idade;
      const fem = ehFeminino(ctx);
      if (idade == null) return { erro: 'Preencha a data de nascimento do paciente — a equação usa a idade.' };
      if (idade < 18) return { erro: 'A CKD-EPI 2021 é validada para adultos (18 anos ou mais). Para crianças e adolescentes a equação é outra.' };
      if (!ctx.sexo) return { erro: 'Preencha o sexo biológico do paciente — a equação usa esse dado.' };
      const creat = v.creat;
      if (!temNum(creat) || creat <= 0) return { erro: 'Informe a creatinina sérica em mg/dL.' };

      const tfg = tfgCkdEpi2021(creat, idade, fem);
      const G = estagioG(tfg), A = categoriaA(v.rac);
      let risco: RiscoKdigo | null = null, status: Status;
      const T = tendenciaAno(hist, tfg, ctx.agora);

      if (A) { risco = KDIGO_RISCO[G.c][A.c]; status = RISCO_ST[risco]; }
      else { status = (G.c === 'G1' || G.c === 'G2') ? 'ok' : ((G.c === 'G4' || G.c === 'G5') ? 'alert' : 'warn'); }

      const k = fem ? 0.7 : 0.9, a = fem ? -0.241 : -0.302;
      const conta = 'TFGe = 142 × min(' + numBR(creat, 2) + '/' + numBR(k, 1) + ' ; 1)^' + numBR(a, 3) +
        ' × max(' + numBR(creat, 2) + '/' + numBR(k, 1) + ' ; 1)^−1,200' +
        ' × 0,9938^' + idade + (fem ? ' × 1,012' : '') +
        '  —  ' + (fem ? 'mulher' : 'homem') + ', ' + idade + ' anos';

      const notas: string[] = [];
      if (T && T.porAno < 0 && Math.abs(T.porAno) >= 5)
        notas.push('A TFG vem caindo cerca de ' + numBR(Math.abs(T.porAno), 1) + ' mL/min/1,73 m² por ano — medido ao longo de ' + numBR(T.meses, 0) + ' meses, com ' + T.n + ' avaliações. O KDIGO chama de progressão rápida uma queda maior que 5 por ano.');
      else if (T && Math.abs(T.porAno) >= 1)
        notas.push('A TFG vem ' + (T.porAno > 0 ? 'subindo' : 'caindo') + ' cerca de ' + numBR(Math.abs(T.porAno), 1) + ' mL/min/1,73 m² por ano — medido ao longo de ' + numBR(T.meses, 0) + ' meses, com ' + T.n + ' avaliações.');
      if (!A) notas.push('Sem albuminúria informada: o risco KDIGO precisa das duas categorias (G e A). O estado acima vem só do estágio G.');
      notas.push('Um valor isolado não fecha doença renal crônica — o critério KDIGO pede alteração mantida por pelo menos 3 meses.');
      if (G.c === 'G1' || G.c === 'G2') notas.push('Sem sinal de lesão renal, G1 e G2 isolados não caracterizam DRC.');

      return {
        principal: { val: numBR(tfg, 0), un: 'mL/min/1,73 m²', rot: 'TFG estimada' },
        serie: tfg, serieRot: 'TFG estimada ao longo do tempo (mL/min/1,73 m²)',
        bruto: { tfg },
        tags: [{ t: G.c, d: G.d } as Tag].concat(A ? [{ t: A.c, d: A.d }] : []),
        risco: risco ? ('Risco KDIGO ' + risco) : null,
        status, conta, notas,
      };
    },
  },
};
