/* Admin: reports, listings moderation, contact messages. Only for accounts in public.admins. */
(function () {
  "use strict";
  var C = window.Pheri.core, i18n = window.Pheri.i18n, t = i18n.t;
  var $ = C.$, esc = C.esc;
  var root = $("#admin-root");
  var tab = "orders";
  var data = { reports: null, listings: null, messages: null, orders: null };

  function render() {
    if (!C.live) { root.innerHTML = '<div class="market__empty">' + esc(t("live.notConnected")) + "</div>"; return; }
    if (!C.auth.user) { root.innerHTML = '<div class="card gate"><h1 class="page-title">' + esc(t("nav.admin")) + '</h1><a class="btn" href="account.html?next=admin.html">' + esc(t("nav.signin")) + "</a></div>"; return; }
    if (!C.auth.isAdmin) { root.innerHTML = '<div class="card gate"><h1 class="page-title">' + esc(t("adm.noAccess")) + "</h1><p>" + esc(t("adm.noAccessBody")) + "</p></div>"; return; }
    root.innerHTML = '<h1 class="page-title">' + esc(t("nav.admin")) + "</h1>" +
      '<div class="tabs" role="tablist">' + ["orders", "reports", "listings", "messages", "plan"].map(function (k) { return '<button type="button" role="tab" aria-selected="' + (tab === k) + '" data-tab="' + k + '">' + esc(t("adm.tab." + k)) + "</button>"; }).join("") + "</div>" +
      '<div id="panel" role="tabpanel">' + panel() + "</div>";
    if (tab === "plan") i18n.apply($("#panel"));
  }

  function panel() {
    if (tab === "plan") {
      var tpl = $("#plan-tpl");
      return '<div class="notice">' + C.icon("lock", "icon--sm") + "<p>" + esc(t("adm.planNote")) + "</p></div>" + (tpl ? tpl.innerHTML : "");
    }
    if (tab === "orders") return window.Pheri.orders.listHtml(data.orders, true);
    var list = data[tab];
    if (list === null) return '<div class="loading">' + esc(t("common.loading")) + "</div>";
    if (!list.length) return '<div class="market__empty">' + esc(t("adm.empty")) + "</div>";
    if (tab === "reports") return '<ul class="rows">' + list.map(function (r) {
      var l = r.listing || {};
      return '<li class="row card"><div><a href="listing.html?id=' + encodeURIComponent(r.listing_id) + '"><strong>' + esc(l.title || r.listing_id) + "</strong></a>" +
        '<span class="row__meta">' + esc(r.reason) + " · " + esc(C.dateText(r.created_at)) + " · " + esc(t("status." + (l.status || "active"))) + "</span></div>" +
        '<div class="btn-row">' + (l.status !== "hidden" ? '<button class="btn btn--sm btn--danger" type="button" data-hide="' + esc(r.listing_id) + '" data-report="' + esc(r.id) + '">' + esc(t("adm.hide")) + "</button>" : "") +
        '<button class="btn btn--sm btn--outline" type="button" data-resolve="' + esc(r.id) + '">' + esc(t("adm.dismiss")) + "</button></div></li>";
    }).join("") + "</ul>";
    if (tab === "listings") return '<ul class="rows">' + list.map(function (l) {
      return '<li class="row card"><div><a href="listing.html?id=' + encodeURIComponent(l.id) + '"><strong>' + esc(l.title) + "</strong></a>" +
        '<span class="row__meta">' + esc(C.priceText(l.price)) + " · " + esc(C.cityLabel(l.city)) + " · " + esc((l.seller && l.seller.display_name) || "") + " · " + esc(C.dateText(l.created_at)) + " · " + esc(t("status." + l.status)) + "</span></div>" +
        '<div class="btn-row">' + (l.status === "hidden" ? '<button class="btn btn--sm btn--outline" type="button" data-unhide="' + esc(l.id) + '">' + esc(t("adm.unhide")) + "</button>" : '<button class="btn btn--sm btn--danger" type="button" data-hide="' + esc(l.id) + '">' + esc(t("adm.hide")) + "</button>") + "</div></li>";
    }).join("") + "</ul>";
    return '<ul class="rows">' + list.map(function (m) {
      return '<li class="row card"><div><strong>' + esc(m.name) + "</strong> · " + esc(m.contact) + '<span class="row__meta">' + esc(m.role) + " · " + esc(C.dateText(m.created_at)) + "</span>" + (m.message ? '<p class="row__msg">' + esc(m.message) + "</p>" : "") + "</div></li>";
    }).join("") + "</ul>";
  }

  function loadOrders() {
    window.Pheri.orders.load({ limit: 200 }).then(function (list) {
      var rank = { disputed: 0, agreed: 1, shipped: 1 };
      data.orders = list.sort(function (a, b) { return (rank[a.status] == null ? 2 : rank[a.status]) - (rank[b.status] == null ? 2 : rank[b.status]); });
      refresh();
    });
  }
  window.Pheri.orders.bind(root, loadOrders);
  function load() {
    loadOrders();
    C.sb.from("reports").select("id, listing_id, reason, created_at, listing:listings(title,status)").eq("resolved", false).order("created_at", { ascending: false }).limit(100)
      .then(function (r) { data.reports = r.data || []; refresh(); });
    C.sb.from("listings").select("id,title,price,city,status,created_at, seller:profiles(display_name)").order("created_at", { ascending: false }).limit(100)
      .then(function (r) { data.listings = r.data || []; refresh(); });
    C.sb.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(100)
      .then(function (r) { data.messages = r.data || []; refresh(); });
  }
  function refresh() { if (tab === "plan") return; var p = $("#panel"); if (p) p.innerHTML = panel(); }

  function setStatus(id, status) {
    return C.sb.from("listings").update({ status: status }).eq("id", id).then(function (r) {
      if (r.error) { C.toast(C.errorText(r.error), true); return false; }
      (data.listings || []).forEach(function (l) { if (l.id === id) l.status = status; });
      (data.reports || []).forEach(function (x) { if (x.listing_id === id && x.listing) x.listing.status = status; });
      return true;
    });
  }
  function resolve(id) {
    return C.sb.from("reports").update({ resolved: true }).eq("id", id).then(function (r) {
      if (r.error) { C.toast(C.errorText(r.error), true); return; }
      data.reports = data.reports.filter(function (x) { return x.id !== id; });
    });
  }

  root.addEventListener("click", function (e) {
    var b;
    if ((b = e.target.closest("[data-tab]"))) { tab = b.getAttribute("data-tab"); render(); return; }
    if ((b = e.target.closest("[data-hide]"))) {
      var rid = b.getAttribute("data-report");
      setStatus(b.getAttribute("data-hide"), "hidden").then(function (ok) { if (!ok) return; (rid ? resolve(rid) : Promise.resolve()).then(function () { refresh(); C.toast(t("adm.hidden")); }); });
      return;
    }
    if ((b = e.target.closest("[data-unhide]"))) { setStatus(b.getAttribute("data-unhide"), "active").then(function (ok) { if (ok) { refresh(); C.toast(t("adm.restored")); } }); return; }
    if ((b = e.target.closest("[data-resolve]"))) { resolve(b.getAttribute("data-resolve")).then(refresh); }
  });

  C.ready(function () {
    C.onAuth(function () { render(); if (C.auth.isAdmin && data.reports === null) load(); });
    i18n.onChange(render);
  });
})();
