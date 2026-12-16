/* Orders and delivery tracking, shared by My account and Admin.
   Test mode: Pheri does not hold any money; statuses are updated by hand. */
(function () {
  "use strict";
  var C = window.Pheri.core, i18n = window.Pheri.i18n, t = i18n.t;
  var $ = C.$, esc = C.esc;

  var SELECT = "*, events:order_events(id, role, status, note, created_at)," +
    " buyer:profiles!orders_buyer_id_fkey(display_name), seller:profiles!orders_seller_id_fkey(display_name)," +
    " listing:listings(images)";
  var COURIERS = ["Pathao", "Nepal Can Move", "Upaya", "Pick n Drop", "Aramex Nepal"];
  var OPEN = ["agreed", "shipped", "disputed"];

  function load(opts) {
    var q = C.sb.from("orders").select(SELECT).order("created_at", { ascending: false }).limit(opts && opts.limit || 100);
    if (opts && opts.status) q = q.eq("status", opts.status);
    return q.then(function (r) {
      if (r.error) { C.toast(C.errorText(r.error), true); return []; }
      return (r.data || []).map(function (o) {
        o.events = (o.events || []).sort(function (a, b) { return a.id - b.id; });
        return o;
      });
    });
  }

  function roleOf(o, admin) {
    var uid = C.auth.user && C.auth.user.id;
    if (admin) return "admin";
    return uid === o.seller_id ? "seller" : uid === o.buyer_id ? "buyer" : "admin";
  }
  function when(iso) {
    var d = new Date(iso);
    return C.dateText(iso) + " " + d.toLocaleTimeString(i18n.lang === "ne" ? "ne-NP" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  function badge(status) {
    var cls = status === "completed" ? "badge--live" : status === "disputed" ? "badge--planned" : status === "agreed" || status === "shipped" ? "" : "badge--considering";
    return '<span class="badge ' + cls + '">' + esc(t("ord.st." + status)) + "</span>";
  }

  function tracker(o) {
    var steps = ["agreed", "shipped", "completed"];
    var reached = { agreed: 0, shipped: 1, disputed: 1, completed: 2, refunded: 2, cancelled: -1 }[o.status];
    if (o.status === "disputed" && !o.events.some(function (e) { return e.status === "shipped"; })) reached = 0;
    return '<ol class="tracker' + (o.status === "cancelled" ? " tracker--off" : "") + '">' + steps.map(function (s, i) {
      var label = s === "shipped" && o.method === "meetup" ? t("ord.step.handed") : t("ord.step." + s);
      var state = i <= reached ? "is-done" : i === reached + 1 && OPEN.indexOf(o.status) > -1 ? "is-next" : "";
      return '<li class="' + state + '"><span class="tracker__dot">' + (i <= reached ? C.icon("check", "icon--sm") : i + 1) + "</span><span>" + esc(label) + "</span></li>";
    }).join("") + "</ol>";
  }

  function history(o) {
    return '<details class="ord-history"><summary>' + esc(t("ord.history", { n: i18n.num(o.events.length) })) + '</summary><ol>' +
      o.events.map(function (e) {
        return '<li><time>' + esc(when(e.created_at)) + "</time><span><strong>" + esc(t("ord.ev." + e.status, { who: t("ord.role." + e.role) })) + "</strong>" + (e.note ? "<em>" + esc(e.note) + "</em>" : "") + "</span></li>";
      }).join("") + "</ol></details>";
  }

  function actions(o, role) {
    var id = esc(o.id), h = "";
    if (role === "seller" && o.status === "agreed") {
      if (o.method === "courier") {
        h += '<form class="ord-form" data-oform="ship" data-oid="' + id + '">' +
          '<div class="form__row"><div class="field"><label for="c-' + id + '">' + esc(t("ord.courier")) + '</label><input class="input" id="c-' + id + '" name="courier" list="couriers" maxlength="60" required></div>' +
          '<div class="field"><label for="tn-' + id + '">' + esc(t("ord.trackingNo")) + '</label><input class="input" id="tn-' + id + '" name="tracking" maxlength="80" required></div></div>' +
          '<button class="btn btn--sm" type="submit">' + C.icon("package", "icon--sm") + esc(t("ord.markShipped")) + "</button></form>";
      } else {
        h += '<button class="btn btn--sm" type="button" data-oact="ship" data-oid="' + id + '">' + C.icon("check", "icon--sm") + esc(t("ord.markHanded")) + "</button>";
      }
    }
    if (role === "buyer" && o.status === "shipped") h += '<button class="btn btn--sm" type="button" data-oact="received" data-oid="' + id + '">' + C.icon("check", "icon--sm") + esc(t("ord.received")) + "</button>";
    if ((role === "buyer" || role === "seller") && o.status === "agreed") h += '<button class="btn btn--sm btn--outline" type="button" data-oact="cancel" data-oid="' + id + '">' + esc(t("ord.cancel")) + "</button>";
    if (role === "buyer" && (o.status === "agreed" || o.status === "shipped")) {
      h += '<details class="ord-dispute"><summary class="btn btn--sm btn--outline">' + C.icon("flag", "icon--sm") + esc(t("ord.problem")) + '</summary>' +
        '<form class="ord-form" data-oform="dispute" data-oid="' + id + '"><label class="sr-only" for="d-' + id + '">' + esc(t("ord.problemWhat")) + '</label>' +
        '<textarea class="input" id="d-' + id + '" name="note" rows="3" maxlength="500" required placeholder="' + esc(t("ord.problemWhat")) + '"></textarea>' +
        '<button class="btn btn--sm btn--danger" type="submit">' + esc(t("ord.openDispute")) + "</button></form></details>";
    }
    if (role === "admin") {
      var adminBtns = "";
      if (o.status === "disputed") adminBtns += '<button class="btn btn--sm" type="submit" name="act" value="release">' + esc(t("ord.release")) + '</button><button class="btn btn--sm btn--danger" type="submit" name="act" value="refund">' + esc(t("ord.refund")) + "</button>";
      if (OPEN.indexOf(o.status) > -1) adminBtns += '<button class="btn btn--sm btn--outline" type="submit" name="act" value="cancel">' + esc(t("ord.cancel")) + "</button>";
      adminBtns += '<button class="btn btn--sm btn--outline" type="submit" name="act" value="note">' + esc(t("ord.addNote")) + "</button>";
      h += '<form class="ord-form ord-form--admin" data-oform="admin" data-oid="' + id + '"><label class="sr-only" for="an-' + id + '">' + esc(t("ord.adminNote")) + '</label>' +
        '<input class="input" id="an-' + id + '" name="note" maxlength="500" placeholder="' + esc(t("ord.adminNote")) + '"><div class="btn-row">' + adminBtns + "</div></form>";
    }
    return h ? '<div class="ord-actions">' + h + "</div>" : "";
  }

  function hint(o, role) {
    var k = null;
    if (o.status === "agreed") k = role === "seller" ? (o.method === "courier" ? "ord.h.sellerShip" : "ord.h.sellerHand") : role === "buyer" ? "ord.h.buyerWait" : null;
    if (o.status === "shipped") k = role === "buyer" ? "ord.h.buyerCheck" : role === "seller" ? "ord.h.sellerWait" : null;
    if (o.status === "disputed") k = role === "admin" ? "ord.h.admin" : "ord.h.disputed";
    return k ? '<p class="ord-hint">' + esc(t(k)) + "</p>" : "";
  }

  function cardHtml(o, admin) {
    var role = roleOf(o, admin);
    var img = o.listing && o.listing.images && o.listing.images[0] ? '<img src="' + esc(C.photoUrl(o.listing.images[0])) + '" alt="" width="64" height="64" loading="lazy">' : C.icon("package");
    var other = role === "seller" ? t("ord.buyer", { name: (o.buyer || {}).display_name || "—" }) :
      role === "buyer" ? t("ord.seller", { name: (o.seller || {}).display_name || "—" }) :
      t("ord.parties", { buyer: (o.buyer || {}).display_name || "—", seller: (o.seller || {}).display_name || "—" });
    return '<article class="ord card' + (o.status === "disputed" ? " ord--alert" : "") + '" id="o-' + esc(o.id) + '">' +
      '<header class="ord__head"><span class="ord__img">' + img + "</span>" +
        '<div class="ord__main"><a href="listing.html?id=' + encodeURIComponent(o.listing_id || "") + '"><strong>' + esc(o.title) + "</strong></a>" +
        '<span class="ord__meta">' + esc(C.priceText(o.amount)) + " · " + esc(t("ord.m." + o.method)) + " · " + esc(other) + "</span>" +
        '<span class="ord__meta">' + esc(t("ord.no", { id: o.id.slice(0, 8).toUpperCase() })) + " · " + esc(C.dateText(o.created_at)) +
        (role !== "admin" ? " · " + esc(t(role === "buyer" ? "ord.youBuy" : "ord.youSell")) : "") + "</span></div>" +
        badge(o.status) + "</header>" +
      tracker(o) +
      (o.courier || o.tracking_no ? '<p class="ord-track">' + C.icon("truck", "icon--sm") + "<span>" + esc(t("ord.via", { courier: o.courier || "—" })) + (o.tracking_no ? ' · <strong>' + esc(t("ord.trackingNo")) + ": " + esc(o.tracking_no) + "</strong>" : "") + "</span></p>" : "") +
      hint(o, role) + actions(o, role) + history(o) +
    "</article>";
  }

  function listHtml(list, admin) {
    var note = '<div class="notice">' + C.icon("info", "icon--sm") + "<p>" + esc(t("ord.testMode")) + "</p></div>";
    if (!list) return '<div class="loading">' + esc(t("common.loading")) + "</div>";
    if (!list.length) return note + '<div class="market__empty"><p>' + esc(t(admin ? "ord.emptyAdmin" : "ord.empty")) + "</p>" + (admin ? "" : '<a class="btn" href="messages.html">' + esc(t("nav.messages")) + "</a>") + "</div>";
    return note + '<datalist id="couriers">' + COURIERS.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + "</datalist>" +
      '<div class="ord-list">' + list.map(function (o) { return cardHtml(o, admin); }).join("") + "</div>";
  }

  function run(id, action, extra, btn) {
    if (btn) btn.disabled = true;
    extra = extra || {};
    return C.sb.rpc("update_order", { ord: id, action: action, p_courier: extra.courier || null, p_tracking: extra.tracking || null, p_note: extra.note || null }).then(function (r) {
      if (btn) btn.disabled = false;
      if (r.error) { C.toast(C.errorText(r.error), true); return false; }
      C.toast(t("ord.done." + action));
      return true;
    });
  }

  /* Wire up buttons and forms inside a container. onChange() reloads the list. */
  function bind(root, onChange) {
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-oact]");
      if (!b) return;
      if (b.getAttribute("data-oact") === "cancel" && !b.getAttribute("data-armed")) {
        b.setAttribute("data-armed", "1"); b.textContent = t("ord.cancelSure");
        setTimeout(function () { if (b.isConnected) { b.removeAttribute("data-armed"); b.textContent = t("ord.cancel"); } }, 4000);
        return;
      }
      run(b.getAttribute("data-oid"), b.getAttribute("data-oact"), null, b).then(function (ok) { if (ok) onChange(); });
    });
    root.addEventListener("submit", function (e) {
      var f = e.target.closest("[data-oform]");
      if (!f) return;
      e.preventDefault();
      var kind = f.getAttribute("data-oform"), id = f.getAttribute("data-oid");
      var val = function (n) { var el = f.elements[n]; return el ? el.value.trim() : ""; };
      var action = kind === "ship" ? "ship" : kind === "dispute" ? "dispute" : (e.submitter && e.submitter.value) || "note";
      if (action === "note" && !val("note")) { f.elements.note.focus(); return; }
      run(id, action, { courier: val("courier"), tracking: val("tracking"), note: val("note") }, e.submitter).then(function (ok) { if (ok) onChange(); });
    });
  }

  window.Pheri.orders = { load: load, listHtml: listHtml, bind: bind, OPEN: OPEN };
})();
