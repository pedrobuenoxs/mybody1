/* MYBODY: ponte entre o prontuario do app antigo (legacy/index.html) e o
   servidor. Roda ANTES do app antigo.

   O app antigo guarda tudo no localStorage, um "pacote" por paciente
   (mybody_pt_<id>). Esta ponte:
   1. busca a ficha em /api/prontuario/<id> e poe o pacote no localStorage
      (apagando o que houver de qualquer outro paciente);
   2. liga o "modo local" do app antigo (sem Firebase, sem tela de login);
   3. quando o app grava o pacote, manda as chaves que mudaram para o
      servidor, e mostra "Salvo" / "Salvando…" no canto da tela.

   Quem decide o que cada um pode ver e gravar e o servidor. */
(function () {
  "use strict";

  var id = new URLSearchParams(location.search).get("p");
  if (!id) {
    location.replace("/");
    return;
  }
  var PACOTE = "mybody_pt_" + id;

  /* 1. busca a ficha (sincrono de proposito: o app antigo le o
     localStorage assim que comeca) */
  var x = new XMLHttpRequest();
  x.open("GET", "/api/prontuario/" + encodeURIComponent(id), false);
  try {
    x.send();
  } catch (e) {}
  if (x.status === 401) {
    location.replace("/entrar");
    return;
  }
  if (x.status !== 200) {
    location.replace("/");
    return;
  }
  var ficha = JSON.parse(x.responseText);

  var set = Storage.prototype.setItem;
  function limpa() {
    for (var i = localStorage.length - 1; i >= 0; i--) {
      var k = localStorage.key(i);
      if (k && k.indexOf("mybody_") === 0) localStorage.removeItem(k);
    }
  }
  limpa();
  set.call(localStorage, "mybody_local_v1", "1");
  set.call(localStorage, PACOTE, JSON.stringify(ficha.dados || {}));
  set.call(localStorage, "mybody_pts_v1", JSON.stringify([{ id: id, nome: ficha.nome }]));

  /* 3. salvar: so as chaves que mudaram desde o ultimo envio */
  var enviado = {};
  for (var k0 in ficha.dados) enviado[k0] = ficha.dados[k0];
  var pendente = null,
    timer = null,
    enviando = false,
    espera = 1000;

  Storage.prototype.setItem = function (k, v) {
    set.call(this, k, v);
    if (k === PACOTE) {
      pendente = v;
      clearTimeout(timer);
      timer = setTimeout(envia, 700);
    }
  };

  function mudou(pacote) {
    var o = {},
      n = 0;
    for (var k in pacote) {
      if (k.indexOf("mybody_") !== 0 || typeof pacote[k] !== "string") continue;
      if (enviado[k] !== pacote[k]) {
        o[k] = pacote[k];
        n++;
      }
    }
    return n ? o : null;
  }

  function envia() {
    if (enviando || pendente == null) return;
    var pacote;
    try {
      pacote = JSON.parse(pendente);
    } catch (e) {
      pendente = null;
      return;
    }
    pendente = null;
    var dados = mudou(pacote);
    if (!dados) {
      aviso("ok");
      return;
    }
    enviando = true;
    aviso("salvando");
    fetch("/api/prontuario/" + encodeURIComponent(id), {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dados: dados }),
    })
      .then(function (r) {
        enviando = false;
        if (r.ok) {
          for (var k in dados) enviado[k] = dados[k];
          espera = 1000;
          aviso("ok");
          if (pendente != null) envia();
          return;
        }
        if (r.status === 401) return aviso("sessao");
        if (r.status === 413) return aviso("grande");
        throw new Error(String(r.status));
      })
      .catch(function () {
        enviando = false;
        /* sem internet ou falha: tenta de novo, cada vez esperando mais */
        if (pendente == null) pendente = JSON.stringify(pacote);
        aviso("erro");
        espera = Math.min(espera * 2, 30000);
        clearTimeout(timer);
        timer = setTimeout(envia, espera);
      });
  }

  function salvo() {
    return pendente == null && !enviando;
  }

  /* aviso no canto da tela */
  var TEXTOS = {
    ok: "Salvo ✓",
    salvando: "Salvando…",
    erro: "Sem conexão: tentando salvar de novo…",
    sessao: "Sua sessão expirou. Entre de novo para salvar.",
    grande: "Não coube: fotos demais nesta ficha. Apague alguma foto.",
  };
  var caixa = null,
    some = null;
  function aviso(tipo) {
    if (!document.body) return;
    if (!caixa) {
      caixa = document.createElement("div");
      caixa.style.cssText =
        "position:fixed;top:calc(env(safe-area-inset-top) + 6px);left:50%;transform:translateX(-50%);z-index:9998;pointer-events:none;padding:6px 12px;border-radius:999px;" +
        "font:600 12px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.12);transition:opacity .4s";
      document.body.appendChild(caixa);
    }
    var ruim = tipo === "erro" || tipo === "sessao" || tipo === "grande";
    caixa.textContent = TEXTOS[tipo];
    caixa.style.background = ruim ? "#b00500" : "#fff";
    caixa.style.color = ruim ? "#fff" : "#16242c";
    caixa.style.opacity = "1";
    clearTimeout(some);
    if (tipo === "ok") some = setTimeout(function () { caixa.style.opacity = "0"; }, 1500);
    if (tipo === "sessao") {
      caixa.style.pointerEvents = "auto";
      caixa.onclick = function () { location.href = "/entrar"; };
    }
  }

  /* fechar a aba com algo por salvar: o navegador pergunta */
  window.addEventListener("beforeunload", function (e) {
    if (!salvo()) {
      envia();
      e.preventDefault();
      e.returnValue = "";
    }
  });

  /* o que o app antigo (com os remendos do build) chama */
  window.MYBODY_PRONTUARIO = {
    id: id,
    nome: ficha.nome,
    papel: ficha.papel,
    /* volta para o app novo depois de salvar tudo; apaga a ficha deste aparelho */
    voltar: function () {
      var tentativas = 0;
      (function espera_salvar() {
        envia();
        if (salvo() || tentativas++ > 40) {
          if (salvo()) limpa();
          location.href = "/";
          return;
        }
        setTimeout(espera_salvar, 150);
      })();
    },
  };

  /* paciente: avisa que ve tudo, mas o prontuario e o medico quem registra */
  if (ficha.papel === "paciente") {
    document.addEventListener("DOMContentLoaded", function () {
      var b = document.createElement("div");
      b.textContent = "Exames, remédios e consultas são registrados pelo seu médico.";
      b.style.cssText =
        "position:fixed;left:0;right:0;bottom:0;z-index:9997;background:#16242c;color:#fff;text-align:center;" +
        "font:12px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;padding:6px 10px calc(env(safe-area-inset-bottom) + 6px);opacity:.92";
      b.onclick = function () { b.remove(); };
      document.body.appendChild(b);
      setTimeout(function () { b.remove(); }, 7000);
    });
  }
})();
