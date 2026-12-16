/* Account: sign in, sign up, password reset; my listings, saved items, profile. */
(function () {
  "use strict";
  var C = window.Pheri.core, i18n = window.Pheri.i18n, t = i18n.t;
  var $ = C.$, esc = C.esc;
  var root = $("#account-root");
  var CONFIG = window.PHERI_CONFIG || {};
  var view = C.param("mode") === "signup" ? "signup" : "signin";
  var tab = (location.hash || "").replace("#", "") || "listings";
  var profile = null, mine = null, saved = null, orders = null;

  function safeNext() {
    var n = C.param("next") || "";
    return /^[a-z]+\.html(\?[\w=&%.-]*)?$/i.test(n) ? n : null;
  }
  function redirectUrl() {
    var base = CONFIG.siteUrl || (location.origin + location.pathname.replace(/[^/]*$/, ""));
    return base.replace(/\/?$/, "/") + "account.html";
  }

  /* ---------- Signed out ---------- */
  function authHtml() {
    var isUp = view === "signup", isForgot = view === "forgot";
    return '<div class="auth">' +
      '<div class="auth__intro">' +
        '<h1 class="page-title">' + esc(t(isUp ? "acc.upTitle" : isForgot ? "acc.forgotTitle" : "acc.inTitle")) + "</h1>" +
        '<p class="section__lead">' + esc(t(isUp ? "acc.upLead" : isForgot ? "acc.forgotLead" : "acc.inLead")) + "</p>" +
        '<ul class="auth__perks">' + ["acc.perk1", "acc.perk2", "acc.perk3"].map(function (k) { return "<li>" + C.icon("check", "icon--sm") + "<span>" + esc(t(k)) + "</span></li>"; }).join("") + "</ul>" +
      "</div>" +
      '<form class="form auth__form" id="auth-form" novalidate>' +
        (isForgot ? "" : '<div class="seg" role="tablist">' +
          '<button type="button" role="tab" data-view="signin" aria-selected="' + !isUp + '">' + esc(t("nav.signin")) + "</button>" +
          '<button type="button" role="tab" data-view="signup" aria-selected="' + isUp + '">' + esc(t("acc.createAccount")) + "</button></div>") +
        (isUp ? '<div class="field"><label for="a-name">' + esc(t("acc.name")) + '</label><input class="input" id="a-name" autocomplete="name" maxlength="60" required><span class="field__error">' + esc(t("form.errName")) + "</span></div>" : "") +
        '<div class="field"><label for="a-email">' + esc(t("acc.email")) + '</label><input class="input" id="a-email" type="email" autocomplete="email" inputmode="email" maxlength="120" required><span class="field__error">' + esc(t("acc.errEmail")) + "</span></div>" +
        (isForgot ? "" : '<div class="field"><label for="a-pass">' + esc(t("acc.password")) + '</label><div class="pass"><input class="input" id="a-pass" type="password" autocomplete="' + (isUp ? "new-password" : "current-password") + '" minlength="8" maxlength="72" required><button class="pass__toggle" type="button" data-toggle-pass aria-label="' + esc(t("acc.showPass")) + '">' + C.icon("eye", "icon--sm") + "</button></div>" +
          (isUp ? '<span class="form__hint">' + esc(t("acc.passHint")) + "</span>" : "") + '<span class="field__error">' + esc(t("acc.errPass")) + "</span></div>") +
        (isUp ? '<label class="check"><input type="checkbox" id="a-terms"><span>' + t("acc.agree") + '</span></label><span class="field__error" id="err-terms">' + esc(t("acc.errTerms")) + "</span>" : "") +
        '<button class="btn btn--block" type="submit" id="auth-submit">' + esc(t(isUp ? "acc.createAccount" : isForgot ? "acc.sendReset" : "nav.signin")) + "</button>" +
        '<p class="form__status" id="auth-status" role="status" aria-live="polite"></p>' +
        (view === "signin" ? '<button class="link-btn" type="button" data-view="forgot">' + esc(t("acc.forgot")) + "</button>" : "") +
        (isForgot ? '<button class="link-btn" type="button" data-view="signin">' + esc(t("acc.backToSignin")) + "</button>" : "") +
      "</form></div>";
  }

  function recoveryHtml() {
    return '<div class="auth"><div class="auth__intro"><h1 class="page-title">' + esc(t("acc.newPassTitle")) + '</h1><p class="section__lead">' + esc(t("acc.newPassLead")) + "</p></div>" +
      '<form class="form auth__form" id="newpass-form" novalidate><div class="field"><label for="a-newpass">' + esc(t("acc.newPass")) + '</label><input class="input" id="a-newpass" type="password" autocomplete="new-password" minlength="8" maxlength="72" required><span class="field__error">' + esc(t("acc.errPass")) + "</span></div>" +
      '<button class="btn btn--block" type="submit">' + esc(t("acc.savePass")) + '</button><p class="form__status" id="auth-status" role="status"></p></form></div>';
  }

  function setStatus(msg, isError) { var s = $("#auth-status"); if (s) { s.textContent = msg; s.classList.toggle("is-error", !!isError); } }
  function fieldErr(el, on) { el.closest(".field").classList.toggle("has-error", on); }

  function submitAuth(e) {
    e.preventDefault();
    var email = $("#a-email"), pass = $("#a-pass"), name = $("#a-name");
    var ok = true;
    var okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim()); fieldErr(email, !okEmail); ok = ok && okEmail;
    if (pass) { var okPass = pass.value.length >= 8; fieldErr(pass, !okPass); ok = ok && okPass; }
    if (name) { var okName = name.value.trim().length >= 2; fieldErr(name, !okName); ok = ok && okName; }
    if (view === "signup") { var agreed = $("#a-terms").checked; $("#err-terms").style.display = agreed ? "" : "block"; ok = ok && agreed; }
    if (!ok) { var bad = root.querySelector(".has-error input"); if (bad) bad.focus(); return; }

    var btn = $("#auth-submit"); btn.disabled = true; setStatus(t("form.sending"));
    var done = function () { btn.disabled = false; };
    if (view === "signin") {
      C.sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value }).then(function (r) {
        done();
        if (r.error) { setStatus(C.errorText(r.error), true); return; }
        setStatus("");
        var next = safeNext(); if (next) location.href = next;
      });
    } else if (view === "signup") {
      C.sb.auth.signUp({ email: email.value.trim(), password: pass.value, options: { data: { display_name: name.value.trim() }, emailRedirectTo: redirectUrl() } }).then(function (r) {
        done();
        if (r.error) { setStatus(C.errorText(r.error), true); return; }
        if (r.data && r.data.session) { C.toast(t("acc.welcome")); var next = safeNext(); if (next) location.href = next; return; }
        if (r.data && r.data.user && r.data.user.identities && r.data.user.identities.length === 0) { setStatus(t("err.exists"), true); return; }
        root.innerHTML = '<div class="card gate">' + C.icon("send", "icon--lg") + "<h2>" + esc(t("acc.checkEmail")) + "</h2><p>" + esc(t("acc.checkEmailBody", { email: email.value.trim() })) + "</p></div>";
      });
    } else {
      C.sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: redirectUrl() }).then(function (r) {
        done();
        if (r.error) { setStatus(C.errorText(r.error), true); return; }
        setStatus(t("acc.resetSent"));
      });
    }
  }

  /* ---------- Signed in ---------- */
  var TABS = ["listings", "orders", "saved", "profile"];
  function dashHtml() {
    var name = (profile && profile.display_name) || (C.auth.user.email || "").split("@")[0];
    return '<div class="page-head"><div><h1 class="page-title">' + esc(t("acc.hello", { name: name })) + '</h1><p class="section__lead">' + esc(C.auth.user.email) + "</p></div>" +
        '<div class="btn-row"><a class="btn" href="sell.html">' + C.icon("plus", "icon--sm") + esc(t("cta.startSelling")) + "</a>" +
        (C.auth.isAdmin ? '<a class="btn btn--outline" href="admin.html">' + C.icon("shield", "icon--sm") + esc(t("nav.admin")) + "</a>" : "") +
        '<button class="btn btn--outline" type="button" id="signout">' + C.icon("logout", "icon--sm") + esc(t("acc.signout")) + "</button></div></div>" +
      '<div class="tabs" role="tablist">' + TABS.map(function (k) { return '<button type="button" role="tab" id="tab-' + k + '" aria-controls="panel" aria-selected="' + (tab === k) + '" data-tab="' + k + '">' + esc(t("acc.tab." + k)) + "</button>"; }).join("") + "</div>" +
      '<div id="panel" role="tabpanel" aria-labelledby="tab-' + tab + '">' + panelHtml() + "</div>";
  }

  function panelHtml() {
    if (tab === "profile") return profileHtml();
    if (tab === "orders") return window.Pheri.orders.listHtml(orders, false);
    var list = tab === "listings" ? mine : saved;
    if (list === null) return '<div class="loading">' + esc(t("common.loading")) + "</div>";
    if (!list.length) return '<div class="market__empty"><p>' + esc(t(tab === "listings" ? "acc.noListings" : "acc.noSaved")) + '</p><a class="btn" href="' + (tab === "listings" ? "sell.html" : "marketplace.html") + '">' + esc(t(tab === "listings" ? "cta.startSelling" : "cta.explore")) + "</a></div>";
    return '<div class="market__grid">' + list.map(function (l) {
      if (tab === "saved") return C.listingCard(l);
      var actions = '<a class="btn btn--sm btn--outline" href="sell.html?id=' + encodeURIComponent(l.id) + '">' + esc(t("common.edit")) + "</a>" +
        (l.status === "active" ? '<button class="btn btn--sm btn--outline" type="button" data-set-status="sold" data-id="' + l.id + '">' + esc(t("acc.markSold")) + "</button>" :
         l.status === "sold" ? '<button class="btn btn--sm btn--outline" type="button" data-set-status="active" data-id="' + l.id + '">' + esc(t("acc.markActive")) + "</button>" : "") +
        '<button class="btn btn--sm btn--danger" type="button" data-delete="' + l.id + '">' + esc(t("common.delete")) + "</button>";
      return C.listingCard(l, { noFav: true, actions: actions });
    }).join("") + "</div>";
  }

  function profileHtml() {
    var p = profile || {};
    return '<form class="form form--plain profile-form" id="profile-form" novalidate>' +
      '<div class="form__row"><div class="field"><label for="p-name">' + esc(t("acc.name")) + '</label><input class="input" id="p-name" maxlength="60" value="' + esc(p.display_name || "") + '"><span class="field__error">' + esc(t("form.errName")) + "</span></div>" +
      '<div class="field"><label for="p-city">' + esc(t("modal.city")) + '</label><select class="select" id="p-city"><option value="">' + esc(t("sell.choose")) + "</option>" + C.CITIES.map(function (c) { return '<option value="' + c + '"' + (p.city === c ? " selected" : "") + ">" + esc(C.cityLabel(c)) + "</option>"; }).join("") + "</select></div></div>" +
      '<div class="field"><label for="p-phone">' + esc(t("sell.phone")) + '</label><input class="input" id="p-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="98XXXXXXXX" value="' + esc(p.phone || "") + '"><span class="form__hint">' + esc(t("sell.contactHint")) + "</span></div>" +
      '<label class="check"><input type="checkbox" id="p-wa"' + (p.whatsapp ? " checked" : "") + "><span>" + esc(t("sell.whatsapp")) + "</span></label>" +
      '<div class="btn-row"><button class="btn" type="submit">' + esc(t("acc.saveProfile")) + "</button></div>" +
      '<hr class="sep"><h2 class="h-small">' + esc(t("acc.passTitle")) + '</h2><p class="form__hint">' + esc(t("acc.passLead")) + '</p><div class="btn-row"><button class="btn btn--outline" type="button" id="change-pass">' + esc(t("acc.sendReset")) + "</button></div>" +
      '<hr class="sep"><h2 class="h-small">' + esc(t("acc.deleteTitle")) + '</h2><p class="form__hint">' + esc(t("acc.deleteLead")) + "</p>" +
    "</form>";
  }

  function loadMine() {
    C.sb.from("listings").select("id,title,price,condition,city,images,status,created_at").eq("seller_id", C.auth.user.id).order("created_at", { ascending: false })
      .then(function (r) { mine = r.data || []; if (tab === "listings") renderPanel(); });
  }
  function loadSaved() {
    C.sb.from("favourites").select("created_at, listing:listings(id,title,price,condition,city,images,status)").order("created_at", { ascending: false })
      .then(function (r) { saved = (r.data || []).map(function (f) { return f.listing; }).filter(Boolean); if (tab === "saved") renderPanel(); });
  }
  function loadOrders() {
    window.Pheri.orders.load().then(function (list) { orders = list; if (tab === "orders") renderPanel(); });
  }
  window.Pheri.orders.bind(root, loadOrders);
  function renderPanel() { var p = $("#panel"); if (p) { p.innerHTML = panelHtml(); p.setAttribute("aria-labelledby", "tab-" + tab); C.syncFavButtons(); } }

  /* ---------- Render ---------- */
  function render() {
    if (!C.live) { root.innerHTML = '<div class="market__empty">' + esc(t("live.notConnected")) + "</div>"; return; }
    if (C.auth.lastEvent === "PASSWORD_RECOVERY") { root.innerHTML = recoveryHtml(); return; }
    if (!C.auth.user) { root.innerHTML = authHtml(); return; }
    root.innerHTML = dashHtml();
  }

  root.addEventListener("click", function (e) {
    var v = e.target.closest("[data-view]");
    if (v) { view = v.getAttribute("data-view"); render(); var f = $("#a-email"); if (f) f.focus(); return; }
    var tp = e.target.closest("[data-toggle-pass]");
    if (tp) { var inp = $("#a-pass"); inp.type = inp.type === "password" ? "text" : "password"; tp.setAttribute("aria-label", t(inp.type === "password" ? "acc.showPass" : "acc.hidePass")); return; }
    var tb = e.target.closest("[data-tab]");
    if (tb) {
      tab = tb.getAttribute("data-tab");
      root.querySelectorAll("[data-tab]").forEach(function (b) { b.setAttribute("aria-selected", b === tb ? "true" : "false"); });
      try { history.replaceState(null, "", location.pathname + location.search + "#" + tab); } catch (err) { /* ignore */ }
      renderPanel(); return;
    }
    if (e.target.closest("#signout")) { C.sb.auth.signOut().then(function () { C.toast(t("acc.signedOut")); mine = saved = profile = orders = null; render(); }); return; }
    if (e.target.closest("#change-pass")) {
      C.sb.auth.resetPasswordForEmail(C.auth.user.email, { redirectTo: redirectUrl() }).then(function (r) { C.toast(r.error ? C.errorText(r.error) : t("acc.resetSent"), !!r.error); });
      return;
    }
    var ss = e.target.closest("[data-set-status]");
    if (ss) {
      var s = ss.getAttribute("data-set-status"), lid = ss.getAttribute("data-id");
      C.sb.from("listings").update({ status: s }).eq("id", lid).then(function (r) {
        if (r.error) { C.toast(C.errorText(r.error), true); return; }
        mine.forEach(function (l) { if (l.id === lid) l.status = s; }); renderPanel();
        C.toast(t(s === "sold" ? "acc.markedSold" : "acc.markedActive"));
      });
      return;
    }
    var del = e.target.closest("[data-delete]");
    if (del) {
      if (!del.getAttribute("data-armed")) {
        del.setAttribute("data-armed", "1"); del.textContent = t("common.confirmDelete");
        setTimeout(function () { if (del.isConnected) { del.removeAttribute("data-armed"); del.textContent = t("common.delete"); } }, 4000);
        return;
      }
      var id = del.getAttribute("data-delete");
      var l = mine.filter(function (x) { return x.id === id; })[0];
      C.sb.from("listings").delete().eq("id", id).then(function (r) {
        if (r.error) { C.toast(C.errorText(r.error), true); return; }
        var paths = (l && l.images || []).filter(function (p) { return !/^https?:/.test(p); });
        if (paths.length) C.sb.storage.from("listing-images").remove(paths);
        mine = mine.filter(function (x) { return x.id !== id; }); renderPanel(); C.toast(t("acc.deleted"));
      });
    }
  });

  root.addEventListener("submit", function (e) {
    if (e.target.id === "auth-form") return submitAuth(e);
    if (e.target.id === "newpass-form") {
      e.preventDefault();
      var np = $("#a-newpass"); var ok = np.value.length >= 8; fieldErr(np, !ok); if (!ok) return;
      C.sb.auth.updateUser({ password: np.value }).then(function (r) {
        if (r.error) { setStatus(C.errorText(r.error), true); return; }
        C.auth.lastEvent = "USER_UPDATED"; C.toast(t("acc.passSaved")); start();
      });
    }
    if (e.target.id === "profile-form") {
      e.preventDefault();
      var name = $("#p-name"); var okN = name.value.trim().length >= 2; fieldErr(name, !okN); if (!okN) return;
      var data = { display_name: name.value.trim(), city: $("#p-city").value, phone: $("#p-phone").value.trim(), whatsapp: $("#p-wa").checked };
      C.sb.from("profiles").update(data).eq("id", C.auth.user.id).then(function (r) {
        if (r.error) { C.toast(C.errorText(r.error), true); return; }
        profile = Object.assign({}, profile || {}, data); C.toast(t("acc.profileSaved"));
        var h = root.querySelector(".page-title"); if (h) h.textContent = t("acc.hello", { name: data.display_name });
      });
    }
  });

  function start() {
    if (!C.live || !C.auth.user || C.auth.lastEvent === "PASSWORD_RECOVERY") { render(); return; }
    var next = safeNext();
    if (next && C.auth.lastEvent === "SIGNED_IN") { location.href = next; return; }
    if (TABS.indexOf(tab) === -1) tab = "listings";
    C.sb.rpc("my_profile").then(function (r) { profile = r.data && r.data[0] ? r.data[0] : null; render(); loadMine(); loadSaved(); loadOrders(); });
  }

  C.ready(function () {
    C.onAuth(start);
    i18n.onChange(render);
  });
})();
