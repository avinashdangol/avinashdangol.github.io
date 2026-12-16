/* Messages: inbox of chats plus a chat thread with price offers. */
(function () {
  "use strict";
  var C = window.Pheri.core, i18n = window.Pheri.i18n, t = i18n.t;
  var $ = C.$, esc = C.esc;
  var root = $("#chat-root");
  var convs = [], active = null, msgs = [], convOrder = null, orderFormOpen = false, channel = null, pollTimer = null, listTimer = null, offerOpen = false;

  function me() { return C.auth.user && C.auth.user.id; }
  function other(c) { return c.buyer_id === me() ? (c.seller || {}) : (c.buyer || {}); }
  function role(c) { return c.buyer_id === me() ? "buyer" : "seller"; }
  function isUnread(c) {
    var read = role(c) === "buyer" ? c.buyer_read_at : c.seller_read_at;
    return !!c.last_message && c.last_message_at && (!read || c.last_message_at > read);
  }
  function timeText(iso) {
    var d = new Date(iso), now = new Date();
    var lang = i18n.lang === "ne" ? "ne-NP" : "en-GB";
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
    return d.toLocaleDateString(lang, { day: "numeric", month: "short" });
  }
  function sysParse(body) {
    var m = /^([✓✗]) offer-(accepted|declined):(\d+)$/.exec(body || "");
    return m ? { kind: m[2], amount: Number(m[3]) } : null;
  }
  function preview(c) {
    var s = c.last_message || "";
    if (/^offer:\d+$/.test(s)) return t("msg.prevOffer", { price: C.priceText(s.slice(6)) });
    var p = sysParse(s);
    if (p) return t(p.kind === "accepted" ? "msg.prevAccepted" : "msg.prevDeclined", { price: C.priceText(p.amount) });
    return s || t("msg.noMessages");
  }

  /* ---------- Inbox ---------- */
  var SELECT = "id, listing_id, buyer_id, seller_id, last_message, last_message_at, buyer_read_at, seller_read_at," +
    " listing:listings(id, title, price, images, status, negotiable)," +
    " buyer:profiles!conversations_buyer_id_fkey(display_name)," +
    " seller:profiles!conversations_seller_id_fkey(display_name)";

  function loadConvs() {
    return C.sb.from("conversations").select(SELECT).order("last_message_at", { ascending: false }).limit(100).then(function (r) {
      if (r.error) { C.toast(C.errorText(r.error), true); return; }
      convs = r.data || [];
      if (active) { var f = find(active.id); if (f) active = f; }
    });
  }
  function find(id) { for (var i = 0; i < convs.length; i++) if (convs[i].id === id) return convs[i]; return null; }

  function thumb(l) {
    var src = l && l.images && l.images[0] ? C.photoUrl(l.images[0]) : "";
    return src ? '<img src="' + esc(src) + '" alt="" width="56" height="56" loading="lazy">' : '<span class="chat-thumb__ph">' + C.icon("image", "icon--sm") + "</span>";
  }

  function listHtml() {
    if (!convs.length) return '<div class="chat-empty">' + C.icon("chat", "icon--lg") + "<p><strong>" + esc(t("msg.emptyTitle")) + "</strong></p><p>" + esc(t("msg.emptyText")) + '</p><a class="btn" href="marketplace.html">' + esc(t("msg.browse")) + "</a></div>";
    return '<ul class="chat-list">' + convs.map(function (c) {
      var l = c.listing || {}, unread = isUnread(c);
      return '<li><a class="chat-item' + (active && active.id === c.id ? " is-active" : "") + (unread ? " is-unread" : "") + '" href="messages.html?c=' + encodeURIComponent(c.id) + '" data-open="' + esc(c.id) + '">' +
        '<span class="chat-thumb">' + thumb(l) + "</span>" +
        '<span class="chat-item__body"><span class="chat-item__top"><strong>' + esc(other(c).display_name || t("msg.member")) + "</strong><time>" + esc(timeText(c.last_message_at)) + "</time></span>" +
        '<span class="chat-item__title">' + esc(l.title || t("msg.removed")) + " · " + esc(t(role(c) === "buyer" ? "msg.youBuy" : "msg.youSell")) + "</span>" +
        '<span class="chat-item__prev">' + esc(preview(c)) + "</span></span>" +
        (unread ? '<span class="chat-item__dot" aria-label="' + esc(t("msg.unread")) + '"></span>' : "") +
      "</a></li>";
    }).join("") + "</ul>";
  }

  /* ---------- Thread ---------- */
  function bubble(m) {
    var mine = m.sender_id === me();
    var sys = sysParse(m.body);
    if (sys) {
      var who = mine ? t("msg.you") : (other(active).display_name || t("msg.member"));
      return '<li class="msg-sys msg-sys--' + sys.kind + '">' + C.icon(sys.kind === "accepted" ? "check" : "close", "icon--sm") +
        "<span>" + esc(t(sys.kind === "accepted" ? "msg.sysAccepted" : "msg.sysDeclined", { name: who, price: C.priceText(sys.amount) })) + "</span>" +
        (sys.kind === "accepted" ? '<small>' + esc(t("msg.acceptedTip")) + "</small>" : "") + "</li>";
    }
    var inner;
    if (m.offer_amount != null) {
      var st = m.offer_status || "pending";
      inner = '<span class="offer-card__label">' + C.icon("hand", "icon--sm") + esc(t("msg.offer")) + "</span>" +
        '<span class="offer-card__amount">' + esc(C.priceText(m.offer_amount)) + "</span>" +
        (active.listing && active.listing.price ? '<span class="offer-card__orig">' + esc(t("msg.listedAt", { price: C.priceText(active.listing.price) })) + "</span>" : "") +
        (m.body ? '<span class="offer-card__note">' + esc(m.body) + "</span>" : "") +
        '<span class="offer-status offer-status--' + st + '">' + esc(t("msg.st." + st)) + "</span>" +
        (st === "pending" && !mine ? '<span class="btn-row"><button class="btn btn--sm" type="button" data-respond="' + esc(m.id) + '" data-accept="1">' + esc(t("msg.accept")) + '</button><button class="btn btn--sm btn--outline" type="button" data-respond="' + esc(m.id) + '" data-accept="0">' + esc(t("msg.decline")) + "</button></span>" : "") +
        (st === "pending" && mine ? '<span class="offer-card__wait">' + esc(t("msg.waiting")) + "</span>" : "");
      inner = '<div class="offer-card">' + inner + "</div>";
    } else {
      inner = '<p>' + esc(m.body) + "</p>";
    }
    return '<li class="msg' + (mine ? " msg--mine" : "") + '">' + inner + '<time datetime="' + esc(m.created_at) + '">' + esc(timeText(m.created_at)) + "</time></li>";
  }

  function chipsHtml() {
    var l = active.listing || {};
    var sugg = C.offerSuggestions(l.price);
    return '<div class="offer-box" id="offer-box"' + (offerOpen ? "" : " hidden") + ">" +
      '<p class="offer-box__hint">' + esc(sugg.length ? t("msg.offerHint", { price: C.priceText(l.price) }) : t("msg.offerHintPlain")) + "</p>" +
      (sugg.length ? '<div class="offer-chips">' + sugg.map(function (v) {
        var pct = Math.round((1 - v / l.price) * 100);
        return '<button class="offer-chip" type="button" data-offer="' + v + '">' + esc(C.priceText(v)) + "<small>" + esc(t("msg.pctOff", { n: i18n.num(pct) })) + "</small></button>";
      }).join("") + "</div>" : "") +
      '<form class="offer-custom" id="offer-form"><label class="sr-only" for="offer-amount">' + esc(t("msg.yourOffer")) + '</label>' +
        '<span class="offer-custom__rs">' + esc(t("msg.rs")) + '</span><input class="input" id="offer-amount" type="number" min="1" max="10000000" step="1" inputmode="numeric" placeholder="' + esc(t("msg.yourOffer")) + '" required>' +
        '<button class="btn btn--sm" type="submit">' + esc(t("msg.sendOffer")) + "</button></form>" +
    "</div>";
  }

  function acceptedAmount() {
    for (var i = msgs.length - 1; i >= 0; i--) { var p = sysParse(msgs[i].body); if (p && p.kind === "accepted") return p.amount; }
    return null;
  }
  function orderBarHtml() {
    if (!active) return "";
    var l = active.listing || {};
    if (convOrder && ["agreed", "shipped", "disputed"].indexOf(convOrder.status) > -1 || convOrder && convOrder.status === "completed") {
      return '<div class="chat-order">' + C.icon("package", "icon--sm") + "<span>" + esc(t("ord.chatBar", { price: C.priceText(convOrder.amount), status: t("ord.st." + convOrder.status) })) + '</span><a class="btn btn--sm btn--outline" href="account.html#orders">' + esc(t("ord.track")) + "</a></div>";
    }
    if (l.status !== "active") return "";
    var acc = acceptedAmount();
    if (!orderFormOpen) {
      return '<div class="chat-order">' + C.icon("package", "icon--sm") + "<span>" + esc(t(acc ? "ord.chatAgreed" : "ord.chatStart", { price: C.priceText(acc || l.price) })) + '</span><button class="btn btn--sm" type="button" data-order-open>' + esc(t("ord.start")) + "</button></div>";
    }
    return '<form class="chat-order chat-order--form" id="order-form">' +
      '<div class="field"><label for="o-amount">' + esc(t("ord.agreedPrice")) + '</label><input class="input" id="o-amount" type="number" min="1" max="10000000" required value="' + esc(acc || l.price || "") + '"></div>' +
      '<fieldset class="field"><legend>' + esc(t("ord.how")) + '</legend><div class="radio-row">' +
        '<label class="check"><input type="radio" name="o-method" value="meetup" checked><span>' + esc(t("ord.m.meetup")) + '</span></label>' +
        '<label class="check"><input type="radio" name="o-method" value="courier"><span>' + esc(t("ord.m.courier")) + "</span></label></div></fieldset>" +
      '<p class="form__hint">' + esc(t("ord.testModeShort")) + '</p>' +
      '<div class="btn-row"><button class="btn btn--sm" type="submit">' + esc(t("ord.create")) + '</button><button class="btn btn--sm btn--outline" type="button" data-order-close>' + esc(t("common.cancel")) + "</button></div></form>";
  }
  function renderOrderBar() { var el = $("#order-slot"); if (el) el.innerHTML = orderBarHtml(); }
  function loadOrder() {
    if (!active) return;
    var cid = active.id;
    C.sb.from("orders").select("id, status, amount").eq("conversation_id", cid).order("created_at", { ascending: false }).limit(1).then(function (r) {
      if (!active || active.id !== cid) return;
      convOrder = r.data && r.data[0] || null; if (!orderFormOpen) renderOrderBar();
    });
  }

  function paneHtml() {
    if (!active) return '<div class="chat-pane__empty">' + C.icon("chat", "icon--lg") + "<p>" + esc(t("msg.pick")) + "</p></div>";
    var l = active.listing || {}, o = other(active);
    var canOffer = l.status === "active";
    return '<div class="chat-head">' +
        '<button class="icon-btn chat-back" type="button" data-back aria-label="' + esc(t("msg.back")) + '">' + C.icon("arrow-left") + "</button>" +
        '<a class="chat-head__listing" href="listing.html?id=' + encodeURIComponent(l.id || active.listing_id) + '"><span class="chat-thumb">' + thumb(l) + "</span>" +
        "<span><strong>" + esc(l.title || t("msg.removed")) + "</strong><span>" + (l.price ? esc(C.priceText(l.price)) : "") +
        (l.negotiable ? ' · <span class="neg-tag">' + esc(t("ls.negotiable")) + "</span>" : "") +
        (l.status && l.status !== "active" ? " · " + esc(t("status." + l.status)) : "") + "</span>" +
        '<span class="chat-head__who">' + esc(t(role(active) === "buyer" ? "msg.withSeller" : "msg.withBuyer", { name: o.display_name || t("msg.member") })) + "</span></span></a>" +
      "</div>" +
      '<div id="order-slot">' + orderBarHtml() + "</div>" +
      '<ol class="chat-msgs" id="chat-msgs" aria-live="polite">' + (msgs.length ? msgs.map(bubble).join("") : '<li class="msg-sys">' + esc(t("msg.startHint")) + "</li>") + "</ol>" +
      (canOffer ? chipsHtml() : '<p class="chat-closed">' + esc(t("msg.closed")) + "</p>") +
      '<form class="chat-compose" id="chat-form">' +
        (canOffer ? '<button class="btn btn--sm btn--outline chat-offer-btn" type="button" data-toggle-offer aria-expanded="' + offerOpen + '" aria-controls="offer-box">' + C.icon("hand", "icon--sm") + "<span>" + esc(t("msg.makeOffer")) + "</span></button>" : "") +
        '<label class="sr-only" for="chat-text">' + esc(t("msg.placeholder")) + '</label><textarea class="input" id="chat-text" rows="1" maxlength="1000" placeholder="' + esc(t("msg.placeholder")) + '"></textarea>' +
        '<button class="btn chat-send" type="submit" aria-label="' + esc(t("msg.send")) + '">' + C.icon("arrow") + "</button>" +
      "</form>";
  }

  function render() {
    if (!C.live) { root.innerHTML = '<div class="market__empty">' + esc(t("live.notConnected")) + "</div>"; return; }
    if (!C.auth.user) {
      root.innerHTML = '<div class="chat-empty">' + C.icon("chat", "icon--lg") + "<p><strong>" + esc(t("msg.signinTitle")) + "</strong></p>" +
        '<a class="btn" href="account.html?next=' + encodeURIComponent("messages.html" + location.search) + '">' + esc(t("nav.signin")) + "</a></div>";
      return;
    }
    var draft = $("#chat-text") ? $("#chat-text").value : "";
    root.innerHTML = '<h1 class="chat-title">' + esc(t("msg.title")) + "</h1>" +
      '<div class="chat' + (active ? " chat--open" : "") + '"><aside class="chat__list" aria-label="' + esc(t("msg.inbox")) + '">' + listHtml() + "</aside>" +
      '<section class="chat__pane">' + paneHtml() + "</section></div>";
    if ($("#chat-text")) $("#chat-text").value = draft;
    scrollDown();
  }
  function renderList() { var a = root.querySelector(".chat__list"); if (a) a.innerHTML = listHtml(); else render(); }
  function renderMsgs() {
    var ol = $("#chat-msgs"); if (!ol) { render(); return; }
    var near = ol.scrollHeight - ol.scrollTop - ol.clientHeight < 120;
    ol.innerHTML = msgs.length ? msgs.map(bubble).join("") : '<li class="msg-sys">' + esc(t("msg.startHint")) + "</li>";
    if (near) scrollDown();
  }
  function scrollDown() { var ol = $("#chat-msgs"); if (ol) ol.scrollTop = ol.scrollHeight; }

  /* ---------- Open a chat ---------- */
  function loadMsgs() {
    if (!active) return Promise.resolve();
    var cid = active.id;
    return C.sb.from("messages").select("id, sender_id, body, offer_amount, offer_status, created_at").eq("conversation_id", cid).order("created_at", { ascending: true }).limit(300).then(function (r) {
      if (!active || active.id !== cid) return;
      if (r.error) { C.toast(C.errorText(r.error), true); return; }
      var changed = JSON.stringify(r.data) !== JSON.stringify(msgs);
      msgs = r.data || [];
      if (changed) { renderMsgs(); if (!orderFormOpen) loadOrder(); }
    });
  }
  function markRead() {
    if (!active) return;
    C.sb.rpc("mark_read", { conv: active.id }).then(function () {
      var now = new Date().toISOString();
      if (role(active) === "buyer") active.buyer_read_at = now; else active.seller_read_at = now;
      renderList(); C.refreshUnread();
    });
  }
  function openConv(id, push) {
    var c = find(id); if (!c) return;
    active = c; msgs = []; offerOpen = false; convOrder = null; orderFormOpen = false;
    if (push) history.pushState({ c: id }, "", "messages.html?c=" + encodeURIComponent(id));
    render();
    loadMsgs().then(function () { markRead(); renderOrderBar(); });
    loadOrder();
    subscribe();
    if (window.innerWidth < 768) window.scrollTo(0, root.offsetTop - 70);
  }
  function closeConv(push) {
    active = null; msgs = []; unsubscribe();
    if (push) history.pushState({}, "", "messages.html");
    render();
  }

  function subscribe() {
    unsubscribe();
    if (!active) return;
    var cid = active.id;
    channel = C.sb.channel("chat-" + cid)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: "conversation_id=eq." + cid }, function () {
        loadMsgs().then(function () { if (document.visibilityState === "visible") markRead(); });
      })
      .subscribe();
    clearInterval(pollTimer);
    pollTimer = setInterval(function () { if (document.visibilityState === "visible") loadMsgs(); }, 12000);
  }
  function unsubscribe() {
    if (channel) { C.sb.removeChannel(channel); channel = null; }
    clearInterval(pollTimer);
  }

  /* ---------- Sending ---------- */
  function send(payload, btn) {
    if (!active) return;
    if (btn) btn.disabled = true;
    return C.sb.from("messages").insert(Object.assign({ conversation_id: active.id }, payload)).then(function (r) {
      if (btn) btn.disabled = false;
      if (r.error) { C.toast(C.errorText(r.error), true); return false; }
      return loadMsgs().then(function () { scrollDown(); loadConvs().then(renderList); return true; });
    });
  }

  root.addEventListener("click", function (e) {
    var o = e.target.closest("[data-open]");
    if (o) { e.preventDefault(); openConv(o.getAttribute("data-open"), true); return; }
    if (e.target.closest("[data-back]")) { closeConv(true); return; }
    if (e.target.closest("[data-order-open]")) { orderFormOpen = true; renderOrderBar(); var a = $("#o-amount"); if (a) a.focus(); return; }
    if (e.target.closest("[data-order-close]")) { orderFormOpen = false; renderOrderBar(); return; }
    if (e.target.closest("[data-toggle-offer]")) {
      offerOpen = !offerOpen;
      $("#offer-box").hidden = !offerOpen;
      e.target.closest("[data-toggle-offer]").setAttribute("aria-expanded", String(offerOpen));
      if (offerOpen) scrollDown();
      return;
    }
    var chip = e.target.closest("[data-offer]");
    if (chip) {
      send({ offer_amount: Number(chip.getAttribute("data-offer")) }, chip).then(function (ok) { if (ok) { offerOpen = false; var b = $("#offer-box"); if (b) b.hidden = true; C.toast(t("msg.offerSent")); } });
      return;
    }
    var rb = e.target.closest("[data-respond]");
    if (rb) {
      var accept = rb.getAttribute("data-accept") === "1";
      rb.disabled = true;
      C.sb.rpc("respond_offer", { message: rb.getAttribute("data-respond"), accept: accept }).then(function (r) {
        if (r.error) { rb.disabled = false; C.toast(C.errorText(r.error), true); return; }
        C.toast(t(accept ? "msg.youAccepted" : "msg.youDeclined"));
        loadMsgs(); loadConvs().then(renderList);
      });
    }
  });

  root.addEventListener("submit", function (e) {
    if (e.target.id === "order-form") {
      e.preventDefault();
      var amt = Math.round(Number($("#o-amount").value));
      if (!amt || amt < 1) { $("#o-amount").focus(); return; }
      var method = (e.target.querySelector('input[name="o-method"]:checked') || {}).value || "meetup";
      var btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
      C.sb.rpc("create_order", { conv: active.id, amount: amt, method: method }).then(function (r) {
        btn.disabled = false;
        if (r.error) { C.toast(C.errorText(r.error), true); return; }
        orderFormOpen = false; C.toast(t("ord.created"));
        send({ body: t("ord.chatMsg", { price: C.priceText(amt), method: t("ord.m." + method) }) });
        loadOrder();
      });
      return;
    }
    if (e.target.id === "chat-form") {
      e.preventDefault();
      var ta = $("#chat-text"), body = ta.value.trim();
      if (!body) { ta.focus(); return; }
      send({ body: body }, e.target.querySelector(".chat-send")).then(function (ok) { if (ok) { ta.value = ""; ta.style.height = ""; ta.focus(); } });
    }
    if (e.target.id === "offer-form") {
      e.preventDefault();
      var v = Math.round(Number($("#offer-amount").value));
      if (!v || v < 1) { $("#offer-amount").focus(); return; }
      send({ offer_amount: v }, e.target.querySelector("button")).then(function (ok) { if (ok) { offerOpen = false; $("#offer-box").hidden = true; C.toast(t("msg.offerSent")); } });
    }
  });

  root.addEventListener("keydown", function (e) {
    if (e.target.id === "chat-text" && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $("#chat-form").requestSubmit ? $("#chat-form").requestSubmit() : $("#chat-form").dispatchEvent(new Event("submit", { cancelable: true }));
    }
  });
  root.addEventListener("input", function (e) {
    if (e.target.id === "chat-text") { e.target.style.height = ""; e.target.style.height = Math.min(e.target.scrollHeight, 140) + "px"; }
  });

  window.addEventListener("popstate", function () {
    var cid = C.param("c");
    if (cid && find(cid)) openConv(cid, false); else closeConv(false);
  });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && active) { loadMsgs().then(markRead); } });

  function start() {
    if (!C.live || !C.auth.user) { unsubscribe(); active = null; render(); return; }
    loadConvs().then(function () {
      var cid = C.param("c");
      if (cid && find(cid)) openConv(cid, false); else render();
    });
    clearInterval(listTimer);
    listTimer = setInterval(function () { if (document.visibilityState === "visible") loadConvs().then(renderList); }, 30000);
  }

  C.ready(function () {
    var lastUid = undefined;
    C.onAuth(function () {
      var uid = me() || null;
      if (uid === lastUid) return;
      lastUid = uid; start();
    });
    i18n.onChange(render);
  });
})();
