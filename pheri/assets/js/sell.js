/* Sell / edit a listing: photos (resized in the browser), details, price. */
(function () {
  "use strict";
  var C = window.Pheri.core, i18n = window.Pheri.i18n, t = i18n.t;
  var $ = C.$, esc = C.esc;
  var root = $("#sell-root");
  var editId = C.param("id");
  var MAX_PHOTOS = 5, MAX_SIDE = 1600;
  var photos = []; // { path } for saved photos, or { blob, url } for new ones
  var removedPaths = [];
  var profile = null, listing = null, busy = false;

  function signInPrompt() {
    root.innerHTML = '<div class="card gate">' + C.icon("user", "icon--lg") + "<h2>" + esc(t("sell.signinTitle")) + "</h2><p>" + esc(t("sell.signinBody")) + "</p>" +
      '<div class="btn-row"><a class="btn" href="account.html?next=' + encodeURIComponent("sell.html" + (editId ? "?id=" + editId : "")) + '">' + esc(t("nav.signin")) + '</a><a class="btn btn--outline" href="account.html?mode=signup&next=sell.html">' + esc(t("acc.createAccount")) + "</a></div></div>";
  }

  function v(field) { return listing ? (listing[field] == null ? "" : listing[field]) : ""; }

  function formHtml() {
    var phone = profile ? profile.phone : "";
    return '<form class="form form--plain" id="sell-form" novalidate>' +
      '<fieldset class="field"><legend>' + esc(t("sell.photos")) + ' <span class="optional">' + esc(t("sell.photosHint")) + "</span></legend>" +
        '<div class="photos" id="photos"></div>' +
        '<span class="field__error" id="err-photos">' + esc(t("sell.errPhotos")) + "</span>" +
      "</fieldset>" +
      field("title", "input", { max: 80, value: v("title"), ph: t("sell.titlePh") }) +
      '<div class="form__row">' +
        selectField("category", C.optionsHtml(C.CATEGORIES, "cat.", v("category"), "sell.choose")) +
        selectField("condition", C.optionsHtml(C.CONDITIONS, "cond.", v("condition"), "sell.choose")) +
      "</div>" +
      '<div class="form__row">' +
        field("price", "input", { type: "number", min: 0, max: 10000000, value: v("price"), inputmode: "numeric", prefix: t("sell.rs") }) +
        selectField("city", '<option value="">' + esc(t("sell.choose")) + "</option>" + C.CITIES.map(function (c) { return '<option value="' + c + '"' + ((v("city") || (profile && profile.city)) === c ? " selected" : "") + ">" + esc(C.cityLabel(c)) + "</option>"; }).join("")) +
      "</div>" +
      '<div class="form__row">' +
        field("size", "input", { max: 20, value: v("size"), ph: t("sell.sizePh"), optional: true }) +
        field("brand", "input", { max: 40, value: v("brand"), optional: true }) +
      "</div>" +
      '<label class="check"><input type="checkbox" id="f-negotiable"' + (v("negotiable") === false ? "" : " checked") + "><span><strong>" + esc(t("sell.negotiable")) + "</strong> " + esc(t("sell.negotiableHint")) + "</span></label>" +
      field("description", "textarea", { max: 2000, value: v("description"), ph: t("sell.descPh"), optional: true }) +
      '<fieldset class="field contact-fields"><legend>' + esc(t("sell.contactTitle")) + "</legend>" +
        '<p class="form__hint">' + esc(t("sell.contactHint")) + "</p>" +
        field("phone", "input", { type: "tel", max: 20, value: phone, ph: "98XXXXXXXX", inputmode: "tel", autocomplete: "tel" }) +
        '<label class="check"><input type="checkbox" id="f-whatsapp"' + (profile && profile.whatsapp ? " checked" : "") + "><span>" + esc(t("sell.whatsapp")) + "</span></label>" +
      "</fieldset>" +
      '<label class="check"><input type="checkbox" id="f-rules"' + (listing ? " checked" : "") + '><span>' + t("sell.rules") + "</span></label>" +
      '<span class="field__error" id="err-rules">' + esc(t("sell.errRules")) + "</span>" +
      '<p class="form__status" id="status" role="status" aria-live="polite"></p>' +
      '<div class="btn-row">' +
        '<button class="btn" type="submit" id="submit">' + C.icon("send", "icon--sm") + "<span>" + esc(t(listing ? "sell.save" : "sell.publish")) + "</span></button>" +
        (listing ? '<a class="btn btn--outline" href="listing.html?id=' + encodeURIComponent(listing.id) + '">' + esc(t("common.cancel")) + "</a>" : "") +
      "</div>" +
    "</form>";
  }

  function field(name, kind, o) {
    o = o || {};
    var id = "f-" + name;
    var attrs = ' id="' + id + '" name="' + name + '"' + (o.max && kind !== "input" || (o.max && o.type !== "number") ? ' maxlength="' + o.max + '"' : "") +
      (o.type === "number" ? ' min="' + o.min + '" max="' + o.max + '" step="1"' : "") +
      (o.ph ? ' placeholder="' + esc(o.ph) + '"' : "") + (o.inputmode ? ' inputmode="' + o.inputmode + '"' : "") + (o.autocomplete ? ' autocomplete="' + o.autocomplete + '"' : ' autocomplete="off"');
    var control = kind === "textarea"
      ? '<textarea class="textarea"' + attrs + ' rows="5">' + esc(o.value) + "</textarea>"
      : '<input class="input" type="' + (o.type || "text") + '"' + attrs + ' value="' + esc(o.value) + '">';
    if (o.prefix) control = '<div class="input-prefix"><span>' + esc(o.prefix) + "</span>" + control + "</div>";
    return '<div class="field"><label for="' + id + '">' + esc(t("sell." + name)) + (o.optional ? ' <span class="optional">' + esc(t("form.optional")) + "</span>" : "") + "</label>" + control +
      '<span class="field__error">' + esc(t("sell.err." + name)) + "</span></div>";
  }
  function selectField(name, options) {
    return '<div class="field"><label for="f-' + name + '">' + esc(t("sell." + name)) + '</label><select class="select" id="f-' + name + '" name="' + name + '">' + options + '</select><span class="field__error">' + esc(t("sell.err." + name)) + "</span></div>";
  }

  function renderPhotos() {
    var box = $("#photos"); if (!box) return;
    box.innerHTML = photos.map(function (p, i) {
      var src = p.url || C.photoUrl(p.path);
      return '<div class="photo"><img src="' + esc(src) + '" alt="' + esc(t("ls.photoN", { n: i + 1 })) + '">' + (i === 0 ? '<span class="photo__cover">' + esc(t("sell.cover")) + "</span>" : "") +
        '<button class="photo__remove" type="button" data-remove="' + i + '" aria-label="' + esc(t("sell.removePhoto", { n: i + 1 })) + '">' + C.icon("close", "icon--sm") + "</button>" +
        (i > 0 ? '<button class="photo__first" type="button" data-first="' + i + '">' + esc(t("sell.makeCover")) + "</button>" : "") + "</div>";
    }).join("") +
    (photos.length < MAX_PHOTOS ? '<label class="photo photo--add"><input type="file" id="photo-input" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple class="sr-only">' + C.icon("camera", "icon--lg") + "<span>" + esc(t("sell.addPhotos")) + "</span><small>" + esc(i18n.num(photos.length) + " / " + i18n.num(MAX_PHOTOS)) + "</small></label>" : "");
  }

  /* Resize an image file in the browser to keep uploads small on mobile data */
  function resize(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, MAX_SIDE / Math.max(w, h));
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(w * s); canvas.height = Math.round(h * s);
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error("encode")); }, "image/jpeg", 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }

  function addFiles(files) {
    var list = Array.prototype.slice.call(files, 0, MAX_PHOTOS - photos.length);
    if (files.length > list.length) C.toast(t("sell.maxPhotos", { n: i18n.num(MAX_PHOTOS) }), true);
    status(t("sell.preparing"));
    return list.reduce(function (p, file) {
      return p.then(function () {
        return resize(file).then(function (blob) { photos.push({ blob: blob, url: URL.createObjectURL(blob) }); }, function () { C.toast(t("sell.badPhoto", { name: file.name }), true); });
      });
    }, Promise.resolve()).then(function () { status(""); renderPhotos(); $("#err-photos").parentElement.classList.remove("has-error"); });
  }

  function status(msg) { var s = $("#status"); if (s) s.textContent = msg; }
  function setErr(name, on) { var el = $("#f-" + name); if (el) el.closest(".field").classList.toggle("has-error", on); }

  function validate() {
    var ok = true, first = null;
    function check(name, cond) { setErr(name, !cond); if (!cond) { ok = false; if (!first) first = $("#f-" + name); } }
    check("title", $("#f-title").value.trim().length >= 3);
    check("category", !!$("#f-category").value);
    check("condition", !!$("#f-condition").value);
    var price = $("#f-price").value;
    check("price", price !== "" && /^\d+$/.test(price) && Number(price) <= 10000000);
    check("city", !!$("#f-city").value);
    check("phone", /^(\+?977[\s-]?)?(9[678]\d{8}|0?\d{1,2}[\s-]?\d{6,7})$/.test($("#f-phone").value.replace(/[\s-]/g, "")));
    var photosOk = photos.length > 0;
    $("#err-photos").parentElement.classList.toggle("has-error", !photosOk);
    if (!photosOk) { ok = false; first = first || $("#photos"); }
    var rules = $("#f-rules").checked;
    $("#err-rules").style.display = rules ? "" : "block";
    if (!rules) ok = false;
    if (first) first.focus ? first.focus() : first.scrollIntoView();
    return ok;
  }

  function uploadNew(listingId) {
    var uid = C.auth.user.id, n = 0, total = photos.filter(function (p) { return p.blob; }).length;
    return photos.reduce(function (p, photo, i) {
      return p.then(function () {
        if (!photo.blob) return;
        n++; status(t("sell.uploading", { n: i18n.num(n), total: i18n.num(total) }));
        var path = uid + "/" + listingId + "/" + Date.now() + "-" + i + ".jpg";
        return C.sb.storage.from("listing-images").upload(path, photo.blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false })
          .then(function (r) { if (r.error) throw r.error; photo.path = path; delete photo.blob; });
      });
    }, Promise.resolve());
  }

  function submit(e) {
    e.preventDefault();
    if (busy || !validate()) return;
    busy = true;
    var btn = $("#submit"); btn.disabled = true;
    status(t("form.sending"));
    var data = {
      title: $("#f-title").value.trim(), category: $("#f-category").value, condition: $("#f-condition").value,
      price: Number($("#f-price").value), city: $("#f-city").value, size: $("#f-size").value.trim(),
      brand: $("#f-brand").value.trim(), description: $("#f-description").value.trim(),
      negotiable: $("#f-negotiable").checked
    };
    var phone = $("#f-phone").value.trim(), whatsapp = $("#f-whatsapp").checked;
    var listingId;
    var saveProfile = (!profile || profile.phone !== phone || profile.whatsapp !== whatsapp || !profile.city)
      ? C.sb.from("profiles").update({ phone: phone, whatsapp: whatsapp, city: (profile && profile.city) || data.city }).eq("id", C.auth.user.id).then(function (r) { if (r.error) throw r.error; })
      : Promise.resolve();

    saveProfile.then(function () {
      if (listing) { listingId = listing.id; return; }
      return C.sb.from("listings").insert(Object.assign({}, data, { images: [] })).select("id").single().then(function (r) { if (r.error) throw r.error; listingId = r.data.id; });
    }).then(function () { return uploadNew(listingId); })
      .then(function () {
        var images = photos.map(function (p) { return p.path; });
        return C.sb.from("listings").update(Object.assign({}, data, { images: images })).eq("id", listingId).then(function (r) { if (r.error) throw r.error; });
      }).then(function () {
        if (removedPaths.length) C.sb.storage.from("listing-images").remove(removedPaths);
        status(t("sell.done"));
        C.toast(t(listing ? "sell.updated" : "sell.published"));
        setTimeout(function () { location.href = "listing.html?id=" + encodeURIComponent(listingId); }, 600);
      }).catch(function (err) {
        busy = false; btn.disabled = false;
        status("");
        C.toast(C.errorText(err), true);
        // A new listing whose photos failed stays as a draft without photos: tidy it up.
        if (!listing && listingId) C.sb.from("listings").delete().eq("id", listingId).then(function () {});
      });
  }

  function bind() {
    var form = $("#sell-form");
    form.addEventListener("submit", submit);
    form.addEventListener("change", function (e) {
      if (e.target.id === "photo-input" && e.target.files.length) addFiles(e.target.files);
      if (e.target.id === "f-rules" && e.target.checked) $("#err-rules").style.display = "";
    });
    form.addEventListener("input", function (e) { var f = e.target.closest(".field"); if (f && f.classList.contains("has-error")) f.classList.remove("has-error"); });
    form.addEventListener("click", function (e) {
      var r = e.target.closest("[data-remove]");
      if (r) { var i = Number(r.getAttribute("data-remove")); var p = photos.splice(i, 1)[0]; if (p.path) removedPaths.push(p.path); if (p.url) URL.revokeObjectURL(p.url); renderPhotos(); }
      var f = e.target.closest("[data-first]");
      if (f) { var j = Number(f.getAttribute("data-first")); photos.unshift(photos.splice(j, 1)[0]); renderPhotos(); }
    });
  }

  function render() {
    if (!C.live) { root.innerHTML = '<div class="market__empty">' + esc(t("live.notConnected")) + "</div>"; return; }
    if (!C.auth.user) { signInPrompt(); return; }
    root.innerHTML = formHtml();
    renderPhotos();
    bind();
  }

  function start() {
    if (!C.live || !C.auth.user) { render(); return; }
    var jobs = [C.sb.rpc("my_profile").then(function (r) { profile = r.data && r.data[0] ? r.data[0] : null; })];
    if (editId) jobs.push(C.sb.from("listings").select("*").eq("id", editId).maybeSingle().then(function (r) {
      if (r.data && r.data.seller_id === C.auth.user.id) {
        listing = r.data;
        photos = (listing.images || []).map(function (p) { return { path: p }; });
        $("#sell-title").textContent = t("sell.editTitle");
      }
    }));
    Promise.all(jobs).then(render, render);
  }

  C.ready(function () {
    var started = false;
    C.onAuth(function () { if (!started || !C.auth.user) { started = true; start(); } });
    i18n.onChange(function () {
      if (!$("#sell-form")) { render(); return; }
      C.toast(t("toast.lang"));
    });
  });
})();
