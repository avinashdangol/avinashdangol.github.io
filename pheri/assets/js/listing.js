/* Listing detail: gallery, details, seller contact, save, report, owner tools. */
(function () {
  "use strict";
  var C = window.Pheri.core, i18n = window.Pheri.i18n, t = i18n.t;
  var $ = C.$, esc = C.esc;
  var id = C.param("id");
  var item = null, contact = null, contactState = "idle";
  var root = $("#listing");

  function nextUrl() { return "account.html?next=" + encodeURIComponent("listing.html?id=" + id); }

  function waNumber(phone) {
    var d = String(phone || "").replace(/\D/g, "");
    if (d.length === 10 && d.charAt(0) === "9") d = "977" + d;
    return d;
  }

  function negotiateHtml() {
    var neg = item.negotiable !== false;
    var sugg = neg ? C.offerSuggestions(item.price) : [];
    var html = '<div class="nego card">' +
      '<div class="nego__head"><strong>' + C.icon("chat", "icon--sm") + esc(t("ls.chatTitle")) + "</strong>" +
        '<span class="badge ' + (neg ? "badge--live" : "badge--considering") + '">' + esc(t(neg ? "ls.negotiable" : "ls.fixedPrice")) + "</span></div>";
    if (!C.auth.user) {
      return html + '<a class="btn btn--block" href="' + nextUrl() + '">' + C.icon("chat", "icon--sm") + esc(t("ls.signinChat")) + "</a>" +
        (sugg.length ? '<p class="form__hint">' + esc(t("ls.fairRange", { low: C.priceText(sugg[sugg.length - 1]), high: C.priceText(sugg[0]) })) + "</p>" : "") +
        '<p class="form__hint">' + esc(t("ls.signinWhy")) + "</p></div>";
    }
    html += '<button class="btn btn--block" type="button" data-chat>' + C.icon("chat", "icon--sm") + esc(t("ls.chatSeller")) + "</button>";
    if (sugg.length) {
      html += '<p class="nego__hint">' + esc(t("ls.offerHint", { low: C.priceText(sugg[sugg.length - 1]), high: C.priceText(sugg[0]) })) + "</p>" +
        '<div class="offer-chips">' + sugg.map(function (v) {
          var pct = Math.round((1 - v / item.price) * 100);
          return '<button class="offer-chip" type="button" data-quick-offer="' + v + '">' + esc(C.priceText(v)) + "<small>" + esc(t("msg.pctOff", { n: i18n.num(pct) })) + "</small></button>";
        }).join("") + "</div>" +
        '<form class="offer-custom" id="ls-offer-form"><label class="sr-only" for="ls-offer">' + esc(t("msg.yourOffer")) + '</label><span class="offer-custom__rs">' + esc(t("msg.rs")) + '</span>' +
        '<input class="input" id="ls-offer" type="number" min="1" max="10000000" step="1" inputmode="numeric" placeholder="' + esc(t("msg.yourOffer")) + '" required>' +
        '<button class="btn btn--sm btn--outline" type="submit">' + esc(t("msg.sendOffer")) + "</button></form>";
    }
    return html + "</div>";
  }

  function contactHtml() {
    if (item.status === "sold") return '<div class="notice">' + C.icon("info", "icon--sm") + "<p>" + esc(t("ls.soldNote")) + "</p></div>";
    if (isOwner()) return "";
    if (item.status !== "active") return "";
    if (!C.auth.user) return negotiateHtml();
    var phone;
    if (contactState === "idle") phone = '<button class="btn btn--block btn--outline" type="button" id="show-contact">' + C.icon("phone", "icon--sm") + esc(t("ls.showContact")) + "</button>";
    else if (contactState === "loading") phone = '<button class="btn btn--block btn--outline" type="button" disabled>' + esc(t("common.loading")) + "</button>";
    else if (!contact || !contact.phone) phone = '<div class="notice">' + C.icon("info", "icon--sm") + "<p>" + esc(t("ls.noPhone")) + "</p></div>";
    else {
      var msg = encodeURIComponent(t("ls.waMsg", { title: item.title }));
      phone = '<div class="contact-box"><span class="contact-box__label">' + esc(t("ls.sellerPhone")) + '</span><a class="contact-box__phone" href="tel:+' + esc(waNumber(contact.phone)) + '">' + esc(contact.phone) + "</a>" +
        '<div class="btn-row">' +
          '<a class="btn btn--outline" href="tel:+' + esc(waNumber(contact.phone)) + '">' + C.icon("phone", "icon--sm") + esc(t("ls.call")) + "</a>" +
          (contact.whatsapp ? '<a class="btn btn--outline" href="https://wa.me/' + esc(waNumber(contact.phone)) + "?text=" + msg + '" target="_blank" rel="noopener noreferrer">' + C.icon("chat", "icon--sm") + "WhatsApp</a>" : "") +
        "</div></div>";
    }
    return negotiateHtml() + phone;
  }

  function goChat(first, btn) {
    if (btn) btn.disabled = true;
    C.startChat(item.id, first).then(function (cid) {
      location.href = "messages.html?c=" + encodeURIComponent(cid);
    }).catch(function (err) {
      if (btn) btn.disabled = false;
      C.toast(C.errorText(err), true);
    });
  }

  function isOwner() { return C.auth.user && item && C.auth.user.id === item.seller_id; }

  function render() {
    if (!C.live) { root.innerHTML = '<div class="market__empty">' + esc(t("live.notConnected")) + "</div>"; return; }
    if (!item) return;
    document.title = item.title + " · Pheri Nepal";
    var imgs = (item.images || []).map(C.photoUrl);
    var seller = item.seller || {};
    var gallery = imgs.length
      ? '<div class="gallery"><div class="gallery__track" id="track" tabindex="0" aria-label="' + esc(t("ls.photos")) + '">' +
          imgs.map(function (src, i) { return '<figure class="gallery__slide"><img src="' + esc(src) + '" alt="' + esc(item.title + " " + (i + 1)) + '" width="800" height="800"' + (i ? ' loading="lazy"' : "") + "></figure>"; }).join("") +
        "</div>" +
        (imgs.length > 1 ? '<button class="icon-btn gallery__nav gallery__nav--prev" type="button" data-slide="-1" aria-label="' + esc(t("ls.prev")) + '">' + C.icon("arrow-left") + '</button><button class="icon-btn gallery__nav gallery__nav--next" type="button" data-slide="1" aria-label="' + esc(t("ls.next")) + '">' + C.icon("arrow") + "</button>" +
          '<div class="gallery__dots">' + imgs.map(function (_, i) { return '<button type="button" data-goto="' + i + '" aria-label="' + esc(t("ls.photoN", { n: i + 1 })) + '"' + (i === 0 ? ' aria-current="true"' : "") + "></button>"; }).join("") + "</div>" : "") +
        "</div>"
      : '<div class="gallery gallery--empty">' + C.icon("image", "icon--lg") + "</div>";

    var facts = [["modal.condition", t("cond." + item.condition)], ["modal.size", item.size || "—"], ["sell.brand", item.brand || "—"], ["modal.city", C.cityLabel(item.city)], ["sell.category", t("cat." + item.category)], ["ls.posted", C.dateText(item.created_at)]];

    var owner = isOwner() ? '<div class="owner-tools card"><strong>' + esc(t("ls.yours")) + '</strong><div class="btn-row">' +
      '<a class="btn btn--sm btn--outline" href="sell.html?id=' + encodeURIComponent(item.id) + '">' + C.icon("edit", "icon--sm") + esc(t("common.edit")) + "</a>" +
      (item.status === "active" ? '<button class="btn btn--sm btn--outline" type="button" data-status="sold">' + C.icon("check", "icon--sm") + esc(t("acc.markSold")) + "</button>" : item.status === "sold" ? '<button class="btn btn--sm btn--outline" type="button" data-status="active">' + esc(t("acc.markActive")) + "</button>" : "") +
      '<button class="btn btn--sm btn--danger" type="button" id="delete">' + C.icon("trash", "icon--sm") + esc(t("common.delete")) + "</button></div>" +
      (item.status === "hidden" ? '<p class="form__hint">' + esc(t("ls.hiddenNote")) + "</p>" : "") + "</div>" : "";

    root.innerHTML = '<div class="detail">' +
      '<div class="detail__media">' + gallery + "</div>" +
      '<div class="detail__info">' +
        (item.status !== "active" ? '<span class="badge ' + (item.status === "sold" ? "badge--considering" : "badge--planned") + '">' + esc(t("status." + item.status)) + "</span>" : "") +
        '<h1 class="detail__title">' + esc(item.title) + "</h1>" +
        '<p class="detail__price">' + esc(C.priceText(item.price)) + "</p>" +
        '<dl class="facts">' + facts.map(function (f) { return "<div><dt>" + esc(t(f[0])) + "</dt><dd>" + esc(f[1]) + "</dd></div>"; }).join("") + "</dl>" +
        owner +
        '<div class="seller card"><div class="seller__avatar" aria-hidden="true">' + esc((seller.display_name || "?").charAt(0).toUpperCase()) + '</div><div><strong>' + esc(seller.display_name || t("ls.seller")) + "</strong><span>" + esc(t("ls.memberSince", { date: C.dateText(seller.created_at) })) + (seller.city ? " · " + esc(C.cityLabel(seller.city)) : "") + "</span></div></div>" +
        '<div id="contact-area">' + contactHtml() + "</div>" +
        (isOwner() ? "" : '<div class="btn-row">' +
          '<button class="btn btn--outline" type="button" data-fav="' + esc(item.id) + '" data-name="' + esc(item.title) + '" aria-pressed="false">' + C.icon("heart", "icon--sm") + '<span data-fav-label>' + esc(t("modal.save")) + "</span></button>" +
          (C.auth.user ? '<button class="btn btn--outline" type="button" id="report">' + C.icon("flag", "icon--sm") + esc(t("rp.open")) + "</button>" : "") +
        "</div>") +
        (item.description ? '<div class="detail__desc"><h2>' + esc(t("ls.description")) + "</h2><p>" + esc(item.description) + "</p></div>" : "") +
        '<div class="notice">' + C.icon("shield", "icon--sm") + "<div><strong>" + esc(t("ls.safetyTitle")) + "</strong><p>" + esc(t("ls.safety")) + "</p></div></div>" +
      "</div></div>";
    C.syncFavButtons();
    bindGallery();
  }

  function bindGallery() {
    var track = $("#track"); if (!track) return;
    function current() { return Math.round(track.scrollLeft / track.clientWidth); }
    function go(i) {
      var n = track.children.length; i = Math.max(0, Math.min(n - 1, i));
      track.scrollTo({ left: i * track.clientWidth, behavior: C.reduceMotion ? "auto" : "smooth" });
    }
    root.querySelectorAll("[data-slide]").forEach(function (b) { b.addEventListener("click", function () { go(current() + Number(b.getAttribute("data-slide"))); }); });
    root.querySelectorAll("[data-goto]").forEach(function (b) { b.addEventListener("click", function () { go(Number(b.getAttribute("data-goto"))); }); });
    track.addEventListener("keydown", function (e) { if (e.key === "ArrowRight") { e.preventDefault(); go(current() + 1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(current() - 1); } });
    var tm; track.addEventListener("scroll", function () { clearTimeout(tm); tm = setTimeout(function () { var c = current(); root.querySelectorAll("[data-goto]").forEach(function (d, i) { if (i === c) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); }); }, 80); }, { passive: true });
  }

  function load() {
    if (!C.live) { render(); return; }
    if (!id) { root.innerHTML = notFound(); return; }
    C.sb.from("listings").select("*, seller:profiles(display_name, city, created_at)").eq("id", id).maybeSingle().then(function (r) {
      if (r.error || !r.data) { root.innerHTML = notFound(); return; }
      item = r.data; render();
    });
  }
  function notFound() { return '<div class="market__empty"><p><strong>' + esc(t("ls.notFound")) + '</strong></p><a class="btn" href="marketplace.html">' + esc(t("ls.back")) + "</a></div>"; }

  /* Actions */
  root.addEventListener("click", function (e) {
    if (e.target.closest("#show-contact")) {
      contactState = "loading"; $("#contact-area").innerHTML = contactHtml();
      C.sb.rpc("seller_contact", { listing: id }).then(function (r) {
        contactState = "done"; contact = r.data && r.data[0] ? r.data[0] : null;
        if (r.error) C.toast(C.errorText(r.error), true);
        $("#contact-area").innerHTML = contactHtml();
      });
    }
    var st = e.target.closest("[data-status]");
    if (st) {
      var s = st.getAttribute("data-status");
      C.sb.from("listings").update({ status: s }).eq("id", id).select().maybeSingle().then(function (r) {
        if (r.error) { C.toast(C.errorText(r.error), true); return; }
        item.status = s; render(); C.toast(t(s === "sold" ? "acc.markedSold" : "acc.markedActive"));
      });
    }
    if (e.target.closest("#delete")) {
      if (!confirmInline(e.target.closest("#delete"))) return;
      deleteListing(item).then(function (ok) { if (ok) { C.toast(t("acc.deleted")); setTimeout(function () { location.href = "account.html"; }, 700); } });
    }
    if (e.target.closest("#report")) openReport();
    var ch = e.target.closest("[data-chat]");
    if (ch) goChat(null, ch);
    var qo = e.target.closest("[data-quick-offer]");
    if (qo) goChat({ offer_amount: Number(qo.getAttribute("data-quick-offer")) }, qo);
  });
  root.addEventListener("submit", function (e) {
    if (e.target.id !== "ls-offer-form") return;
    e.preventDefault();
    var v = Math.round(Number($("#ls-offer").value));
    if (!v || v < 1) { $("#ls-offer").focus(); return; }
    goChat({ offer_amount: v }, e.target.querySelector("button"));
  });

  /* Two-step delete without browser dialogs */
  function confirmInline(btn) {
    if (btn.getAttribute("data-armed")) return true;
    btn.setAttribute("data-armed", "1");
    btn.lastChild.textContent = t("common.confirmDelete");
    setTimeout(function () { if (btn.isConnected) { btn.removeAttribute("data-armed"); btn.lastChild.textContent = t("common.delete"); } }, 4000);
    return false;
  }
  function deleteListing(l) {
    var paths = (l.images || []).filter(function (p) { return !/^https?:/.test(p); });
    return C.sb.from("listings").delete().eq("id", l.id).then(function (r) {
      if (r.error) { C.toast(C.errorText(r.error), true); return false; }
      if (paths.length) C.sb.storage.from("listing-images").remove(paths);
      return true;
    });
  }

  /* Report dialog */
  var modal = $("#report-modal");
  function openReport() {
    $("#rp-reason").innerHTML = ["fake", "prohibited", "wrong", "scam", "other"].map(function (k) { return '<option value="' + k + '">' + esc(t("rp.r." + k)) + "</option>"; }).join("");
    $("#rp-details").value = "";
    if (modal.showModal) modal.showModal(); else modal.setAttribute("open", "");
  }
  modal.addEventListener("click", function (e) { if (e.target === modal || e.target.closest("[data-close-dialog]")) modal.close(); });
  $("#report-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var reason = t("rp.r." + $("#rp-reason").value) + ($("#rp-details").value.trim() ? ": " + $("#rp-details").value.trim() : "");
    C.sb.from("reports").insert({ listing_id: id, reason: reason.slice(0, 500) }).then(function (r) {
      modal.close();
      if (r.error && r.error.code === "23505") { C.toast(t("rp.already")); return; }
      if (r.error) { C.toast(C.errorText(r.error), true); return; }
      C.toast(t("rp.thanks"));
    });
  });

  C.ready(function () {
    C.onAuth(function () { contactState = "idle"; contact = null; if (item) render(); });
    load();
    i18n.onChange(function () { if (item) render(); });
  });
})();
