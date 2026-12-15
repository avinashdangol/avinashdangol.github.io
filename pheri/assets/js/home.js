/* Landing page: hero preview, categories, latest listings, contact form. */
(function () {
  "use strict";
  var C = window.Pheri.core, i18n = window.Pheri.i18n, t = i18n.t;
  var $ = C.$, esc = C.esc;
  var SAMPLES = window.PHERI_PRODUCTS || [];
  var CATS = window.PHERI_CATEGORIES || [];
  var CONFIG = window.PHERI_CONFIG || {};
  var latest = null; // null = loading, [] = none

  /* Hero phone: illustration of the app with sample items */
  function renderHero() {
    var box = $('[data-render="hero-products"]');
    if (!box) return;
    box.innerHTML = SAMPLES.filter(function (p) { return p.hero; }).slice(0, 4).map(function (p) {
      var name = esc(p.name[i18n.lang] || p.name.en);
      return '<a class="product product--link" href="marketplace.html?cat=' + p.category + '" tabindex="-1">' +
        '<div class="product__media"><img src="' + esc(p.img) + '" alt="" width="400" height="400"></div>' +
        '<div class="product__body"><span class="product__title">' + name + '</span>' +
        '<span class="product__price">' + esc(C.priceText(p.price)) + '</span>' +
        '<span class="product__meta">' + esc(t("cond." + p.condition)) + ' · ' + esc(C.cityLabel(p.city)) + '</span></div></a>';
    }).join("");
  }

  function renderCategories() {
    var box = $('[data-render="categories"]');
    box.innerHTML = CATS.map(function (c) {
      var name = t("cat." + c.id);
      return '<a class="cat reveal" href="marketplace.html?cat=' + c.id + '">' +
        '<span class="cat__media"><img src="' + esc(c.img) + '" alt="" width="400" height="300" loading="lazy" decoding="async"></span>' +
        '<span class="cat__body"><span><span class="cat__name">' + esc(name) + '</span><span class="cat__count">' + esc(t("cats.browse")) + '</span></span>' +
        '<span class="cat__arrow" aria-hidden="true">' + C.icon("arrow", "icon--sm") + '</span></span></a>';
    }).join("");
    C.observeReveal(box);
  }

  function renderLatest() {
    var box = $('[data-render="latest"]');
    if (!C.live) { box.innerHTML = '<div class="market__empty">' + esc(t("live.notConnected")) + '</div>'; return; }
    if (latest === null) { box.innerHTML = skeletons(4); return; }
    if (!latest.length) {
      box.innerHTML = '<div class="market__empty"><p><strong>' + esc(t("market.noneTitle")) + '</strong></p><p>' + esc(t("market.noneBody")) + '</p><a class="btn" href="sell.html">' + esc(t("market.beFirst")) + '</a></div>';
      return;
    }
    box.innerHTML = latest.map(function (l) { return C.listingCard(l); }).join("");
    C.syncFavButtons();
  }
  function skeletons(n) { var s = ""; for (var i = 0; i < n; i++) s += '<div class="product product--skeleton" aria-hidden="true"><div class="product__media"></div><div class="product__body"><span></span><span></span></div></div>'; return s; }

  function loadLatest() {
    if (!C.live) return;
    C.sb.from("listings").select("id,title,price,condition,city,images,status").eq("status", "active").order("created_at", { ascending: false }).limit(8)
      .then(function (r) { latest = r.error ? [] : (r.data || []); renderLatest(); });
  }

  /* Contact form: saved to the database when connected */
  var form = $("#contact-form"), result = $("#form-result"), roleSelect = $("#f-role");
  function mode() { return C.live ? "db" : (CONFIG.contactEmail ? "email" : "demo"); }
  function renderContactInfo() {
    var direct = $('[data-render="contact-direct"]');
    var html = "<strong>" + esc(t("direct.title")) + "</strong>";
    if (CONFIG.contactEmail || CONFIG.contactPhone) {
      if (CONFIG.contactEmail) html += "<span>" + esc(t("direct.email")) + ': <a href="mailto:' + esc(CONFIG.contactEmail) + '">' + esc(CONFIG.contactEmail) + "</a></span>";
      if (CONFIG.contactPhone) html += "<span>" + esc(t("direct.phone")) + ': <a href="tel:' + esc(CONFIG.contactPhone.replace(/\s+/g, "")) + '">' + esc(CONFIG.contactPhone) + "</a></span>";
    } else html += "<span>" + esc(t(C.live ? "direct.useForm" : "direct.soon")) + "</span>";
    direct.innerHTML = html;
    $('[data-render="form-hint"]').textContent = t(mode() === "db" ? "form.hintDb" : mode() === "email" ? "form.hintEmail" : "form.hintDemo");
  }
  function setError(input, on) { input.closest(".field").classList.toggle("has-error", on); input.setAttribute("aria-invalid", on ? "true" : "false"); }
  function validContact(v) {
    v = v.trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || /^(\+?977)?(9[678]\d{8}|0?1\d{6,7})$/.test(v.replace(/[\s-]/g, ""));
  }
  function validate() {
    var n = $("#f-name"), c = $("#f-contact");
    var okN = n.value.trim().length >= 2, okC = validContact(c.value);
    setError(n, !okN); setError(c, !okC);
    if (!okN) n.focus(); else if (!okC) c.focus();
    return okN && okC;
  }
  ["f-name", "f-contact"].forEach(function (id) {
    var el = document.getElementById(id);
    el.addEventListener("input", function () { if (el.closest(".field").classList.contains("has-error")) validate(); });
  });
  function showResult(title, bodyText, copyText) {
    result.innerHTML = "<strong>" + esc(title) + "</strong><span>" + esc(bodyText) + "</span>" +
      (copyText ? "<pre>" + esc(copyText) + '</pre><div class="form__result-actions"><button class="btn btn--sm btn--outline" type="button" data-copy-msg>' + C.icon("copy", "icon--sm") + esc(t("form.copy")) + "</button></div>" : "");
    result.classList.add("is-visible");
    result.setAttribute("data-copy", copyText || "");
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) return;
    var data = { name: $("#f-name").value.trim(), contact: $("#f-contact").value.trim(), role: roleSelect.value, message: $("#f-msg").value.trim(), lang: i18n.lang };
    var text = "Name: " + data.name + "\nContact: " + data.contact + "\nInterested as: " + roleSelect.options[roleSelect.selectedIndex].text + (data.message ? "\n\n" + data.message : "");
    var m = mode();
    if (m === "db") {
      var btn = form.querySelector('button[type="submit"]'), label = btn.querySelector("span"), old = label.textContent;
      btn.disabled = true; label.textContent = t("form.sending");
      C.sb.from("contact_messages").insert(data).then(function (r) {
        btn.disabled = false; label.textContent = old;
        if (r.error) { showResult(t("form.failTitle"), C.errorText(r.error), text); return; }
        showResult(t("form.okTitle", { name: data.name }), t("form.okBody"));
        form.reset();
      });
      return;
    }
    if (m === "email") {
      var href = "mailto:" + encodeURIComponent(CONFIG.contactEmail) + "?subject=" + encodeURIComponent(t("form.subject", { role: data.role })) + "&body=" + encodeURIComponent(text);
      showResult(t("form.emailTitle", { name: data.name }), t("form.emailBody", { email: CONFIG.contactEmail }), text);
      window.location.href = href;
      return;
    }
    showResult(t("form.demoTitle", { name: data.name }), t("form.demoBody"), text);
  });
  result.addEventListener("click", function (e) {
    if (!e.target.closest("[data-copy-msg]")) return;
    var text = result.getAttribute("data-copy") || "";
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { C.toast(t("toast.copied")); }, function () { C.toast(t("toast.copyFail"), true); });
    else C.toast(t("toast.copyFail"), true);
  });

  /* "Start selling" with ?role=seller etc. can prefill the form */
  function renderAll() { renderHero(); renderCategories(); renderLatest(); renderContactInfo(); }
  C.ready(function () {
    renderAll();
    loadLatest();
    i18n.onChange(renderAll);
    C.onAuth(function () { C.syncFavButtons(); });
  });
})();
