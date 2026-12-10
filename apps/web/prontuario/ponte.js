/* MYBODY: ponte entre o prontuario do app antigo (legacy/index.html) e o
   servidor. Roda ANTES do app antigo.

   O build troca o localStorage do app antigo pelo sessionStorage: a ficha
   aberta fica na memoria DESTA aba, e duas abas com fichas diferentes nao
   se misturam. Esta ponte:
   1. apaga qualquer ficha que tenha ficado no aparelho;
   2. busca a ficha em /api/prontuario/<id> e a poe na memoria da aba, no
      "modo local" do app antigo (sem Firebase, sem tela de login);
   3. quando o app grava, manda para o servidor as chaves que mudaram, e
      mostra "Salvo" / "Salvando…" no alto da tela.

   Quem decide o que cada um pode ver e gravar e o servidor. */
(function () {
  "use strict";

  var LS = window.sessionStorage;
  /* as chaves da ficha (iguais a CHAVES em apps/api/src/prontuario.ts) */
  var CHAVES = [
    "mybody_profile",
    "mybody_systems_v1",
    "mybody_clinical_v1",
    "mybody_exams_v1",
    "mybody_gyneco",
    "mybody_mood_v1",
    "mybody_checkin_last",
    "mybody_onbmed",
    "mybody_achados_v1",
    "mybody_fotos_v1",
  ];
  var MAX_BYTES = 1900000; /* limite do servidor por chave */

  function limpa() {
    [window.localStorage, window.sessionStorage].forEach(function (s) {
      try {
        for (var i = s.length - 1; i >= 0; i--) {
          var k = s.key(i);
          if (k && k.indexOf("mybody_") === 0) s.removeItem(k);
        }
      } catch (e) {}
    });
    /* anexos de exame de versoes antigas */
    try {
      indexedDB.deleteDatabase("mybody_files");
    } catch (e) {}
  }

  /* 1. nada de ficha anterior no aparelho, aconteca o que acontecer depois */
  limpa();

  var id = new URLSearchParams(location.search).get("p");
  if (!id) {
    location.replace("/");
    return;
  }

  /* 2. busca a ficha (sincrono de proposito: o app antigo le a memoria
     assim que comeca) */
  var x = new XMLHttpRequest();
  x.open("GET", "/api/prontuario/" + encodeURIComponent(id), false);
  try {
    x.send();
  } catch (e) {}
  if (x.status === 401) {
    location.replace("/entrar");
    return;
  }
  var ficha = null;
  try {
    ficha = x.status === 200 ? JSON.parse(x.responseText) : null;
  } catch (e) {}
  if (!ficha || !ficha.dados) {
    location.replace("/");
    return;
  }

  var set = Storage.prototype.setItem;
  set.call(LS, "mybody_local_v1", "1");
  set.call(LS, "mybody_pt_" + id, JSON.stringify(ficha.dados));
  set.call(LS, "mybody_pts_v1", JSON.stringify([{ id: id, nome: ficha.nome }]));

  /* 3. salvar. "enviado" e o que o servidor ja confirmou; o que estiver
     diferente na memoria da aba ainda falta salvar. */
  var enviado = {};
  CHAVES.forEach(function (k) {
    if (typeof ficha.dados[k] === "string") enviado[k] = ficha.dados[k];
  });
  var timer = null,
    enviando = false,
    espera = 1000,
    estado = "ok";

  function bytes(s) {
    try {
      return new Blob([s]).size;
    } catch (e) {
      return s.length * 3;
    }
  }
  /* as chaves que mudaram e cabem no servidor; "grande" se alguma nao coube */
  function falta() {
    var o = {},
      n = 0,
      grande = false;
    CHAVES.forEach(function (k) {
      var v = LS.getItem(k);
      if (v == null || v === enviado[k]) return;
      if (bytes(v) > MAX_BYTES) {
        grande = true;
        return;
      }
      o[k] = v;
      n++;
    });
    return { dados: o, n: n, grande: grande };
  }
  function salvo() {
    var f = falta();
    return !enviando && f.n === 0 && !f.grande;
  }

  Storage.prototype.setItem = function (k, v) {
    set.call(this, k, v);
    if (this === LS && CHAVES.indexOf(k) >= 0) {
      clearTimeout(timer);
      timer = setTimeout(envia, 700);
    }
  };

  function envia(aoSair) {
    if (enviando) return;
    var f = falta();
    if (f.n === 0) {
      aviso(f.grande ? "grande" : "ok");
      return;
    }
    var corpo = JSON.stringify({ dados: f.dados });
    var url = "/api/prontuario/" + encodeURIComponent(id);
    var op = { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: corpo };
    /* fechando a aba: keepalive deixa o envio terminar (so ate 64 KB) */
    if (aoSair) {
      if (corpo.length < 60000) {
        op.keepalive = true;
        try {
          fetch(url, op);
        } catch (e) {}
      }
      return;
    }
    enviando = true;
    aviso("salvando");
    fetch(url, op)
      .then(function (r) {
        return r
          .json()
          .catch(function () {
            return {};
          })
          .then(function (j) {
            enviando = false;
            if (r.ok) {
              for (var k in f.dados) enviado[k] = f.dados[k];
              espera = 1000;
              var ignoradas = (j && j.ignoradas) || [];
              if (ignoradas.length) aviso("so-medico");
              else aviso(f.grande ? "grande" : "ok");
              if (falta().n) envia();
              return;
            }
            if (r.status === 401) return aviso("sessao");
            if (r.status === 413) return aviso("grande");
            throw new Error(String(r.status));
          });
      })
      .catch(function () {
        enviando = false;
        /* sem internet ou falha: tenta de novo, cada vez esperando mais */
        aviso("erro");
        espera = Math.min(espera * 2, 30000);
        clearTimeout(timer);
        timer = setTimeout(envia, espera);
      });
  }

  /* aviso no alto da tela */
  var TEXTOS = {
    ok: "Salvo ✓",
    salvando: "Salvando…",
    erro: "Sem conexão: tentando salvar de novo…",
    sessao: "Sua sessão expirou: nada se perdeu nesta aba. Toque aqui para entrar de novo em outra aba.",
    grande: "Não coube: fotos demais nesta ficha. Apague alguma foto.",
    "so-medico": "Exames, remédios e consultas só o médico registra: isso não foi salvo.",
  };
  var caixa = null,
    some = null;
  function aviso(tipo) {
    estado = tipo;
    if (!document.body) return;
    if (!caixa) {
      caixa = document.createElement("div");
      caixa.style.cssText =
        "position:fixed;top:calc(env(safe-area-inset-top) + 6px);left:50%;transform:translateX(-50%);z-index:9998;pointer-events:none;" +
        "max-width:90vw;text-align:center;padding:6px 12px;border-radius:16px;" +
        "font:600 12px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.12);transition:opacity .4s";
      document.body.appendChild(caixa);
    }
    var ruim = tipo !== "ok" && tipo !== "salvando";
    caixa.textContent = TEXTOS[tipo];
    caixa.style.background = ruim ? "#b00500" : "#fff";
    caixa.style.color = ruim ? "#fff" : "#16242c";
    caixa.style.opacity = "1";
    caixa.style.pointerEvents = tipo === "sessao" ? "auto" : "none";
    caixa.onclick = tipo === "sessao" ? function () { window.open("/entrar", "_blank"); } : null;
    clearTimeout(some);
    if (tipo === "ok") some = setTimeout(function () { caixa.style.opacity = "0"; }, 1500);
    if (tipo === "so-medico") some = setTimeout(function () { aviso("ok"); }, 5000);
  }
  /* voltou a ter sessao (entrou em outra aba): tenta salvar de novo */
  window.addEventListener("focus", function () {
    if (estado === "sessao" || estado === "erro") envia();
  });

  /* fechando a aba com algo por salvar: tenta mandar, e o navegador pergunta */
  window.addEventListener("beforeunload", function (e) {
    if (!salvo()) {
      envia(true);
      e.preventDefault();
      e.returnValue = "";
    }
  });
  window.addEventListener("pagehide", function () {
    if (!salvo()) envia(true);
  });

  /* anexos de exame (PDF/foto): vao direto para o servidor, nada no aparelho */
  function urlArquivo(chave) {
    return "/api/prontuario/" + encodeURIComponent(id) + "/arquivos/" + encodeURIComponent(chave);
  }
  var arquivo = {
    guarda: function (chave, blob, cb) {
      if (ficha.papel !== "medico") return cb(false);
      /* a mesma lista do servidor (TIPOS_ARQUIVO em apps/api/src/prontuario.ts) */
      if (!/^(application\/pdf|image\/(jpeg|png|webp|heic|heif|gif))$/.test(blob.type || "")) {
        alert("Só dá para anexar PDF ou foto (JPG, PNG, HEIC).");
        return cb(false);
      }
      fetch(urlArquivo(chave), { method: "PUT", body: blob, headers: { "Content-Type": blob.type || "application/octet-stream" }, credentials: "same-origin" })
        .then(function (r) {
          if (r.status === 401) aviso("sessao");
          cb(r.ok);
        })
        .catch(function () {
          cb(false);
        });
    },
    le: function (chave, cb) {
      fetch(urlArquivo(chave), { credentials: "same-origin" })
        .then(function (r) {
          return r.ok ? r.blob() : null;
        })
        .then(cb)
        .catch(function () {
          cb(null);
        });
    },
    /* nao apaga daqui: o servidor apaga o anexo quando o exame sai da
       lista salva (assim um salvamento que falha nao perde o arquivo) */
    apaga: function () {},
  };

  /* o que o app antigo (com os remendos do build) chama */
  window.MYBODY_PRONTUARIO = {
    id: id,
    nome: ficha.nome,
    papel: ficha.papel,
    arquivo: arquivo,
    /* volta para o app novo depois de salvar tudo; so entao apaga a ficha da aba */
    voltar: function () {
      var inicio = Date.now();
      clearTimeout(timer);
      envia();
      (function espera_salvar() {
        if (salvo()) {
          limpa();
          location.href = "/";
          return;
        }
        if (Date.now() - inicio > 6000) {
          if (!confirm("Algumas alterações ainda não foram salvas no servidor. Sair mesmo assim e perder essas alterações?")) return;
          limpa();
          location.href = "/";
          return;
        }
        if (!enviando && estado !== "sessao" && estado !== "grande") envia();
        setTimeout(espera_salvar, 200);
      })();
    },
  };

  /* O que cada papel ve. O app antigo foi feito para uma pessoa so; aqui o
     medico escreve o prontuario e o paciente le, e escreve so o dia a dia
     (humor, ciclo, seus dados). Os controles ficam na pagina, escondidos:
     o app antigo liga eventos neles. */
  var PAPEL_CSS = [
    /* os dois: versao no rodape, clima (desligado) */
    ".vtag,.sec:has(> .weatherbox){display:none!important}",
    /* paciente: nada de formulario do prontuario */
    "html[data-papel=paciente] #examesBody .sec:has(#exNome)," +
      "html[data-papel=paciente] .addrow," +
      "html[data-papel=paciente] #examesBody button.del," +
      "html[data-papel=paciente] #condBody button.del," +
      "html[data-papel=paciente] #sheetBody button.del," +
      "html[data-papel=paciente] #sheetBody .fisop," +
      "html[data-papel=paciente] #sheetBody .fisin," +
      "html[data-papel=paciente] #fisErr," +
      "html[data-papel=paciente] #sheetBody .sform," +
      "html[data-papel=paciente] #sheetBody .seclab:has(+ .fisop)," +
      "html[data-papel=paciente] #sheetBody .seclab:has(+ .fisin)," +
      "html[data-papel=paciente] #sheetBody .seclab:has(+ .sform)," +
      "html[data-papel=paciente] #sheetBody .seclab:has(+ .note + .sform)," +
      "html[data-papel=paciente] #sheetBody .note:has(+ .sform)," +
      "html[data-papel=paciente] #sseg," +
      "html[data-papel=paciente] #sheetBody .seclab:has(+ #sseg)," +
      "html[data-papel=paciente] .fisman," +
      "html[data-papel=paciente] #sheetBody .fisent" +
      "{display:none!important}",
    /* medico: nao marca humor pelo paciente; o ciclo e do paciente */
    "html[data-papel=medico] #humorBody .sec:has(.moodrow)," +
      "html[data-papel=medico] #cicloSave" +
      "{display:none!important}",
    "html[data-papel=medico] #lmp,html[data-papel=medico] #cyc,html[data-papel=medico] #per{pointer-events:none;opacity:.75}",
  ].join("\n");
  document.documentElement.dataset.papel = ficha.papel;
  var estilo = document.createElement("style");
  estilo.textContent = PAPEL_CSS;
  document.head.appendChild(estilo);
  document.addEventListener("DOMContentLoaded", function () {
    var v = document.querySelector(".mb-voltar");
    if (v && ficha.papel === "paciente") v.textContent = "Início";
  });

  /* paciente: avisa que ve tudo, mas o prontuario e o medico quem registra */
  if (ficha.papel === "paciente") {
    document.addEventListener("DOMContentLoaded", function () {
      var b = document.createElement("div");
      b.textContent = "Exames, remédios e medições são registrados pelo seu médico. Você registra seu humor e seu ciclo.";
      b.style.cssText =
        "position:fixed;left:0;right:0;bottom:0;z-index:9997;background:#16242c;color:#fff;text-align:center;" +
        "font:12px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;padding:6px 10px calc(env(safe-area-inset-bottom) + 6px);opacity:.92";
      b.onclick = function () { b.remove(); };
      document.body.appendChild(b);
      setTimeout(function () { b.remove(); }, 7000);
    });
  }
})();
