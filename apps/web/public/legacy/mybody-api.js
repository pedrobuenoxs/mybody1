/* MYBODY: ponte entre o app antigo e o servidor novo (Cloudflare).

   O app antigo foi escrito para o Firebase: ele chama firebase.auth() e
   firebase.firestore(). Em vez de reescrever o app, este arquivo imita
   SO a parte do Firebase que o app usa, e por baixo fala com /api.
   Assim o comportamento do app (mensagens, protecoes contra perder
   consulta) fica exatamente o mesmo.

   Mapa:
     users/{uid}                       -> /api/dados/registro
     users/{uid}/pacientes/{id}        -> /api/dados/pacientes/{id}
     auth: entrar / criar / sair       -> /api/auth/* (Better Auth)

   Os erros voltam com os mesmos codigos do Firebase (auth/...), para o
   authMsg() do app continuar traduzindo em portugues. */
(function () {
  "use strict";

  var CACHE = "mybodyauth_user"; /* fora do prefixo mybody_ de proposito: nao entra no backup */

  function erro(code, msg) {
    var e = new Error(msg || code);
    e.code = code;
    return e;
  }

  function api(metodo, caminho, corpo, extra) {
    var op = { method: metodo, credentials: "same-origin", headers: {} };
    if (corpo !== undefined) {
      op.headers["Content-Type"] = "application/json";
      op.body = JSON.stringify(corpo);
      /* keepalive deixa o envio terminar mesmo se a aba fechar,
         mas so vale para pacotes pequenos (limite do navegador: 64 KB) */
      if (extra && extra.keepalive && op.body.length < 60000) op.keepalive = true;
    }
    return fetch(caminho, op).then(
      function (r) {
        return r.text().then(function (t) {
          var j = null;
          try { j = t ? JSON.parse(t) : null; } catch (e) {}
          if (!r.ok) throw traduz(r.status, j);
          return j;
        });
      },
      function () {
        throw erro("auth/network-request-failed");
      }
    );
  }

  /* resposta de erro do Better Auth -> codigo do Firebase */
  function traduz(status, j) {
    var c = String((j && (j.code || j.message)) || "");
    if (status === 401 && /sem-sessao/.test(String(j && j.erro))) return erro("permission-denied");
    if (/INVALID_EMAIL_OR_PASSWORD|INVALID_PASSWORD|USER_NOT_FOUND|CREDENTIAL/.test(c)) return erro("auth/invalid-credential");
    if (/USER_ALREADY_EXISTS/.test(c)) return erro("auth/email-already-in-use");
    if (/PASSWORD_TOO_SHORT|PASSWORD_TOO_LONG/.test(c)) return erro("auth/weak-password");
    if (/INVALID_EMAIL/.test(c)) return erro("auth/invalid-email");
    if (/SIGNUP_CLOSED/.test(c)) return erro("auth/admin-restricted-operation");
    if (status === 429) return erro("auth/too-many-requests");
    return erro("servidor/" + status);
  }

  /* ---------------- auth ---------------- */
  var ouvintes = [];
  var auth = { currentUser: null };

  function fazUsuario(u) {
    if (!u) return null;
    return {
      uid: u.id,
      email: u.email,
      sendEmailVerification: function () { return Promise.resolve(); },
      "delete": function () {
        return api("DELETE", "/api/dados/conta").then(function () { define(null); });
      },
    };
  }
  function define(u) {
    auth.currentUser = fazUsuario(u);
    try {
      if (u) localStorage.setItem(CACHE, JSON.stringify({ id: u.id, email: u.email }));
      else localStorage.removeItem(CACHE);
    } catch (e) {}
    ouvintes.forEach(function (f) { try { f(auth.currentUser); } catch (e) {} });
  }

  var sessaoLida = null;
  function leSessao() {
    if (sessaoLida) return sessaoLida;
    sessaoLida = api("GET", "/api/auth/get-session").then(
      function (j) { return j && j.user ? j.user : null; },
      function (e) {
        /* sem internet: entra com o ultimo usuario deste aparelho, como o
           Firebase fazia. O dado do app ja esta aqui; sincroniza depois. */
        if (e && e.code === "auth/network-request-failed") {
          try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (x) {}
        }
        return null;
      }
    );
    return sessaoLida;
  }

  auth.onAuthStateChanged = function (f) {
    ouvintes.push(f);
    leSessao().then(function (u) {
      auth.currentUser = fazUsuario(u);
      if (u) try { localStorage.setItem(CACHE, JSON.stringify({ id: u.id, email: u.email })); } catch (e) {}
      f(auth.currentUser);
    });
    return function () { ouvintes = ouvintes.filter(function (g) { return g !== f; }); };
  };
  auth.signInWithEmailAndPassword = function (email, senha) {
    return api("POST", "/api/auth/sign-in/email", { email: email, password: senha }).then(function (j) {
      define(j && j.user);
      return { user: auth.currentUser };
    });
  };
  auth.createUserWithEmailAndPassword = function (email, senha) {
    var nome = String(email).split("@")[0];
    return api("POST", "/api/auth/sign-up/email", { email: email, password: senha, name: nome }).then(function (j) {
      define(j && j.user);
      return { user: auth.currentUser };
    });
  };
  auth.signOut = function () {
    return api("POST", "/api/auth/sign-out", {}).then(
      function () { define(null); },
      function () { define(null); }
    );
  };
  auth.sendPasswordResetEmail = function () {
    return Promise.reject(erro("auth/reset-unavailable"));
  };

  /* ---------------- "firestore" ---------------- */
  function docPaciente(id) {
    var url = "/api/dados/pacientes/" + encodeURIComponent(id);
    return {
      id: id,
      set: function (dados, op) {
        return api("PUT", url, { dados: dados, merge: !!(op && op.merge) }, { keepalive: true });
      },
      "delete": function () { return api("DELETE", url); },
    };
  }
  function docUsuario() {
    return {
      set: function (dados, op) {
        return api("PUT", "/api/dados/registro", { dados: dados, merge: !!(op && op.merge) }, { keepalive: true });
      },
      get: function () {
        return api("GET", "/api/dados/registro").then(function (j) {
          return { exists: !!(j && j.existe), data: function () { return (j && j.dados) || {}; } };
        });
      },
      /* apaga a lista e TODOS os pacientes (no Firestore os pacientes
         ficavam orfaos; aqui vao junto) */
      "delete": function () { return api("DELETE", "/api/dados/registro"); },
      collection: function (nome) {
        if (nome !== "pacientes") throw new Error("colecao desconhecida: " + nome);
        return {
          doc: docPaciente,
          get: function () {
            return api("GET", "/api/dados/pacientes").then(function (lista) {
              var docs = (lista || []).map(function (p) {
                return { id: p.id, data: function () { return p.dados || {}; } };
              });
              return { forEach: function (f) { docs.forEach(f); }, docs: docs, size: docs.length };
            });
          },
        };
      },
    };
  }
  var db = {
    enablePersistence: function () { return Promise.resolve(); },
    collection: function (nome) {
      if (nome !== "users") throw new Error("colecao desconhecida: " + nome);
      return { doc: function () { return docUsuario(); } };
    },
  };

  /* Enquanto o app nao tem dono, a tela de entrada ja abre em "criar
     conta", sem precisar do ?criar=1 no endereco. */
  window.MYBODY_CADASTRO_ABERTO = false;
  window.MYBODY_CADASTRO = fetch("/api/cadastro", { credentials: "same-origin" })
    .then(function (r) { return r.json(); })
    .then(function (j) { window.MYBODY_CADASTRO_ABERTO = !!(j && j.aberto); return window.MYBODY_CADASTRO_ABERTO; })
    ["catch"](function () { return false; });

  var iniciado = false;
  window.firebase = {
    apps: [],
    initializeApp: function () { iniciado = true; this.apps = [{}]; return {}; },
    auth: function () { return auth; },
    firestore: function () { return db; },
  };
})();
