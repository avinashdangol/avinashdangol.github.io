/* ==========================================================================
   Pheri core: shared by every page.
   - Supabase client and auth state
   - Shared header, mobile drawer, footer and icon sprite (rendered here so
     every page stays identical)
   - Toast, helpers, listing card, favourites
   Pages add their own script after this one and call Pheri.ready(fn).
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG = window.PHERI_CONFIG || {};
  var i18n = window.Pheri.i18n;
  var t = i18n.t;
  var body = document.body;
  var page = body.getAttribute("data-page") || "home";
  var isHome = page === "home";

  /* ---------- Helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function scrollToId(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }
  function param(name) {
    try { return new URLSearchParams(window.location.search).get(name); } catch (e) { return null; }
  }
  function icon(id, cls) { return '<svg class="icon' + (cls ? " " + cls : "") + '" aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }

  var CATEGORIES = ["clothes", "shoes", "bags", "accessories", "electronics"];
  var CONDITIONS = ["new", "likeNew", "good", "used"];
  var CITIES = ["kathmandu", "lalitpur", "bhaktapur", "pokhara", "chitwan", "biratnagar", "butwal", "dharan", "birgunj", "hetauda", "nepalgunj", "dhangadhi", "janakpur", "itahari", "other"];

  function cityLabel(c) { var k = "city." + c; var v = t(k); return v === k ? c : v; }
  function priceText(n) { return t("price", { n: i18n.num(n) }); }
  function dateText(iso) {
    try {
      var d = new Date(iso);
      return d.toLocaleDateString(i18n.lang === "ne" ? "ne-NP" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
    } catch (e) { return ""; }
  }

  /* ---------- Supabase ---------- */
  var live = !!(CONFIG.supabaseUrl && CONFIG.supabaseKey && window.supabase && window.supabase.createClient);
  var sb = live ? window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  }) : null;

  var auth = { user: null, isAdmin: false, ready: false };
  var authListeners = [];
  function onAuth(fn) { authListeners.push(fn); if (auth.ready) fn(auth); }
  function emitAuth() { auth.ready = true; renderHeaderAccount(); watchUnread(); authListeners.forEach(function (fn) { fn(auth); }); }

  function loadAdmin() {
    if (!sb || !auth.user) { auth.isAdmin = false; return Promise.resolve(); }
    return sb.from("admins").select("user_id").eq("user_id", auth.user.id).maybeSingle()
      .then(function (r) { auth.isAdmin = !!(r.data); }, function () { auth.isAdmin = false; });
  }

  function photoUrl(path) {
    if (!path) return "";
    if (/^(https?:|assets\/)/.test(path)) return path;
    if (!sb) return "";
    return sb.storage.from("listing-images").getPublicUrl(path).data.publicUrl;
  }

  /* Turn Supabase / network errors into a sentence for people. */
  function errorText(err) {
    var msg = (err && (err.message || err.error_description)) || String(err || "");
    var map = [
      [/Invalid login credentials/i, "err.login"],
      [/Email not confirmed/i, "err.notConfirmed"],
      [/User already registered/i, "err.exists"],
      [/Password should be/i, "err.weakPassword"],
      [/rate limit|too many/i, "err.rate"],
      [/Failed to fetch|NetworkError|network/i, "err.network"],
      [/Daily listing limit/i, "err.dailyLimit"],
      [/30 active listings/i, "err.activeLimit"],
      [/hidden by Pheri/i, "err.hidden"],
      [/JWT|session/i, "err.session"]
    ];
    for (var i = 0; i < map.length; i++) if (map[i][0].test(msg)) return t(map[i][1]);
    return t("err.generic");
  }

  /* ---------- Icon sprite ---------- */
  var SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' +
    '<symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></symbol>' +
    '<symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></symbol>' +
    '<symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></symbol>' +
    '<symbol id="i-leaf" viewBox="0 0 24 24"><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14"/><path d="M5 19c3-5 6-8 10-10"/></symbol>' +
    '<symbol id="i-user-plus" viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7"/><path d="M19 8v6M16 11h6"/></symbol>' +
    '<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></symbol>' +
    '<symbol id="i-camera" viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></symbol>' +
    '<symbol id="i-chat" viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></symbol>' +
    '<symbol id="i-truck" viewBox="0 0 24 24"><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></symbol>' +
    '<symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></symbol>' +
    '<symbol id="i-heart" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5C19 15.6 12 20 12 20z"/></symbol>' +
    '<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>' +
    '<symbol id="i-arrow-left" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>' +
    '<symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>' +
    '<symbol id="i-close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></symbol>' +
    '<symbol id="i-lang" viewBox="0 0 24 24"><path d="M4 5h9M8.5 3v2M6 5c.6 3.2 2.6 5.8 5.5 7.5M12 5c-.7 3.6-3.4 6.5-7 8M12 21l4.5-10L21 21M13.5 17.5h6"/></symbol>' +
    '<symbol id="i-store" viewBox="0 0 24 24"><path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6"/></symbol>' +
    '<symbol id="i-tag" viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></symbol>' +
    '<symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></symbol>' +
    '<symbol id="i-wallet" viewBox="0 0 24 24"><path d="M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h11v3"/><path d="M16 13.5h.01"/></symbol>' +
    '<symbol id="i-package" viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></symbol>' +
    '<symbol id="i-eye" viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></symbol>' +
    '<symbol id="i-percent" viewBox="0 0 24 24"><path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></symbol>' +
    '<symbol id="i-rocket" viewBox="0 0 24 24"><path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M14 4c3 0 6 3 6 6l-8 8-6-6z"/><path d="M9 9H5l-2 3 4 1M15 15v4l-3 2-1-4"/><circle cx="15" cy="9" r="1.5"/></symbol>' +
    '<symbol id="i-badge" viewBox="0 0 24 24"><path d="M12 2l2.4 2.1 3.2-.2.6 3.1 2.7 1.8-1.3 2.9 1.3 2.9-2.7 1.8-.6 3.1-3.2-.2L12 21.4l-2.4-2.1-3.2.2-.6-3.1-2.7-1.8L4.4 11.7 3.1 8.8l2.7-1.8.6-3.1 3.2.2z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></symbol>' +
    '<symbol id="i-send" viewBox="0 0 24 24"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/></symbol>' +
    '<symbol id="i-check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></symbol>' +
    '<symbol id="i-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></symbol>' +
    '<symbol id="i-cart" viewBox="0 0 24 24"><path d="M3 4h2l2.4 11h10.8L21 7H6.2"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/></symbol>' +
    '<symbol id="i-flag" viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></symbol>' +
    '<symbol id="i-phone" viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></symbol>' +
    '<symbol id="i-edit" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></symbol>' +
    '<symbol id="i-trash" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></symbol>' +
    '<symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>' +
    '<symbol id="i-logout" viewBox="0 0 24 24"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/></symbol>' +
    '<symbol id="i-hand" viewBox="0 0 24 24"><path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V11M16 11V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L4 15.5a1.6 1.6 0 0 1 2.4-2.1L7 14"/></symbol>' +
    '<symbol id="i-image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></symbol>' +
    '</svg>';

  /* ---------- Header, drawer, footer ---------- */
  function link(hash) { return isHome ? hash : "index.html" + hash; }
  var NAV = [
    { href: link("#home"), key: "nav.home", id: "home" },
    { href: "marketplace.html", key: "nav.marketplace", id: "marketplace" },
    { href: link("#how"), key: "nav.how", id: "how" },
    { href: link("#protection"), key: "nav.protection", id: "protection" },
    { href: link("#about"), key: "nav.about", id: "about" },
    { href: link("#contact"), key: "nav.contact", id: "contact" }
  ];

  function brandHtml(href) {
    return '<a class="brand" href="' + href + '" aria-label="' + esc(t("a11y.home")) + '">' +
      '<img class="brand__mark" src="assets/img/logo.svg" alt="" width="42" height="42">' +
      '<span class="brand__text"><span class="brand__ne" lang="ne">फेरि</span><span class="brand__en">Pheri Nepal</span></span></a>';
  }

  function renderChrome() {
    var headerSlot = $('[data-component="header"]');
    var footerSlot = $('[data-component="footer"]');
    if (!$("#i-shield")) body.insertAdjacentHTML("afterbegin", SPRITE);

    if (headerSlot) {
      headerSlot.outerHTML =
        '<a class="skip-link" href="#main">' + esc(t("a11y.skip")) + '</a>' +
        '<header class="site-header" id="header"><div class="container site-header__inner">' +
          brandHtml(isHome ? "#home" : "index.html") +
          '<nav class="nav" aria-label="' + esc(t("a11y.mainNav")) + '"><ul class="nav__list">' +
            NAV.map(function (n) {
              var current = (page === n.id) ? ' aria-current="page"' : "";
              return '<li><a class="nav__link" href="' + n.href + '" data-nav="' + n.id + '"' + current + '>' + esc(t(n.key)) + '</a></li>';
            }).join("") +
          '</ul></nav>' +
          '<div class="header-actions">' +
            '<button class="lang-switch" type="button" data-action="toggle-lang" aria-label="' + esc(t("a11y.switchLang")) + '">' + icon("lang", "icon--sm") + '<span class="lang-switch__label">' + esc(t("nav.langLabel")) + '</span></button>' +
            '<span data-slot="account"></span>' +
            '<a class="btn btn--sm header-cta" href="sell.html">' + esc(t("cta.startSelling")) + '</a>' +
            '<button class="icon-btn menu-toggle" type="button" data-action="open-menu" aria-controls="drawer" aria-expanded="false" aria-label="' + esc(t("a11y.openMenu")) + '">' + icon("menu") + '</button>' +
          '</div>' +
        '</div></header>' +
        '<div class="drawer" id="drawer" aria-hidden="true"><div class="drawer__backdrop" data-action="close-menu"></div>' +
          '<div class="drawer__panel" role="dialog" aria-modal="true" aria-label="' + esc(t("a11y.menu")) + '">' +
            '<div class="drawer__top">' + brandHtml(isHome ? "#home" : "index.html") +
              '<button class="icon-btn" type="button" data-action="close-menu" aria-label="' + esc(t("a11y.closeMenu")) + '">' + icon("close") + '</button></div>' +
            '<ul class="drawer__list">' +
              NAV.map(function (n) {
                return '<li><a class="drawer__link" href="' + n.href + '" data-action="close-menu" data-nav="' + n.id + '"' + (page === n.id ? ' aria-current="page"' : "") + '><span>' + esc(t(n.key)) + '</span>' + icon("arrow", "icon--sm") + '</a></li>';
              }).join("") +
              '<li data-slot="drawer-account"></li>' +
            '</ul>' +
            '<div class="drawer__actions">' +
              '<a class="btn btn--block" href="sell.html">' + esc(t("cta.startSelling")) + '</a>' +
              '<a class="btn btn--outline btn--block" href="marketplace.html">' + esc(t("cta.explore")) + '</a>' +
            '</div>' +
          '</div></div>';
    }

    if (footerSlot) {
      footerSlot.outerHTML =
        '<footer class="footer"><div class="container">' +
          '<div class="footer__grid">' +
            '<div>' + brandHtml(isHome ? "#home" : "index.html") + '<p class="footer__tag">' + esc(t("footer.tag")) + '</p></div>' +
            '<nav aria-labelledby="f-explore"><h2 id="f-explore">' + esc(t("footer.explore")) + '</h2><ul class="footer__links">' +
              '<li><a href="marketplace.html">' + esc(t("nav.marketplace")) + '</a></li>' +
              '<li><a href="sell.html">' + esc(t("cta.startSelling")) + '</a></li>' +
              '<li><a href="' + link("#how") + '">' + esc(t("nav.how")) + '</a></li>' +
              '<li><a href="' + link("#protection") + '">' + esc(t("nav.protection")) + '</a></li>' +
            '</ul></nav>' +
            '<nav aria-labelledby="f-company"><h2 id="f-company">' + esc(t("footer.company")) + '</h2><ul class="footer__links">' +
              '<li><a href="' + link("#about") + '">' + esc(t("footer.about")) + '</a></li>' +
              '<li><a href="' + link("#contact") + '">' + esc(t("nav.contact")) + '</a></li>' +
              '<li><a href="privacy.html">' + esc(t("footer.privacy")) + '</a></li>' +
              '<li><a href="terms.html">' + esc(t("footer.terms")) + '</a></li>' +
            '</ul></nav>' +
            '<div class="footer__social"><h2>' + esc(t("footer.follow")) + '</h2><ul class="footer__links">' + socialHtml() + '</ul></div>' +
          '</div>' +
          '<div class="footer__bottom"><div>' +
            '<p>© ' + new Date().getFullYear() + ' Pheri Nepal. ' + esc(t("footer.rights")) + '</p>' +
            '<p class="footer__disclaimer">' + esc(t("footer.disclaimer")) + '</p></div>' +
            '<p class="footer__credit">' + esc(t("footer.credit")) + ' <strong>Avinash Dangol</strong></p>' +
          '</div>' +
        '</div></footer>';
    }
  }

  function socialHtml() {
    var social = CONFIG.social || {};
    var keys = Object.keys(social).filter(function (k) { return /^https:\/\//.test(social[k] || ""); });
    if (!keys.length) return '<li><span class="badge badge--on-dark">' + esc(t("social.soon")) + '</span></li>';
    return keys.map(function (k) { return '<li><a href="' + esc(social[k]) + '" target="_blank" rel="noopener noreferrer">' + esc(t("social." + k)) + '</a></li>'; }).join("");
  }

  function renderHeaderAccount() {
    var slot = $('[data-slot="account"]');
    var dslot = $('[data-slot="drawer-account"]');
    if (!slot) return;
    if (!live) { slot.innerHTML = ""; if (dslot) dslot.innerHTML = ""; return; }
    if (auth.user) {
      slot.innerHTML = (auth.isAdmin ? '<a class="icon-btn admin-btn" href="admin.html" aria-label="' + esc(t("nav.admin")) + '" title="' + esc(t("nav.admin")) + '"' + (page === "admin" ? ' aria-current="page"' : "") + '>' + icon("shield") + '</a>' : "") +
        '<a class="icon-btn msg-btn" href="messages.html" data-msg-link aria-label="' + esc(t("nav.messages")) + '"' + (page === "messages" ? ' aria-current="page"' : "") + '>' + icon("chat") + '<span class="msg-btn__badge" data-unread hidden></span></a>' +
        '<a class="icon-btn account-btn" href="account.html" aria-label="' + esc(t("nav.account")) + '"' + (page === "account" ? ' aria-current="page"' : "") + '>' + icon("user") + '</a>';
      if (dslot) dslot.innerHTML = '<a class="drawer__link" href="messages.html"><span>' + esc(t("nav.messages")) + ' <span class="msg-btn__badge msg-btn__badge--inline" data-unread hidden></span></span>' + icon("chat", "icon--sm") + '</a>' +
        '<a class="drawer__link" href="account.html"><span>' + esc(t("nav.account")) + '</span>' + icon("user", "icon--sm") + '</a>' +
        (auth.isAdmin ? '<a class="drawer__link" href="admin.html"><span>' + esc(t("nav.admin")) + '</span>' + icon("shield", "icon--sm") + '</a>' : "");
    } else {
      slot.innerHTML = '<a class="btn btn--sm btn--outline signin-btn" href="account.html">' + esc(t("nav.signin")) + '</a>';
      if (dslot) dslot.innerHTML = '<a class="drawer__link" href="account.html"><span>' + esc(t("nav.signin")) + '</span>' + icon("user", "icon--sm") + '</a>';
    }
  }

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(msg, isError) {
    var el = $("#toast");
    if (!el) {
      body.insertAdjacentHTML("beforeend", '<div class="toast" id="toast" role="status" aria-live="polite">' + icon("check", "icon--sm") + '<span id="toast-text"></span></div>');
      el = $("#toast");
    }
    $("#toast-text").textContent = msg;
    el.classList.toggle("toast--error", !!isError);
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-visible"); }, isError ? 5000 : 3200);
  }

  /* ---------- Drawer behaviour ---------- */
  var lastFocus = null;
  function openMenu() {
    var drawer = $("#drawer"), btn = $('[data-action="open-menu"]');
    lastFocus = document.activeElement;
    drawer.classList.add("is-open"); drawer.setAttribute("aria-hidden", "false");
    btn.setAttribute("aria-expanded", "true"); body.classList.add("is-locked");
    setTimeout(function () { var b = $(".drawer__panel .icon-btn"); b && b.focus(); }, 50);
  }
  function closeMenu(restore) {
    var drawer = $("#drawer"); if (!drawer || !drawer.classList.contains("is-open")) return;
    drawer.classList.remove("is-open"); drawer.setAttribute("aria-hidden", "true");
    $('[data-action="open-menu"]').setAttribute("aria-expanded", "false"); body.classList.remove("is-locked");
    if (restore && lastFocus) lastFocus.focus();
  }
  document.addEventListener("keydown", function (e) {
    var drawer = $("#drawer");
    if (!drawer || !drawer.classList.contains("is-open")) return;
    if (e.key === "Escape") { closeMenu(true); return; }
    if (e.key !== "Tab") return;
    var f = $$("a[href], button:not([disabled])", drawer).filter(function (el) { return el.offsetParent !== null; });
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  window.addEventListener("resize", function () { if (window.innerWidth >= 1024) closeMenu(false); });
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-action]");
    if (!el) return;
    var a = el.getAttribute("data-action");
    if (a === "open-menu") openMenu();
    else if (a === "close-menu") closeMenu(el.tagName !== "A");
    else if (a === "toggle-lang") { i18n.toggle(); toast(t("toast.lang")); }
  });
  window.addEventListener("scroll", function () { var h = $("#header"); if (h) h.classList.toggle("is-scrolled", window.scrollY > 8); }, { passive: true });

  /* ---------- Reveal on scroll ---------- */
  var revealObserver = ("IntersectionObserver" in window && !reduceMotion) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-visible"); revealObserver.unobserve(en.target); } });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }) : null;
  function observeReveal(root) {
    $$(".reveal:not(.is-visible)", root).forEach(function (el) { if (revealObserver) revealObserver.observe(el); else el.classList.add("is-visible"); });
  }

  /* ---------- Favourites (saved to the account) ---------- */
  var favIds = {};
  function loadFavs() {
    favIds = {};
    if (!sb || !auth.user) return Promise.resolve();
    return sb.from("favourites").select("listing_id").then(function (r) {
      (r.data || []).forEach(function (f) { favIds[f.listing_id] = true; });
      syncFavButtons();
    });
  }
  function isFav(id) { return !!favIds[id]; }
  function toggleFav(id) {
    if (!sb) return;
    if (!auth.user) { toast(t("toast.signinToSave")); setTimeout(function () { window.location.href = "account.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search); }, 900); return; }
    var on = !isFav(id);
    if (on) favIds[id] = true; else delete favIds[id];
    syncFavButtons();
    var q = on ? sb.from("favourites").insert({ listing_id: id }) : sb.from("favourites").delete().eq("listing_id", id).eq("user_id", auth.user.id);
    q.then(function (r) {
      if (r.error) { if (on) delete favIds[id]; else favIds[id] = true; syncFavButtons(); toast(errorText(r.error), true); }
      else toast(t(on ? "toast.saved" : "toast.removed"));
    });
  }
  function syncFavButtons() {
    $$("[data-fav]").forEach(function (b) {
      var on = isFav(b.getAttribute("data-fav"));
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var name = b.getAttribute("data-name") || "";
      b.setAttribute("aria-label", t(on ? "product.unsave" : "product.save", { name: name }));
      var lbl = b.querySelector("[data-fav-label]");
      if (lbl) lbl.textContent = t(on ? "modal.saved" : "modal.save");
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-fav]");
    if (b && !b.hasAttribute("data-demo")) { e.preventDefault(); toggleFav(b.getAttribute("data-fav")); }
  });

  /* ---------- Listing card (real listings) ---------- */
  function listingCard(l, opts) {
    opts = opts || {};
    var name = esc(l.title);
    var img = photoUrl((l.images || [])[0]);
    var status = l.status !== "active" ? '<span class="product__status badge ' + (l.status === "sold" ? "badge--considering" : "badge--planned") + '">' + esc(t("status." + l.status)) + '</span>' : "";
    return '<article class="product">' +
      '<div class="product__media">' + (img ? '<img src="' + esc(img) + '" alt="' + name + '" width="400" height="400" loading="lazy" decoding="async">' : '<span class="product__noimg">' + icon("image", "icon--lg") + '</span>') + status + '</div>' +
      '<div class="product__body">' +
        '<h3 class="product__title">' + name + '</h3>' +
        '<span class="product__price">' + esc(priceText(l.price)) + '</span>' +
        '<span class="product__meta">' + esc(t("cond." + l.condition)) + ' · ' + esc(cityLabel(l.city)) + '</span>' +
      '</div>' +
      '<a class="product__open" href="listing.html?id=' + encodeURIComponent(l.id) + '" aria-label="' + esc(t("product.open", { name: l.title, price: priceText(l.price) })) + '"></a>' +
      (opts.noFav ? "" : '<button class="product__fav" type="button" data-fav="' + esc(l.id) + '" data-name="' + name + '" aria-pressed="' + (isFav(l.id) ? "true" : "false") + '">' + icon("heart", "icon--sm") + '</button>') +
      (opts.actions ? '<div class="product__actions">' + opts.actions + '</div>' : "") +
    '</article>';
  }

  /* ---------- Negotiation helpers ---------- */
  /* Suggested offers: about 5%, 10% and 15% below the asking price, rounded to
     a friendly number (Rs. 1,000 -> 950 / 900 / 850). */
  function offerSuggestions(price) {
    price = Number(price) || 0;
    if (price < 100) return [];
    var step = price >= 20000 ? 500 : price >= 5000 ? 100 : price >= 1000 ? 50 : 10;
    var out = [];
    [0.05, 0.10, 0.15].forEach(function (d) {
      var v = Math.round(price * (1 - d) / step) * step;
      if (v > 0 && v < price && out.indexOf(v) === -1) out.push(v);
    });
    return out;
  }
  /* Open (or create) the buyer's chat for a listing; optionally send a first message/offer. */
  function startChat(listingId, first) {
    var uid = auth.user.id;
    return sb.from("conversations").select("id").eq("listing_id", listingId).eq("buyer_id", uid).maybeSingle()
      .then(function (r) {
        if (r.data) return r.data.id;
        return sb.from("conversations").insert({ listing_id: listingId }).select("id").single().then(function (r2) { if (r2.error) throw r2.error; return r2.data.id; });
      })
      .then(function (cid) {
        if (!first) return cid;
        return sb.from("messages").insert(Object.assign({ conversation_id: cid }, first)).then(function (r3) { if (r3.error) throw r3.error; return cid; });
      });
  }

  /* ---------- Unread messages badge ---------- */
  var unread = 0, unreadTimer = null, unreadChannel = null;
  function refreshUnread() {
    if (!sb || !auth.user) { unread = 0; paintUnread(); return; }
    sb.rpc("unread_count").then(function (r) { if (!r.error) { unread = r.data || 0; paintUnread(); } });
  }
  function paintUnread() {
    $$("[data-unread]").forEach(function (el) { el.textContent = unread ? (unread > 9 ? "9+" : i18n.num(unread)) : ""; el.hidden = !unread; });
    $$("[data-msg-link]").forEach(function (a) { a.setAttribute("aria-label", t("nav.messages") + (unread ? " (" + t("msg.unreadN", { n: unread }) + ")" : "")); });
  }
  function watchUnread() {
    clearInterval(unreadTimer);
    if (unreadChannel) { sb.removeChannel(unreadChannel); unreadChannel = null; }
    if (!sb || !auth.user) return;
    refreshUnread();
    unreadTimer = setInterval(refreshUnread, 30000);
    unreadChannel = sb.channel("unread-" + auth.user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, refreshUnread)
      .subscribe();
  }

  /* ---------- Options for selects ---------- */
  function optionsHtml(values, prefix, selected, placeholderKey) {
    return (placeholderKey ? '<option value="">' + esc(t(placeholderKey)) + '</option>' : "") +
      values.map(function (v) { return '<option value="' + esc(v) + '"' + (v === selected ? " selected" : "") + '>' + esc(t(prefix + v)) + '</option>'; }).join("");
  }

  /* ---------- Boot ---------- */
  var readyFns = [];
  function ready(fn) { readyFns.push(fn); }

  window.Pheri.core = {
    $: $, $$: $$, esc: esc, icon: icon, param: param, toast: toast, scrollToId: scrollToId, reduceMotion: reduceMotion,
    live: live, sb: sb, auth: auth, onAuth: onAuth, errorText: errorText, photoUrl: photoUrl,
    CATEGORIES: CATEGORIES, CONDITIONS: CONDITIONS, CITIES: CITIES, cityLabel: cityLabel, priceText: priceText, dateText: dateText,
    listingCard: listingCard, optionsHtml: optionsHtml, syncFavButtons: syncFavButtons, isFav: isFav, observeReveal: observeReveal,
    page: page, isHome: isHome, ready: ready,
    offerSuggestions: offerSuggestions, startChat: startChat, refreshUnread: refreshUnread
  };
  window.Pheri.ready = ready;

  document.addEventListener("DOMContentLoaded", function () {
    i18n.init();
    renderChrome();
    readyFns.forEach(function (fn) { fn(); });
    observeReveal(document);

    i18n.onChange(function () {
      // Re-render shared chrome in the new language, keeping scroll position
      var y = window.scrollY;
      var header = $(".site-header"), drawer = $("#drawer"), footer = $(".footer"), skip = $(".skip-link");
      if (header) { header.insertAdjacentHTML("beforebegin", '<div data-component="header"></div>'); header.remove(); }
      if (drawer) drawer.remove();
      if (skip) skip.remove();
      if (footer) { footer.insertAdjacentHTML("beforebegin", '<div data-component="footer"></div>'); footer.remove(); }
      renderChrome();
      renderHeaderAccount();
      paintUnread();
      window.scrollTo(0, y);
    });

    if (!sb) { emitAuth(); return; }
    sb.auth.getSession().then(function (r) {
      auth.user = r.data && r.data.session ? r.data.session.user : null;
      return Promise.all([loadAdmin(), loadFavs()]);
    }).then(emitAuth, emitAuth);
    sb.auth.onAuthStateChange(function (event, session) {
      var prev = auth.user && auth.user.id;
      auth.user = session ? session.user : null;
      auth.lastEvent = event;
      if ((auth.user && auth.user.id) !== prev || event === "PASSWORD_RECOVERY") {
        Promise.all([loadAdmin(), loadFavs()]).then(emitAuth, emitAuth);
      }
    });
  });
})();
