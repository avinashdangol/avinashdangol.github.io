/* ==========================================================================
   Pheri i18n: English / Nepali switching
   - English page text is the HTML itself (captured on load).
   - Other languages come from window.PHERI_LOCALES[lang].
   - Mark text with data-i18n="key"; attributes with
     data-i18n-attr="aria-label:key;placeholder:key2".
   ========================================================================== */
(function () {
  "use strict";
  var LOCALES = window.PHERI_LOCALES || {};
  var CONFIG = window.PHERI_CONFIG || {};
  var STORAGE_KEY = "pheri-lang";
  var SUPPORTED = ["en", "ne"];
  var originals = new WeakMap();     // element -> original English innerHTML
  var originalAttrs = new WeakMap(); // element -> {attr: original value}
  var listeners = [];
  var lang = "en";

  function store(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* storage unavailable */ } }
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  /* Translate a key; {placeholders} are filled from vars. */
  function t(key, vars) {
    var dict = LOCALES[lang] || {};
    var str = dict[key];
    if (str == null) str = (LOCALES.en || {})[key];
    if (str == null) return key;
    if (vars) str = str.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
    return str;
  }

  /* Numbers in Devanagari digits for Nepali, grouped like 1,800 */
  var NE_DIGITS = "०१२३४५६७८९";
  function num(n) {
    var s = Number(n).toLocaleString("en-US");
    return lang === "ne" ? s.replace(/\d/g, function (d) { return NE_DIGITS[d]; }) : s;
  }

  function capture(root) {
    (root || document).querySelectorAll("[data-i18n]").forEach(function (el) {
      if (!originals.has(el)) originals.set(el, el.innerHTML);
    });
    (root || document).querySelectorAll("[data-i18n-attr]").forEach(function (el) {
      if (originalAttrs.has(el)) return;
      var map = {};
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var attr = pair.split(":")[0].trim();
        if (attr) map[attr] = el.getAttribute(attr) || "";
      });
      originalAttrs.set(el, map);
    });
  }

  function apply(root) {
    root = root || document;
    capture(root);
    var dict = LOCALES[lang] || {};
    root.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      var value = lang === "en" ? originals.get(el) : dict[key];
      if (value == null) value = originals.get(el);
      if (el.innerHTML !== value) el.innerHTML = value;
    });
    root.querySelectorAll("[data-i18n-attr]").forEach(function (el) {
      var orig = originalAttrs.get(el) || {};
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var parts = pair.split(":");
        var attr = (parts[0] || "").trim(), key = (parts[1] || "").trim();
        if (!attr || !key) return;
        var value = lang === "en" ? (LOCALES.en && LOCALES.en[key]) || orig[attr] : dict[key];
        if (value == null) value = orig[attr];
        el.setAttribute(attr, value);
      });
    });
  }

  function updateDocument() {
    var html = document.documentElement;
    html.lang = lang;
    var title = t("meta.title");
    if (title !== "meta.title" && document.body.hasAttribute("data-page-home")) document.title = title;
    var desc = document.querySelector('meta[name="description"]');
    var d = t("meta.description");
    if (desc && d !== "meta.description" && document.body.hasAttribute("data-page-home")) desc.setAttribute("content", d);
  }

  function setLang(next, opts) {
    if (SUPPORTED.indexOf(next) === -1) next = "en";
    lang = next;
    store(STORAGE_KEY, lang);
    updateDocument();
    apply();
    listeners.forEach(function (fn) { fn(lang, opts || {}); });
  }

  function init() {
    capture();
    var saved = read(STORAGE_KEY);
    var initial = SUPPORTED.indexOf(saved) > -1 ? saved : (SUPPORTED.indexOf(CONFIG.defaultLang) > -1 ? CONFIG.defaultLang : "en");
    lang = initial;
    updateDocument();
    if (lang !== "en") apply();
  }

  window.Pheri = window.Pheri || {};
  window.Pheri.i18n = {
    t: t,
    num: num,
    apply: apply,
    init: init,
    get lang() { return lang; },
    set: setLang,
    toggle: function () { setLang(lang === "en" ? "ne" : "en", { user: true }); },
    onChange: function (fn) { listeners.push(fn); }
  };
})();
