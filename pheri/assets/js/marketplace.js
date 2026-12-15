/* Marketplace: browse, filter, search and sort live listings. */
(function () {
  "use strict";
  var C = window.Pheri.core, i18n = window.Pheri.i18n, t = i18n.t;
  var $ = C.$, esc = C.esc;
  var PAGE = 24;
  var state = { cat: "all", q: "", city: "", sort: "new", page: 0, items: [], total: 0, loading: false };

  function readParams() {
    var cat = C.param("cat"); if (C.CATEGORIES.indexOf(cat) > -1) state.cat = cat;
    state.q = (C.param("q") || "").slice(0, 60);
    var city = C.param("city"); if (C.CITIES.indexOf(city) > -1) state.city = city;
    var sort = C.param("sort"); if (["new", "low", "high"].indexOf(sort) > -1) state.sort = sort;
  }
  function writeParams() {
    var p = new URLSearchParams();
    if (state.cat !== "all") p.set("cat", state.cat);
    if (state.q) p.set("q", state.q);
    if (state.city) p.set("city", state.city);
    if (state.sort !== "new") p.set("sort", state.sort);
    var qs = p.toString();
    try { history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "")); } catch (e) { /* ignore */ }
  }

  function renderControls() {
    $("#cat-chips").innerHTML = ["all"].concat(C.CATEGORIES).map(function (c) {
      return '<button class="chip" type="button" data-cat="' + c + '" aria-pressed="' + (state.cat === c) + '">' + esc(t("cat." + c)) + "</button>";
    }).join("");
    $("#city").innerHTML = '<option value="">' + esc(t("mk.allCities")) + "</option>" +
      C.CITIES.filter(function (c) { return c !== "other"; }).map(function (c) { return '<option value="' + c + '"' + (state.city === c ? " selected" : "") + ">" + esc(C.cityLabel(c)) + "</option>"; }).join("");
    $("#sort").innerHTML = ["new", "low", "high"].map(function (s) { return '<option value="' + s + '"' + (state.sort === s ? " selected" : "") + ">" + esc(t("mk.sort." + s)) + "</option>"; }).join("");
    $("#q").value = state.q;
  }

  function query(from) {
    var q = C.sb.from("listings").select("id,title,price,condition,city,images,status", { count: "exact" }).eq("status", "active");
    if (state.cat !== "all") q = q.eq("category", state.cat);
    if (state.city) q = q.eq("city", state.city);
    if (state.q) q = q.ilike("title", "%" + state.q.replace(/[%_\\]/g, "\\$&") + "%");
    if (state.sort === "low") q = q.order("price", { ascending: true });
    else if (state.sort === "high") q = q.order("price", { ascending: false });
    q = q.order("created_at", { ascending: false });
    return q.range(from, from + PAGE - 1);
  }

  var reqId = 0;
  function load(reset) {
    if (!C.live) { $("#grid").innerHTML = ""; showEmpty(t("live.notConnected")); return; }
    if (reset) { state.page = 0; state.items = []; $("#grid").innerHTML = skeletons(8); }
    var my = ++reqId;
    state.loading = true;
    query(state.page * PAGE).then(function (r) {
      if (my !== reqId) return;
      state.loading = false;
      if (r.error) { $("#grid").innerHTML = ""; showEmpty(C.errorText(r.error)); return; }
      state.items = state.items.concat(r.data || []);
      state.total = r.count || state.items.length;
      render();
    });
  }
  function skeletons(n) { var s = ""; for (var i = 0; i < n; i++) s += '<div class="product product--skeleton" aria-hidden="true"><div class="product__media"></div><div class="product__body"><span></span><span></span></div></div>'; return s; }
  function showEmpty(html) { var e = $("#empty"); e.hidden = false; e.innerHTML = html; }

  function render() {
    $("#grid").innerHTML = state.items.map(function (l) { return C.listingCard(l); }).join("");
    $("#count").textContent = state.items.length ? t("mk.count", { n: i18n.num(state.total) }) : "";
    var filtered = state.cat !== "all" || state.city || state.q;
    if (!state.items.length) {
      showEmpty(filtered
        ? "<p>" + esc(t("mk.noMatch")) + '</p><button class="btn btn--outline" type="button" id="clear">' + esc(t("mk.clear")) + "</button>"
        : "<p><strong>" + esc(t("market.noneTitle")) + "</strong></p><p>" + esc(t("market.noneBody")) + '</p><a class="btn" href="sell.html">' + esc(t("market.beFirst")) + "</a>");
    } else $("#empty").hidden = true;
    $("#more").hidden = state.items.length >= state.total;
    C.syncFavButtons();
  }

  C.ready(function () {
    readParams();
    renderControls();
    load(true);

    $("#cat-chips").addEventListener("click", function (e) {
      var b = e.target.closest("[data-cat]"); if (!b) return;
      state.cat = b.getAttribute("data-cat");
      Array.prototype.forEach.call(document.querySelectorAll("[data-cat]"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      writeParams(); load(true);
    });
    $("#city").addEventListener("change", function () { state.city = this.value; writeParams(); load(true); });
    $("#sort").addEventListener("change", function () { state.sort = this.value; writeParams(); load(true); });
    var timer;
    $("#q").addEventListener("input", function () {
      var v = this.value.trim();
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = v; writeParams(); load(true); }, 300);
    });
    $("#filters").addEventListener("submit", function (e) { e.preventDefault(); state.q = $("#q").value.trim(); writeParams(); load(true); });
    $("#more").addEventListener("click", function () { if (state.loading) return; state.page++; load(false); });
    $("#empty").addEventListener("click", function (e) {
      if (!e.target.closest("#clear")) return;
      state.cat = "all"; state.city = ""; state.q = ""; renderControls(); writeParams(); load(true);
    });
    i18n.onChange(function () { renderControls(); render(); });
    C.onAuth(function () { C.syncFavButtons(); });
  });
})();
