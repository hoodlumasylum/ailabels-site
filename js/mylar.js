/* AI LABELS — Mylar Bag Preview.
   Everything renders in the browser. The only network call is the optional
   AI artwork via the AI LABELS proxy (OpenAI / ChatGPT image generation), falling back to GrexLabs AI. The user's logo never leaves the device. The user's logo never leaves the device. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var bag = $("bag");
  var ctx = bag.getContext("2d");
  var W = bag.width, H = bag.height;

  var DW = 800, DH = 1120; // flat artwork size (print area)
  var design = document.createElement("canvas"); design.width = DW; design.height = DH;
  var dctx = design.getContext("2d", { willReadFrequently: true });
  var art = document.createElement("canvas"); art.width = DW; art.height = DH; // printed design incl. watermark
  var actx = art.getContext("2d");
  var backDesign = document.createElement("canvas"); backDesign.width = DW; backDesign.height = DH;
  var bctx = backDesign.getContext("2d", { willReadFrequently: true });
  var backArt = document.createElement("canvas"); backArt.width = DW; backArt.height = DH;
  var bax = backArt.getContext("2d");

  var SAMPLES = [
    { src: "assets/mylar/sample-gold-sweets.jpg", name: "Golden Sweets" },
    { src: "assets/mylar/sample-coffee.jpg", name: "Mountain Coffee" },
    { src: "assets/mylar/sample-aura.jpg", name: "Aura Bath Salts" }
  ];
  var PROMPT_IDEAS = [
    "luxury gold candy packaging with sweets",
    "premium dark roast coffee, kraft and gold",
    "pastel holographic bath salts, lavender",
    "bold neon energy drink, electric blue"
  ];

  var state = {
    tab: "logo",
    mode: "sample",          // sample | full | ai
    bg: null,                // background / full design image
    bgName: "Sample design",
    fill: true,
    logo: null,              // original logo image
    logoSrc: null,
    logoClean: null,         // white removed
    removeWhite: false,
    logoX: 0.5, logoY: 0.42, logoScale: 0.40,
    tagline: "",
    finish: "black",
    autoFinish: true,
    aiPicked: false,
    size: "large",
    view: "front",
    watermark: true,
    promptText: "",
    backDetails: "",
    backCustom: null,        // uploaded or AI-made back artwork (replaces the standard back label)
    backCustomKind: ""       // "upload" | "ai"
  
  };

  var logoImg = new Image();
  var wmLogo = null;   // trimmed AI LABELS logo
  var notes = [];

  /* ---------- helpers ---------- */
  function loadImage(src, cors) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      if (cors) im.crossOrigin = "anonymous";
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error("image load failed")); };
      im.src = src;
    });
  }
  function fileToImage(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type || "image/")) { reject(new Error("Please choose an image file (PNG or JPG).")); return; }
      var url = URL.createObjectURL(file);
      loadImage(url).then(function (im) { resolve({ img: im, url: url }); }, function () {
        URL.revokeObjectURL(url);
        reject(new Error("That image couldn't be opened. Please try a PNG or JPG."));
      });
    });
  }
  function showToast(msg) {
    var el = $("toast"), t = $("toast-text");
    if (!el || !t) return;
    t.textContent = msg; el.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function () { el.hidden = true; }, 3600);
  }
  function setNotes(list) {
    notes = list;
    var ul = $("ai-notes-list");
    ul.innerHTML = "";
    list.forEach(function (n) { var li = document.createElement("li"); li.textContent = n; ul.appendChild(li); });
  }

  /* ---------- colour analysis (auto finish) ---------- */
  function analyse(canvas) {
    var c = document.createElement("canvas"); c.width = 48; c.height = 64;
    var x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(canvas, 0, 0, 48, 64);
    var d = x.getImageData(0, 0, 48, 64).data;
    var lum = 0, sat = 0, n = 0, hueBins = new Array(12).fill(0), gold = 0, warm = 0;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
      var h = 0;
      if (mx !== mn) {
        if (mx === r) h = ((g - b) / (mx - mn)) % 6; else if (mx === g) h = (b - r) / (mx - mn) + 2; else h = (r - g) / (mx - mn) + 4;
        h = (h * 60 + 360) % 360;
      }
      lum += l; sat += s; n++;
      if (s > 0.25) hueBins[Math.floor(h / 30) % 12] += s;
      if (h >= 32 && h <= 58 && s > 0.3 && l > 0.3) gold++;
      if (h >= 18 && h < 45 && s > 0.2 && l < 0.6) warm++;
    }
    lum /= n; sat /= n; gold /= n; warm /= n;
    var used = hueBins.filter(function (v) { return v > n * 0.04; }).length;
    return { lum: lum, sat: sat, gold: gold, warm: warm, hues: used };
  }
  function pickFinish(a) {
    if (a.hues >= 4 && a.sat > 0.3) return { finish: "holo", why: "lots of bright colours" };
    if (a.gold > 0.12) return { finish: a.lum < 0.4 ? "black" : "silver", why: a.lum < 0.4 ? "gold tones on a dark background" : "gold tones on a lighter background" };
    if (a.warm > 0.3 && a.lum > 0.35 && a.lum < 0.75) return { finish: "kraft", why: "warm, earthy colours" };
    if (a.lum < 0.38) return { finish: "black", why: "a dark design" };
    if (a.sat < 0.14) return { finish: "silver", why: "soft, neutral colours" };
    if (a.lum > 0.7) return { finish: "white", why: "a light design" };
    return { finish: "silver", why: "the overall colour balance" };
  }
  var FINISH_NAMES = { black: "Matte black", silver: "Silver foil", holo: "Holographic", kraft: "Kraft", white: "White" };

  /* ---------- white background removal ---------- */
  function removeWhiteBg(img) {
    var c = document.createElement("canvas");
    var k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    var x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    var id = x.getImageData(0, 0, c.width, c.height), d = id.data;
    for (var i = 0; i < d.length; i += 4) {
      var mn = Math.min(d[i], d[i + 1], d[i + 2]);
      // near-white -> transparent, soft edge between 225 and 250
      if (mn >= 250) d[i + 3] = 0;
      else if (mn > 225) d[i + 3] = Math.round(d[i + 3] * (250 - mn) / 25);
    }
    x.putImageData(id, 0, 0);
    return c;
  }
  function currentLogo() {
    if (!state.logo) return null;
    if (state.removeWhite) {
      if (!state.logoClean) state.logoClean = removeWhiteBg(state.logo);
      return state.logoClean;
    }
    return state.logo;
  }
  function logoSize(l) { return { w: l.naturalWidth || l.width, h: l.naturalHeight || l.height }; }

  /* ---------- design composition ---------- */
  function drawCover(x, img, fill, bgColour) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!fill) { x.fillStyle = bgColour || "#111"; x.fillRect(0, 0, DW, DH); }
    var s = fill ? Math.max(DW / iw, DH / ih) : Math.min(DW / iw, DH / ih);
    var w = iw * s, h = ih * s;
    x.drawImage(img, (DW - w) / 2, (DH - h) / 2, w, h);
  }

  function logoRect() {
    var l = currentLogo(); if (!l) return null;
    var s = logoSize(l);
    var w = DW * state.logoScale, h = w * s.h / s.w;
    if (h > DH * 0.8) { h = DH * 0.8; w = h * s.w / s.h; }
    return { x: DW * state.logoX - w / 2, y: DH * state.logoY - h / 2, w: w, h: h, img: l };
  }

  function buildDesign() {
    dctx.clearRect(0, 0, DW, DH);
    if (state.bg) {
      drawCover(dctx, state.bg, state.mode === "full" ? state.fill : true, finishBase());
    } else {
      dctx.fillStyle = "#1a1030"; dctx.fillRect(0, 0, DW, DH);
    }
    if (state.tab === "logo" && state.mode !== "full") {
      var r = logoRect();
      if (r) {
        dctx.save();
        dctx.shadowColor = "rgba(0,0,0,0.35)"; dctx.shadowBlur = 24; dctx.shadowOffsetY = 8;
        dctx.drawImage(r.img, r.x, r.y, r.w, r.h);
        dctx.restore();
        if (state.tagline) drawTagline(r);
      } else if (state.tagline) {
        drawTagline({ x: DW * 0.1, y: DH * 0.42, w: DW * 0.8, h: 0 });
      }
    }
  }
  function drawTagline(r) {
    var text = state.tagline.toUpperCase();
    var size = 58;
    dctx.save();
    dctx.font = "700 " + size + "px Sora, sans-serif";
    while (dctx.measureText(text).width > DW * 0.82 && size > 22) { size -= 2; dctx.font = "700 " + size + "px Sora, sans-serif"; }
    var y = Math.min(DH * 0.9, r.y + r.h + size * 1.4);
    var tw = dctx.measureText(text).width;
    // pick text colour from what's behind it
    var px = dctx.getImageData(Math.max(0, DW / 2 - 10), Math.max(0, Math.min(DH - 1, y - size / 2)), 20, 4).data;
    var lum = 0; for (var i = 0; i < px.length; i += 4) lum += (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) / 255;
    lum /= px.length / 4;
    dctx.textAlign = "center"; dctx.textBaseline = "middle";
    try { dctx.letterSpacing = "4px"; } catch (e) {}
    dctx.lineWidth = 8; dctx.lineJoin = "round";
    dctx.strokeStyle = lum > 0.55 ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.55)";
    dctx.strokeText(text, DW / 2, y);
    dctx.fillStyle = lum > 0.55 ? "#1a1205" : "#f7d27a";
    dctx.fillText(text, DW / 2, y);
    dctx.restore();
  }
  function finishBase() {
    return { black: "#121216", silver: "#c9ced4", holo: "#d9d2ee", kraft: "#b5895a", white: "#f4f4f6" }[state.finish];
  }

  function buildArt(withWatermark) {
    actx.clearRect(0, 0, DW, DH);
    actx.drawImage(design, 0, 0);
    if (withWatermark && wmLogo) drawWatermark(actx);
  }
  function drawWatermark(x) {
    var lw = DW * 0.46, lh = lw * wmLogo.height / wmLogo.width;
    x.save();
    x.translate(DW / 2, DH / 2);
    x.rotate(-Math.PI / 6);
    var stepX = lw * 1.18, stepY = lh * 3.1;
    var row = 0;
    for (var yy = -DH; yy <= DH; yy += stepY, row++) {
      for (var xx = -DW * 1.2 + (row % 2 ? stepX / 2 : 0); xx <= DW * 1.2; xx += stepX) {
        x.globalAlpha = 0.30;
        x.drawImage(wmLogo, xx - lw / 2 + 2, yy - lh / 2 + 2, lw, lh);
        x.globalAlpha = 0.42;
        x.drawImage(wmLogo, xx - lw / 2, yy - lh / 2, lw, lh);
      }
    }
    x.restore();
  }


  /* ---------- back of the pack ---------- */
  function wrapText(x, text, maxW, maxLines) {
    var words = String(text || "").split(/\s+/).filter(Boolean), lines = [], line = "";
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + " " + words[i] : words[i];
      if (x.measureText(test).width > maxW && line) { lines.push(line); line = words[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length > 1 && x.measureText(last + "…").width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last + "…";
    }
    return lines;
  }

  function drawBarcode(x, cx, y, w, h, digits) {
    var left = cx - w / 2;
    x.fillStyle = "#ffffff";
    x.fillRect(left - 10, y - 8, w + 20, h + 34);
    // deterministic pseudo EAN-style bars from the digits
    var seed = 0; for (var i = 0; i < digits.length; i++) seed = (seed * 31 + digits.charCodeAt(i)) >>> 0;
    function rnd() { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; }
    var units = [];
    units.push(1, 0, 1);
    for (var k = 0; k < 46; k++) { units.push(rnd() > 0.5 ? 1 : 0); if (k === 22) units.push(0, 1, 0, 1, 0); }
    units.push(1, 0, 1);
    var uw = w / units.length;
    x.fillStyle = "#111111";
    for (var u = 0; u < units.length; u++) {
      if (!units[u]) continue;
      var guard = u < 3 || u > units.length - 4 || (u >= 24 && u <= 28);
      x.fillRect(left + u * uw, y, Math.max(1, uw * 0.9), guard ? h + 8 : h);
    }
    x.fillStyle = "#111111";
    x.font = "500 20px Sora, sans-serif";
    x.textAlign = "center"; x.textBaseline = "top";
    try { x.letterSpacing = "3px"; } catch (e) {}
    x.fillText(digits.replace(/(\d)(\d{6})(\d{6})/, "$1 $2 $3"), cx, y + h + 10);
    try { x.letterSpacing = "0px"; } catch (e) {}
  }

  function drawQR(x, left, top, size, text) {
    x.fillStyle = "#ffffff";
    x.fillRect(left - 8, top - 8, size + 16, size + 16);
    try {
      if (typeof qrcode === "undefined") throw new Error("no qr");
      qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
      var qr = qrcode(0, "M");
      qr.addData(text);
      qr.make();
      var n = qr.getModuleCount(), m = size / n;
      x.fillStyle = "#111111";
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) x.fillRect(left + c * m, top + r * m, m + 0.3, m + 0.3);
    } catch (e) {
      x.fillStyle = "#111111"; x.fillRect(left, top, size, size);
    }
  }

  function drawRecycle(x, cx, cy, r) {
    x.save();
    x.translate(cx, cy - r * 0.1);
    x.fillStyle = "#1f8a45";
    x.font = Math.round(r * 2.1) + "px 'Segoe UI Symbol', 'Noto Sans Symbols 2', 'Noto Sans Symbols', 'DejaVu Sans', sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText("\u267B", 0, 0);
    x.restore();
  }

  function barcodeDigits() {
    var src = (state.promptText || "ailabels") + "|" + (state.logo ? "logo" : "");
    var h = 7; for (var i = 0; i < src.length; i++) h = (h * 33 + src.charCodeAt(i)) >>> 0;
    var body = "50" + String(h % 10000000000).padStart(10, "0");
    var sum = 0; for (var k = 0; k < 12; k++) sum += Number(body[k]) * (k % 2 ? 3 : 1);
    return body + String((10 - sum % 10) % 10);
  }

  function buildBackDesign() {
    var x = bctx;
    if (state.backCustom) {
      x.clearRect(0, 0, DW, DH);
      drawCover(x, state.backCustom, true);
      return;
    }
    x.clearRect(0, 0, DW, DH);
    // same artwork, toned down
    x.drawImage(design, 0, 0);
    x.fillStyle = "rgba(12, 8, 24, 0.58)";
    x.fillRect(0, 0, DW, DH);

    // clean label panel
    var px = 70, py = 90, pw = DW - 140, ph = DH - 180;
    x.save();
    x.shadowColor = "rgba(0,0,0,0.45)"; x.shadowBlur = 30; x.shadowOffsetY = 10;
    x.fillStyle = "#f8f5ee";
    x.beginPath(); x.roundRect(px, py, pw, ph, 28); x.fill();
    x.restore();
    x.strokeStyle = "#d8b25a"; x.lineWidth = 4;
    x.beginPath(); x.roundRect(px + 16, py + 16, pw - 32, ph - 32, 20); x.stroke();

    var cx = DW / 2;
    var y = py + 50;

    // smaller logo (user's logo, or the AI Labels logo if none)
    var logo = (state.tab === "logo" && state.mode !== "full") ? currentLogo() : null;
    if (!logo) logo = wmLogo;
    if (logo) {
      var lw0 = logo.naturalWidth || logo.width, lh0 = logo.naturalHeight || logo.height;
      var maxW = pw * 0.42, maxH = 130;
      var sc = Math.min(maxW / lw0, maxH / lh0);
      var lw = lw0 * sc, lh = lh0 * sc;
      // if the logo is very light, put a dark plate behind it
      x.drawImage(logo, cx - lw / 2, y, lw, lh);
      y += lh + 26;
    }

    x.textAlign = "center"; x.textBaseline = "top";
    x.fillStyle = "#1b1430";
    x.font = "800 40px Sora, sans-serif";
    x.fillText("PRODUCT DETAILS", cx, y);
    y += 58;

    // description from the prompt
    var desc = (state.promptText || "").trim();
    if (!desc) desc = state.mode === "full" ? "Your custom printed mylar pouch." : "Premium printed mylar stand-up pouch.";
    else desc = desc.charAt(0).toUpperCase() + desc.slice(1) + (/[.!?]$/.test(desc) ? "" : ".");
    x.font = "500 28px Sora, sans-serif";
    x.fillStyle = "#3a3152";
    var dl = wrapText(x, desc, pw - 110, 3);
    dl.forEach(function (ln) { x.fillText(ln, cx, y); y += 38; });
    y += 18;

    x.strokeStyle = "rgba(27,20,48,0.18)"; x.lineWidth = 2;
    x.beginPath(); x.moveTo(px + 60, y); x.lineTo(px + pw - 60, y); x.stroke();
    y += 22;

    // ingredients / details
    var details = (state.backDetails || "").trim() || "Ingredients: see product label. Store in a cool, dry place. Best before: see pack. Net weight: 250 g.";
    x.textAlign = "left";
    x.fillStyle = "#1b1430";
    x.font = "700 26px Sora, sans-serif";
    x.fillText("Ingredients / details", px + 56, y);
    y += 38;
    x.font = "400 24px Sora, sans-serif";
    x.fillStyle = "#3a3152";
    String(details).split(/\n/).forEach(function (para) {
      wrapText(x, para, pw - 112, 4).forEach(function (ln) { x.fillText(ln, px + 56, y); y += 33; });
    });

    // bottom row: barcode, QR, recycling
    var rowY = py + ph - 250;
    drawBarcode(x, px + 180, rowY + 30, 220, 110, barcodeDigits());
    drawQR(x, px + pw - 290, rowY + 22, 130, "https://www.ailabels.co.uk/mylar.html");
    x.fillStyle = "#3a3152"; x.font = "600 18px Sora, sans-serif"; x.textAlign = "center";
    x.fillText("Scan me", px + pw - 225, rowY + 164);
    drawRecycle(x, px + pw - 80, rowY + 84, 42);
    x.fillStyle = "#1f6b3a"; x.font = "700 18px Sora, sans-serif";
    x.fillText("Recycle", px + pw - 80, rowY + 140);

    // made by line
    x.fillStyle = "#1b1430";
    x.font = "700 26px Sora, sans-serif";
    x.textAlign = "center";
    x.fillText("Made by AI Labels", cx, py + ph - 58);
  }

  function buildBackArt(withWatermark) {
    bax.clearRect(0, 0, DW, DH);
    bax.drawImage(backDesign, 0, 0);
    if (withWatermark && wmLogo) drawWatermark(bax);
  }

  /* ---------- pouch geometry ---------- */
  function pouchGeom() {
    var big = state.size === "large";
    var pw = big ? 640 : 500, ph = big ? 1060 : 800;
    var cx = state.view === "angle" ? W / 2 - 40 : W / 2;
    var top = (H - ph) / 2 - 20;
    if (state.view === "both") {
      var k = 0.74;
      pw = pw * k; ph = ph * k;
      top = (H - ph) / 2 - 10;
    }
    return { x: cx - pw / 2, y: top, w: pw, h: ph, cx: cx };
  }
  function pouchPath(p, inset) {
    inset = inset || 0;
    var x = p.x + inset, y = p.y + inset, w = p.w - inset * 2, h = p.h - inset * 2;
    var r = 34, br = 58;
    var path = new Path2D();
    path.moveTo(x + r, y);
    path.lineTo(x + w - r, y);
    path.quadraticCurveTo(x + w, y, x + w, y + r);
    path.lineTo(x + w, y + h - br);
    path.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    path.lineTo(x + br, y + h);
    path.quadraticCurveTo(x, y + h, x, y + h - br);
    path.lineTo(x, y + r);
    path.quadraticCurveTo(x, y, x + r, y);
    path.closePath();
    return path;
  }
  function printRect(p) {
    var side = p.w * 0.045;
    return { x: p.x + side, y: p.y + p.h * 0.125, w: p.w - side * 2, h: p.h * 0.80 };
  }

  function finishPaint(c, p) {
    var g;
    switch (state.finish) {
      case "silver":
        g = c.createLinearGradient(p.x, 0, p.x + p.w, 0);
        g.addColorStop(0, "#6d747c"); g.addColorStop(0.12, "#c9ced4"); g.addColorStop(0.3, "#f5f7f9");
        g.addColorStop(0.5, "#aeb5bd"); g.addColorStop(0.72, "#eef1f4"); g.addColorStop(0.88, "#b9c0c7"); g.addColorStop(1, "#666d75");
        return g;
      case "holo":
        g = c.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h);
        g.addColorStop(0, "#ffb3e6"); g.addColorStop(0.2, "#ffe9a3"); g.addColorStop(0.4, "#a8ffd8");
        g.addColorStop(0.6, "#a3d8ff"); g.addColorStop(0.8, "#d3b3ff"); g.addColorStop(1, "#ffb3d9");
        return g;
      case "kraft":
        g = c.createLinearGradient(p.x, 0, p.x + p.w, 0);
        g.addColorStop(0, "#7d5730"); g.addColorStop(0.2, "#b5885a"); g.addColorStop(0.55, "#c69a68"); g.addColorStop(0.85, "#a87a4a"); g.addColorStop(1, "#74502c");
        return g;
      case "white":
        g = c.createLinearGradient(p.x, 0, p.x + p.w, 0);
        g.addColorStop(0, "#bfc2cb"); g.addColorStop(0.15, "#f1f2f5"); g.addColorStop(0.5, "#ffffff"); g.addColorStop(0.85, "#ececf0"); g.addColorStop(1, "#b8bbc4");
        return g;
      default:
        g = c.createLinearGradient(p.x, 0, p.x + p.w, 0);
        g.addColorStop(0, "#050507"); g.addColorStop(0.18, "#1c1c22"); g.addColorStop(0.5, "#26262e"); g.addColorStop(0.82, "#17171c"); g.addColorStop(1, "#040406");
        return g;
    }
  }

  /* map a point in print-rect space (u,v in 0..1) to canvas, with curve + angle */
  function mapper(pr) {
    var angle = state.view === "angle";
    return function (u, v) {
      var uu = u, vv = v;
      var x, y;
      if (angle) {
        // perspective: right side recedes
        var k = 1 - 0.20 * uu;           // vertical scale at column u
        var px = pr.x + pr.w * 0.98 * (uu * 1.06) / (1 + 0.06 * uu);
        var midY = pr.y + pr.h / 2;
        y = midY + (vv - 0.5) * pr.h * k;
        x = pr.x + (px - pr.x);
        // slight bow
        y += Math.sin(uu * Math.PI) * pr.h * 0.012 * (vv < 0.5 ? -1 : 1) * 0.6;
      } else {
        // cylindrical curve: columns compress toward the edges, top/bottom bow outward
        var t = (uu - 0.5) * 2;
        x = pr.x + pr.w * (0.5 + 0.5 * Math.sin(t * Math.PI / 2) / Math.sin(Math.PI / 2) * 1.0 * (1 - 0.0));
        x = pr.x + pr.w * uu + pr.w * 0.035 * Math.sin(t * Math.PI) * t * 0; // keep linear x, curve via v
        var bow = Math.cos(t * Math.PI / 2);
        y = pr.y + pr.h * vv + (vv - 0.5) * 2 * pr.h * 0.012 * (1 - bow) * -1;
        y += (0.5 - bow) * 0; 
      }
      return [x, y];
    };
  }

  function drawTriangle(c, img, s0, s1, s2, d0, d1, d2) {
    c.save();
    c.beginPath();
    // expand slightly to avoid seams
    var cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3;
    function ex(d) { var dx = d[0] - cx, dy = d[1] - cy, l = Math.hypot(dx, dy) || 1; return [d[0] + dx / l * 0.6, d[1] + dy / l * 0.6]; }
    var e0 = ex(d0), e1 = ex(d1), e2 = ex(d2);
    c.moveTo(e0[0], e0[1]); c.lineTo(e1[0], e1[1]); c.lineTo(e2[0], e2[1]); c.closePath();
    c.clip();
    // affine map taking source triangle (s0,s1,s2) to destination triangle (d0,d1,d2)
    var su1 = s1[0] - s0[0], sv1 = s1[1] - s0[1], su2 = s2[0] - s0[0], sv2 = s2[1] - s0[1];
    var det = su1 * sv2 - su2 * sv1;
    if (Math.abs(det) < 1e-9) { c.restore(); return; }
    var du1 = d1[0] - d0[0], dv1 = d1[1] - d0[1], du2 = d2[0] - d0[0], dv2 = d2[1] - d0[1];
    var m11 = (du1 * sv2 - du2 * sv1) / det;
    var m21 = (du2 * su1 - du1 * su2) / det;
    var m12 = (dv1 * sv2 - dv2 * sv1) / det;
    var m22 = (dv2 * su1 - dv1 * su2) / det;
    var dx = d0[0] - m11 * s0[0] - m21 * s0[1];
    var dy = d0[1] - m12 * s0[0] - m22 * s0[1];
    c.transform(m11, m12, m21, m22, dx, dy);
    c.drawImage(img, 0, 0);
    c.restore();
  }

  function drawArtOnPouch(c, pr, img) {
    var map = mapper(pr);
    var cols = 18, rows = 10;
    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < cols; i++) {
        var u0 = i / cols, u1 = (i + 1) / cols, v0 = j / rows, v1 = (j + 1) / rows;
        var s00 = [u0 * DW, v0 * DH], s10 = [u1 * DW, v0 * DH], s01 = [u0 * DW, v1 * DH], s11 = [u1 * DW, v1 * DH];
        var d00 = map(u0, v0), d10 = map(u1, v0), d01 = map(u0, v1), d11 = map(u1, v1);
        drawTriangle(c, img, s00, s10, s11, d00, d10, d11);
        drawTriangle(c, img, s00, s11, s01, d00, d11, d01);
      }
    }
  }

  function drawScene(c, withWatermark) {
    paintBackground(c);
    if (state.view === "both") {
      var p = pouchGeom();
      var off = p.w / 2 + 18;
      c.save(); c.translate(-off, 0); drawSceneBody(c, withWatermark, "front"); c.restore();
      c.save(); c.translate(off, 0); drawSceneBody(c, withWatermark, "back"); c.restore();
      c.save();
      c.font = "700 30px Sora, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = "rgba(245,247,255,0.85)";
      var ly = Math.min(H - 30, p.y + p.h + 44);
      c.fillText("FRONT", W / 2 - off, ly);
      c.fillText("BACK", W / 2 + off, ly);
      c.restore();
      if (withWatermark && wmLogo) {
        var lw = 150, lh = lw * wmLogo.height / wmLogo.width;
        c.save(); c.globalAlpha = 0.85; c.drawImage(wmLogo, W - lw - 26, 22, lw, lh); c.restore();
      }
      return;
    }
    drawSceneBody(c, withWatermark, state.view === "back" ? "back" : "front");
  }
  function paintBackground(c) {
    // studio background
    var bg = c.createRadialGradient(W * 0.5, H * 0.35, 80, W * 0.5, H * 0.5, H * 0.75);
    bg.addColorStop(0, "#221544"); bg.addColorStop(0.55, "#0e0922"); bg.addColorStop(1, "#05030d");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    var glow = c.createRadialGradient(W * 0.5, H * 0.45, 10, W * 0.5, H * 0.45, W * 0.55);
    glow.addColorStop(0, "rgba(124,58,237,0.28)"); glow.addColorStop(1, "rgba(124,58,237,0)");
    c.fillStyle = glow; c.fillRect(0, 0, W, H);
  }

  function drawSceneBody(c, withWatermark, side) {
    side = side || "front";
    var p = pouchGeom();
    var angle = state.view === "angle";

    c.save();
    if (angle) { c.translate(p.cx, p.y + p.h / 2); c.transform(1, 0.0, -0.06, 1, 0, 0); c.translate(-p.cx, -(p.y + p.h / 2)); }

    // floor shadow
    c.save();
    c.filter = "blur(26px)";
    c.fillStyle = "rgba(0,0,0,0.65)";
    c.beginPath(); c.ellipse(p.cx + (angle ? 50 : 0), p.y + p.h + 26, p.w * 0.56, 34, 0, 0, Math.PI * 2); c.fill();
    c.restore();

    // side gusset for angle view
    if (angle) {
      c.save();
      var sg = c.createLinearGradient(p.x + p.w - 10, 0, p.x + p.w + 90, 0);
      sg.addColorStop(0, shade(finishBase(), -0.45)); sg.addColorStop(1, shade(finishBase(), -0.15));
      c.fillStyle = sg;
      c.beginPath();
      c.moveTo(p.x + p.w - 6, p.y + 30);
      c.lineTo(p.x + p.w + 78, p.y + 70);
      c.lineTo(p.x + p.w + 78, p.y + p.h - 50);
      c.lineTo(p.x + p.w - 6, p.y + p.h - 16);
      c.closePath(); c.fill();
      c.restore();
    }

    var path = pouchPath(p);
    c.save();
    c.shadowColor = "rgba(0,0,0,0.55)"; c.shadowBlur = 40; c.shadowOffsetY = 18;
    c.fillStyle = finishPaint(c, p);
    c.fill(path);
    c.restore();

    // kraft fibre texture
    if (state.finish === "kraft") {
      c.save(); c.clip(path);
      c.globalAlpha = 0.08;
      for (var k = 0; k < 260; k++) {
        var yy = p.y + ((k * 97) % p.h), xx = p.x + ((k * 53) % p.w);
        c.strokeStyle = k % 2 ? "#3b240f" : "#f1d7b0"; c.lineWidth = 1;
        c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + 30 + (k % 40), yy + 2); c.stroke();
      }
      c.restore();
    }

    // printed design
    var pr = printRect(p);
    var tex = art;
    if (side === "back") { buildBackDesign(); buildBackArt(withWatermark); tex = backArt; }
    else buildArt(withWatermark);
    c.save();
    c.clip(path);
    var clipPrint = new Path2D();
    clipPrint.rect(pr.x - 2, pr.y, pr.w + 4, pr.h);
    c.clip(clipPrint);
    drawArtOnPouch(c, pr, tex);
    // print sits under the film: subtle darkening at the edges
    c.restore();

    // heat-seal bands (top & bottom) with ridges
    c.save(); c.clip(path);
    drawSeal(c, p, p.y, p.h * 0.085, true);
    drawSeal(c, p, p.y + p.h * 0.945, p.h * 0.055, false);
    // tear notches
    c.fillStyle = "#070414";
    var ny = p.y + p.h * 0.085 + 16;
    c.beginPath(); c.moveTo(p.x, ny - 11); c.lineTo(p.x + 18, ny); c.lineTo(p.x, ny + 11); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(p.x + p.w, ny - 11); c.lineTo(p.x + p.w - 18, ny); c.lineTo(p.x + p.w, ny + 11); c.closePath(); c.fill();
    // hang hole
    c.fillStyle = "rgba(5,3,13,0.95)";
    c.beginPath(); c.arc(p.cx, p.y + p.h * 0.042, 11, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "rgba(255,255,255,0.25)"; c.lineWidth = 2; c.stroke();
    // zipper line
    var zy = p.y + p.h * 0.108;
    c.strokeStyle = "rgba(255,255,255,0.22)"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(p.x, zy); c.lineTo(p.x + p.w, zy); c.stroke();
    c.strokeStyle = "rgba(0,0,0,0.35)"; c.lineWidth = 2;
    c.beginPath(); c.moveTo(p.x, zy + 5); c.lineTo(p.x + p.w, zy + 5); c.stroke();
    // back seam: vertical fin seal down the middle of the back
    if (side === "back") {
      var seamTop = p.y + p.h * 0.125, seamBot = p.y + p.h * 0.925;
      var seamW = Math.max(10, p.w * 0.035);
      var sm = c.createLinearGradient(p.cx - seamW, 0, p.cx + seamW, 0);
      sm.addColorStop(0, "rgba(0,0,0,0)"); sm.addColorStop(0.35, "rgba(0,0,0,0.28)");
      sm.addColorStop(0.5, "rgba(255,255,255,0.16)"); sm.addColorStop(0.65, "rgba(0,0,0,0.30)"); sm.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = sm; c.fillRect(p.cx - seamW, seamTop, seamW * 2, seamBot - seamTop);
      c.strokeStyle = "rgba(0,0,0,0.30)"; c.lineWidth = 2;
      for (var sy = seamTop + 6; sy < seamBot; sy += 9) { c.beginPath(); c.moveTo(p.cx - seamW * 0.45, sy); c.lineTo(p.cx + seamW * 0.45, sy); c.stroke(); }
    }
    // bottom gusset curve
    c.strokeStyle = "rgba(0,0,0,0.28)"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(p.x + 20, p.y + p.h * 0.925); c.quadraticCurveTo(p.cx, p.y + p.h * 0.965, p.x + p.w - 20, p.y + p.h * 0.925); c.stroke();
    c.restore();

    // shading & gloss over the whole pouch
    c.save(); c.clip(path);
    var edge = c.createLinearGradient(p.x, 0, p.x + p.w, 0);
    edge.addColorStop(0, "rgba(0,0,0,0.55)"); edge.addColorStop(0.06, "rgba(0,0,0,0.18)");
    edge.addColorStop(0.14, "rgba(255,255,255,0.10)"); edge.addColorStop(0.5, "rgba(255,255,255,0)");
    edge.addColorStop(0.86, "rgba(255,255,255,0.08)"); edge.addColorStop(0.95, "rgba(0,0,0,0.22)"); edge.addColorStop(1, "rgba(0,0,0,0.6)");
    c.fillStyle = edge; c.fillRect(p.x, p.y, p.w, p.h);

    var glossStrength = { black: 0.20, silver: 0.42, holo: 0.38, kraft: 0.12, white: 0.34 }[state.finish];
    // diagonal gloss bands
    c.globalCompositeOperation = "screen";
    var gl = c.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h * 0.6);
    gl.addColorStop(0.00, "rgba(255,255,255,0)");
    gl.addColorStop(0.22, "rgba(255,255,255,0)");
    gl.addColorStop(0.30, "rgba(255,255,255," + glossStrength + ")");
    gl.addColorStop(0.36, "rgba(255,255,255," + glossStrength * 0.25 + ")");
    gl.addColorStop(0.40, "rgba(255,255,255,0)");
    gl.addColorStop(0.62, "rgba(255,255,255,0)");
    gl.addColorStop(0.67, "rgba(255,255,255," + glossStrength * 0.55 + ")");
    gl.addColorStop(0.70, "rgba(255,255,255,0)");
    gl.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = gl; c.fillRect(p.x, p.y, p.w, p.h);

    if (state.finish === "holo" || state.finish === "silver") {
      var rb = c.createLinearGradient(p.x, p.y + p.h, p.x + p.w, p.y);
      rb.addColorStop(0, "rgba(255,80,200,0)"); rb.addColorStop(0.35, "rgba(80,220,255," + (state.finish === "holo" ? 0.22 : 0.07) + ")");
      rb.addColorStop(0.5, "rgba(255,240,120," + (state.finish === "holo" ? 0.2 : 0.06) + ")"); rb.addColorStop(0.65, "rgba(200,120,255," + (state.finish === "holo" ? 0.22 : 0.07) + ")");
      rb.addColorStop(1, "rgba(255,80,200,0)");
      c.fillStyle = rb; c.fillRect(p.x, p.y, p.w, p.h);
    }
    c.globalCompositeOperation = "source-over";
    // vertical foil streaks
    c.globalAlpha = state.finish === "kraft" ? 0.05 : 0.10;
    for (var s = 0; s < 9; s++) {
      var sx = p.x + p.w * (0.08 + s * 0.1) + ((s * 37) % 20);
      var st = c.createLinearGradient(sx, 0, sx + 14, 0);
      st.addColorStop(0, "rgba(255,255,255,0)"); st.addColorStop(0.5, "rgba(255,255,255,0.9)"); st.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = st; c.fillRect(sx, p.y, 14, p.h);
    }
    c.globalAlpha = 1;
    // top & bottom vignette
    var vg = c.createLinearGradient(0, p.y, 0, p.y + p.h);
    vg.addColorStop(0, "rgba(255,255,255,0.10)"); vg.addColorStop(0.1, "rgba(0,0,0,0)"); vg.addColorStop(0.9, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.35)");
    c.fillStyle = vg; c.fillRect(p.x, p.y, p.w, p.h);
    c.restore();

    // rim highlight
    c.save();
    c.strokeStyle = "rgba(255,255,255,0.22)"; c.lineWidth = 2.5; c.stroke(path);
    c.restore();

    // reflection
    c.save();
    c.translate(0, (p.y + p.h) * 2 + 14);
    c.scale(1, -1);
    c.clip(path);
    c.drawImage(bagSnapshot(c), 0, 0);
    c.restore();
    // fade the reflection into the studio floor (repaint the background, fading in downwards)
    var fadeTop = p.y + p.h + 4;
    for (var fy = fadeTop; fy < H; fy += 3) {
      var t = Math.min(1, (fy - fadeTop) / 80);
      var alpha = 0.7 + 0.3 * t;
      c.save();
      c.beginPath(); c.rect(0, fy, W, 3); c.clip();
      c.globalAlpha = alpha;
      paintBackground(c);
      c.restore();
    }

    c.restore(); // angle transform

    // small corner watermark credit on the scene
    if (withWatermark && wmLogo) {
      var lw = 170, lh = lw * wmLogo.height / wmLogo.width;
      c.save(); c.globalAlpha = 0.85; c.drawImage(wmLogo, W - lw - 26, H - lh - 22, lw, lh); c.restore();
    }
  }

  var snap = null;
  function bagSnapshot(c) {
    // copy current canvas for reflection
    if (!snap) { snap = document.createElement("canvas"); snap.width = W; snap.height = H; }
    snap.getContext("2d").clearRect(0, 0, W, H);
    snap.getContext("2d").drawImage(c.canvas, 0, 0);
    return snap;
  }

  function drawSeal(c, p, y, h, top) {
    var g = c.createLinearGradient(p.x, 0, p.x + p.w, 0);
    var base = finishBase();
    g.addColorStop(0, shade(base, -0.35)); g.addColorStop(0.5, shade(base, 0.08)); g.addColorStop(1, shade(base, -0.4));
    c.fillStyle = g; c.fillRect(p.x, y, p.w, h);
    c.strokeStyle = state.finish === "black" ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.10)";
    c.lineWidth = 2;
    for (var yy = y + 6; yy < y + h - 3; yy += 7) { c.beginPath(); c.moveTo(p.x, yy); c.lineTo(p.x + p.w, yy); c.stroke(); }
    c.fillStyle = "rgba(0,0,0,0.25)";
    if (top) c.fillRect(p.x, y + h - 3, p.w, 3); else c.fillRect(p.x, y, p.w, 3);
  }
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function f(v) { return Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)); }
    return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")";
  }

  /* ---------- render ---------- */
  var raf = 0;
  function render() {
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      buildDesign();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawScene(ctx, state.watermark);
      updateMeta();
      if (state.view === "3d") update3D();
    });
  }

  /* ---------- 3D view (three.js, loaded only when 3D is chosen) ---------- */
  var viewer = null, viewerLoading = null;
  function update3D() {
    if (!viewer) return;
    buildArt(true);            // the watermark is always on the 3D textures
    buildBackDesign();
    buildBackArt(true);
    viewer.update(art, backArt, state.finish);
  }
  function enter3D() {
    $("bag3d").hidden = false;
    $("canvas-wrap").classList.add("is-3d");
    $("download-label").textContent = "Download 3D snapshot";
    if (viewer) { viewer.start(); update3D(); return; }
    if (viewerLoading) return;
    $("bag3d-status").hidden = false;
    $("bag3d-status").textContent = "Loading 3D view…";
    viewerLoading = import(new URL("js/mylar-3d.js", document.baseURI).href).then(function (m) {
      viewer = m.create($("bag3d-host"));
      $("bag3d-status").hidden = true;
      if (state.view === "3d") { viewer.start(); update3D(); }
    }).catch(function (err) {
      viewerLoading = null;
      leave3D();
      state.view = "angle";
      $("views").querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o.dataset.view === "angle")); });
      render();
      showToast(err && err.message === "no_webgl" ? "3D needs WebGL, which this browser has turned off. Showing the angle view instead." : "The 3D view couldn't load. Showing the angle view instead.");
    });
  }
  function leave3D() {
    $("bag3d").hidden = true;
    $("canvas-wrap").classList.remove("is-3d");
    $("download-label").textContent = "Download preview";
    if (viewer) viewer.stop();
  }
  function renderNow() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    buildDesign();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawScene(ctx, state.watermark);
    updateMeta();
  }
  function updateMeta() {
    var name = state.mode === "ai" ? "AI artwork" : state.bgName;
    if (state.tab === "logo" && state.logo && state.mode !== "full") name += " + your logo";
    $("stage-meta").textContent = name + " · " + FINISH_NAMES[state.finish] + " · " + (state.size === "large" ? "Large" : "Small") + " · " + ({ angle: "Angle view", back: "Back view", both: "Front + back" }[state.view] || "Front view");
    bag.classList.toggle("can-drag", state.tab === "logo" && !!state.logo && state.mode !== "full");
  }

  function autoPickFinish() {
    if (!state.autoFinish) { $("finish-ai").hidden = true; return null; }
    buildDesign();
    var a = analyse(design);
    var pick = pickFinish(a);
    state.finish = pick.finish; state.aiPicked = true;
    syncFinishButtons();
    $("finish-ai").hidden = false;
    return pick;
  }
  function syncFinishButtons() {
    document.querySelectorAll("#finishes button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.finish === state.finish)); });
  }

  /* ---------- logo handling ---------- */
  function setLogo(img, name) {
    state.logo = img; state.logoClean = null;
    state.logoX = 0.5; state.logoY = 0.42;
    var s = logoSize(img);
    // wide logos get a bit wider placement
    state.logoScale = s.w / s.h > 2.2 ? 0.62 : 0.42;
    $("logo-size").value = Math.round(state.logoScale * 100);
    $("logo-size-out").textContent = Math.round(state.logoScale * 100) + "%";
    var thumb = $("logo-thumb");
    thumb.innerHTML = "";
    var t = document.createElement("img"); t.src = img.src; t.alt = ""; thumb.appendChild(t);
    $("logo-label").textContent = name || "Your logo";
    $("logo-place-step").classList.remove("is-disabled");
    if (state.mode === "full") { state.mode = state.bg && state.bgIsAI ? "ai" : "sample"; }
    var pick = autoPickFinish();
    render();
    var n = ["Your logo was centred and sized automatically."];
    if (pick) n.push("The finish was auto-picked: " + FINISH_NAMES[pick.finish] + ", because of " + pick.why + ".");
    n.push("The AI LABELS watermark is laid over the design.");
    setNotes(n);
  }

  $("logo-file").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    fileToImage(f).then(function (r) { setLogo(r.img, f.name); }, function (err) { showToast(err.message); });
    e.target.value = "";
  });
  $("logo-sample").addEventListener("click", function () {
    loadImage("assets/logo.webp").then(function (im) {
      // trim transparent border
      var c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
      var x = c.getContext("2d"); x.drawImage(im, 0, 0);
      var t = trimTransparent(c);
      var out = new Image(); out.onload = function () { setLogo(out, "Sample logo (AI LABELS)"); }; out.src = t.toDataURL("image/png");
    });
  });
  function trimTransparent(c) {
    var x = c.getContext("2d", { willReadFrequently: true });
    var d = x.getImageData(0, 0, c.width, c.height).data;
    var minX = c.width, minY = c.height, maxX = 0, maxY = 0;
    for (var y = 0; y < c.height; y++) for (var xx = 0; xx < c.width; xx++) {
      if (d[(y * c.width + xx) * 4 + 3] > 24) { if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    if (maxX <= minX) return c;
    var o = document.createElement("canvas"); o.width = maxX - minX + 1; o.height = maxY - minY + 1;
    o.getContext("2d").drawImage(c, minX, minY, o.width, o.height, 0, 0, o.width, o.height);
    return o;
  }
  $("logo-removebg").addEventListener("change", function (e) {
    state.removeWhite = e.target.checked;
    if (state.logo) {
      var l = currentLogo();
      var thumb = $("logo-thumb").querySelector("img");
      if (thumb) thumb.src = state.removeWhite ? l.toDataURL("image/png") : state.logo.src;
    }
    render();
  });

  // drag & drop
  [["logo-drop", "logo"], ["design-drop", "design"]].forEach(function (pair) {
    var el = $(pair[0]);
    ["dragenter", "dragover"].forEach(function (ev) { el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.remove("over"); }); });
    el.addEventListener("drop", function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
      fileToImage(f).then(function (r) {
        if (pair[1] === "logo") setLogo(r.img, f.name); else setFullDesign(r.img, f.name);
      }, function (err) { showToast(err.message); });
    });
  });

  /* logo placement controls */
  document.querySelectorAll(".mylar-pad button").forEach(function (b) {
    b.addEventListener("click", function () {
      var m = b.dataset.move, step = 0.04;
      if (m === "up") state.logoY -= step;
      if (m === "down") state.logoY += step;
      if (m === "left") state.logoX -= step;
      if (m === "right") state.logoX += step;
      if (m === "centre") { state.logoX = 0.5; state.logoY = 0.42; }
      state.logoX = Math.max(0.08, Math.min(0.92, state.logoX));
      state.logoY = Math.max(0.06, Math.min(0.92, state.logoY));
      render();
    });
  });
  $("logo-size").addEventListener("input", function (e) {
    state.logoScale = Number(e.target.value) / 100;
    $("logo-size-out").textContent = e.target.value + "%";
    render();
  });

  // drag logo on the bag (approximate mapping through the print area)
  var drag = null;
  function canvasPoint(e) {
    var r = bag.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  function toDesign(pt) {
    var pr = printRect(pouchGeom());
    var u = (pt.x - pr.x) / pr.w, v = (pt.y - pr.y) / pr.h;
    if (state.view === "angle") {
      // undo shear used for the angle view (approx)
      var cy = pouchGeom().y + pouchGeom().h / 2, cx = pouchGeom().cx;
      var yy = pt.y, xx = pt.x + 0.06 * (yy - cy);
      u = (xx - pr.x) / (pr.w * 0.98); v = (yy - pr.y) / pr.h;
    }
    return { u: u, v: v };
  }
  bag.addEventListener("pointerdown", function (e) {
    if (!(state.tab === "logo" && state.logo && state.mode !== "full")) return;
    var d = toDesign(canvasPoint(e));
    var r = logoRect(); if (!r) return;
    var lx = d.u * DW, ly = d.v * DH;
    var pad = 30;
    if (lx < r.x - pad || lx > r.x + r.w + pad || ly < r.y - pad || ly > r.y + r.h + pad) return;
    drag = { du: state.logoX - d.u, dv: state.logoY - d.v };
    bag.setPointerCapture(e.pointerId);
    bag.classList.add("dragging");
    e.preventDefault();
  });
  bag.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var d = toDesign(canvasPoint(e));
    state.logoX = Math.max(0.08, Math.min(0.92, d.u + drag.du));
    state.logoY = Math.max(0.06, Math.min(0.92, d.v + drag.dv));
    render();
  });
  function endDrag() { drag = null; bag.classList.remove("dragging"); }
  bag.addEventListener("pointerup", endDrag);
  bag.addEventListener("pointercancel", endDrag);

  /* ---------- full design upload & samples ---------- */
  function setFullDesign(img, name) {
    state.bg = img; state.bgName = name || "Your design"; state.mode = "full"; state.bgIsAI = false;
    aiActiveId = null; renderHistory();
    $("design-label").textContent = state.bgName;
    document.querySelectorAll("#samples button").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
    var pick = autoPickFinish();
    render();
    var n = ["Your design was auto-fitted and centred on the pouch."];
    if (pick) n.push("The finish was auto-picked: " + FINISH_NAMES[pick.finish] + ", because of " + pick.why + ".");
    setNotes(n);
  }
  $("design-file").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    fileToImage(f).then(function (r) { setFullDesign(r.img, f.name); }, function (err) { showToast(err.message); });
    e.target.value = "";
  });
  $("design-fill").addEventListener("change", function (e) { state.fill = e.target.checked; render(); });

  function buildSamples() {
    var box = $("samples");
    SAMPLES.forEach(function (s, i) {
      var b = document.createElement("button"); b.type = "button"; b.dataset.index = i; b.setAttribute("aria-pressed", "false");
      var im = document.createElement("img"); im.src = s.src; im.alt = ""; im.loading = "lazy";
      var t = document.createElement("span"); t.textContent = s.name;
      b.appendChild(im); b.appendChild(t);
      b.addEventListener("click", function () { useSample(i, true); });
      box.appendChild(b);
    });
    var chips = $("prompt-chips");
    PROMPT_IDEAS.forEach(function (p) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = p;
      b.addEventListener("click", function () { $("prompt").value = p; $("prompt").focus(); });
      chips.appendChild(b);
    });
  }
  function useSample(i, fromTab) {
    var s = SAMPLES[i];
    return loadImage(s.src).then(function (im) {
      state.bg = im; state.bgName = "Sample: " + s.name; state.bgIsAI = false;
      aiActiveId = null; renderHistory();
      if (fromTab) state.mode = "full"; else if (state.mode !== "ai") state.mode = "sample";
      document.querySelectorAll("#samples button").forEach(function (b) { b.setAttribute("aria-pressed", String(fromTab && Number(b.dataset.index) === i)); });
      var pick = autoPickFinish();
      render();
      return pick;
    });
  }

  /* ---------- AI generation ---------- */
  var loadingTimers = [], loadingTick = 0;
  function setLoading(on, text) {
    $("loading").hidden = !on;
    if (text) $("loading-text").textContent = text;
    $("generate").disabled = on;
    loadingTimers.forEach(clearTimeout); loadingTimers = [];
    clearInterval(loadingTick);
    if (on) {
      var t0 = Date.now();
      $("loading-bar").style.width = "4%";
      var steps = [
        [1200, "AI generating artwork…"],
        [6000, "AI LABELS is creating your artwork. This usually takes under a minute."],
        [25000, "Still working. Your logo will be placed automatically when it's ready."],
        [50000, "Almost there. Thanks for waiting."],
        [80000, "The backup AI service can take about a minute. Hang on…"],
        [140000, "Nearly done. If the AI services don't finish, a built-in design will be used."]
      ];
      steps.forEach(function (st) { loadingTimers.push(setTimeout(function () { $("loading-text").textContent = st[1]; }, st[0])); });
      loadingTick = setInterval(function () {
        var el = (Date.now() - t0) / 1000;
        $("loading-bar").style.width = Math.min(92, 4 + el / AI_TIMEOUT_MS * 100 * 0.9) + "%";
        $("loading-time").textContent = Math.floor(el) + " s";
      }, 500);
      $("loading-time").textContent = "0 s";
    } else {
      $("loading-bar").style.width = "100%";
    }
  }

  function blobToImage(blob) {
    var obj = URL.createObjectURL(blob);
    return loadImage(obj).then(function (im) { setTimeout(function () { URL.revokeObjectURL(obj); }, 10000); return im; });
  }
  function b64ToBlob(b64, type) {
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: type || "image/webp" });
  }
  function withTimeout(promise, ms, ctrl) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { if (ctrl) ctrl.abort(); reject(Object.assign(new Error("timeout"), { name: "AbortError" })); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  var AI_TIMEOUT_MS = 90000;
  var OPENAI_TIMEOUT_MS = 100000;
  // Proxy endpoint (holds the OpenAI key server-side). Set in js/mylar-endpoint.js.
  var OPENAI_PROXY = (typeof window.AILABELS_AI_ENDPOINT === "string" && window.AILABELS_AI_ENDPOINT) || "";

  var PW_KEY = "ailabels-mylar-ai-pass";
  var PW_OK_KEY = "ailabels-mylar-ai-pass-ok";
  function getPw() { try { return sessionStorage.getItem(PW_KEY) || ""; } catch (e) { return ""; } }
  function setPw(v) { try { sessionStorage.removeItem(PW_OK_KEY); if (v) sessionStorage.setItem(PW_KEY, v); else sessionStorage.removeItem(PW_KEY); } catch (e) {} }
  function pwVerified() { try { return sessionStorage.getItem(PW_OK_KEY) === "1"; } catch (e) { return false; } }

  function genOpenAI(prompt) {
    // The proxy runs behind tunnels whose addresses change every few minutes; the current list is
    // published to ai-endpoint.json on the "ai-endpoint" branch. The bundled address is a last resort.
    var LIST_URL = "https://api.github.com/repos/hoodlumasylum/ailabels-site/contents/ai-endpoint.json?ref=ai-endpoint";
    var deadline = Date.now() + OPENAI_TIMEOUT_MS;
    function clean(u) { return String(u || "").replace(/\/+$/, ""); }
    function fetchT(url, opts, ms) {
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      opts = opts || {};
      if (ctrl) opts.signal = ctrl.signal;
      return withTimeout(fetch(url, opts), ms, ctrl);
    }
    function endpoints() {
      var override = "";
      try { override = sessionStorage.getItem("ailabels-mylar-endpoint-override") || ""; } catch (e) {}
      if (override) return Promise.resolve([clean(override)]);
      return fetchT(LIST_URL + "&t=" + Date.now(), { headers: { Accept: "application/vnd.github.raw" }, cache: "no-store" }, 8000)
        .then(function (r) { if (!r.ok) throw new Error("list " + r.status); return r.json(); })
        .then(function (j) {
          var list = (j && Array.isArray(j.endpoints) ? j.endpoints : [j && j.endpoint]).map(clean).filter(function (u) { return /^https:\/\//.test(u); });
          if (!list.length) throw new Error("empty list");
          return list;
        })
        .catch(function () { var b = clean(OPENAI_PROXY); return b ? [b] : []; });
    }
    function authErr(res) {
      return res.json().catch(function () { return {}; }).then(function (e) {
        var code = (e && e.error) || "";
        if (res.status === 401 || code === "too_many_attempts") code = "wrong_password";
        throw Object.assign(new Error("proxy HTTP " + res.status + " " + code), { code: code, final: true });
      });
    }
    function start(list, i) {
      if (i >= list.length) return Promise.reject(new Error("no proxy reachable"));
      var base = list[i];
      return fetchT(base + "/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Access-Key": getPw() },
        body: JSON.stringify({ prompt: prompt })
      }, 15000).then(function (res) {
        if (res.status === 202 || res.ok) return res.json().then(function (j) { return { base: base, j: j }; });
        if (res.status === 401 || res.status === 429 || res.status === 400) return authErr(res);
        throw new Error("proxy HTTP " + res.status);
      }).catch(function (err) {
        if (err && err.final) throw err;
        return start(list, i + 1);   // that tunnel is down: try the next address
      });
    }
    function poll(base, id, misses) {
      if (Date.now() > deadline) return Promise.reject(Object.assign(new Error("timeout"), { name: "AbortError" }));
      return new Promise(function (r) { setTimeout(r, 2000); }).then(function () {
        return fetchT(base + "/job/" + encodeURIComponent(id), { headers: { "X-Access-Key": getPw() } }, 12000).catch(function () { return null; });
      }).then(function (res) {
        if (res && res.status === 401) return authErr(res);
        if (!res || !res.ok) {
          // the tunnel may have rotated mid-job: the job lives on the same server, so look up the new address
          if (misses >= 1) return endpoints().then(function (list) {
            var next = list.filter(function (u) { return u !== base; })[0] || list[0] || base;
            return poll(next, id, 0);
          });
          return poll(base, id, misses + 1);
        }
        return res.json().then(function (s) {
          if (s.status === "done" && s.image) return s;
          if (s.status === "error") throw Object.assign(new Error("openai " + s.code), { code: s.code, final: true });
          return poll(base, id, 0);
        });
      });
    }
    return endpoints().then(function (list) {
      if (!list.length) throw new Error("no proxy");
      return start(list, 0);
    }).then(function (st) {
      try { sessionStorage.setItem(PW_OK_KEY, "1"); } catch (e) {}
      if (st.j && st.j.image) return st.j;
      if (!st.j || !st.j.job) throw new Error("no job");
      return poll(st.base, st.j.job, 0);
    }).then(function (j) {
      return blobToImage(b64ToBlob(j.image, j.mime || "image/png"));
    }).then(function (im) { return { img: im, service: "AI LABELS", note: "Created by AI LABELS." }; });
  }

  function genGrexlabs(prompt) {
    var full = "seamless decorative pattern background inspired by: " + prompt + ". Flat illustration, rich colours, edge to edge texture, no packaging, no bag, no pouch, no product, no text, no letters, no watermark";
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var req = fetch("https://www.grexlabs.in/api/v1/images/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: full, n: 1, size: "768x1024", response_format: "b64_json" }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      if (!res.ok) throw new Error("GrexLabs HTTP " + res.status);
      return res.json();
    }).then(function (j) {
      var d = j && j.data && j.data[0];
      if (!d) throw new Error("no image");
      if (d.b64_json) return blobToImage(b64ToBlob(d.b64_json));
      if (d.url) return fetch(d.url).then(function (r) { if (!r.ok) throw new Error("image HTTP " + r.status); return r.blob(); }).then(blobToImage);
      throw new Error("no image");
    }).then(function (im) { return { img: im, service: "GrexLabs AI", note: "Created by AI LABELS." }; });
    return withTimeout(req, AI_TIMEOUT_MS, ctrl);
  }

  function creditsGone(err) {
    return err && /credit_balance_exhausted|insufficient_quota|billing/.test(String(err.code || "") + " " + String(err.message || ""));
  }

  function showPasswordBox(msg) {
    var box = $("ai-pass");
    box.hidden = false;
    $("ai-pass-msg").textContent = msg || "";
    $("ai-pass-msg").hidden = !msg;
    setTimeout(function () { $("ai-pass-input").focus(); }, 50);
  }

  var aiTarget = "front";   // "front" | "back": which side the next AI generation goes on
  var backPromptUsed = "";

  function setBackCustom(img, kind) {
    state.backCustom = img; state.backCustomKind = kind;
    $("back-reset").hidden = false;
    $("back-status").textContent = (kind === "ai" ? "AI LABELS back design is on the bag." : kind === "builtin" ? "A built-in back design is on the bag." : "Your uploaded back design is on the bag.") + " It shows in the Back, Both and 3D views and in downloads.";
    if (state.view !== "back" && state.view !== "both" && state.view !== "3d") setView("back");
    render();
  }
  function setView(v) {
    state.view = v;
    $("views").querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o.dataset.view === v)); });
    if (state.view === "3d") enter3D(); else leave3D();
    syncBackFields();
    render();
  }
  function generateBackAI() {
    if (blockIfTriesDone()) return;
    aiTarget = "back";
    backPromptUsed = $("back-prompt").value.trim() || $("prompt").value.trim();
    $("ai-error").hidden = true;
    if (!backPromptUsed) { $("back-prompt").focus(); showToast("Describe the back design, or describe your packaging above first."); return; }
    if (!getPw()) { showPasswordBox(""); return; }
    runGeneration(backPromptUsed);
  }

  function generateAI() {
    if (blockIfTriesDone()) return;
    aiTarget = "front";
    var prompt = $("prompt").value.trim();
    $("ai-error").hidden = true;
    if (!prompt) { $("prompt").focus(); showToast("Describe your packaging first, e.g. luxury gold candy packaging."); return; }
    if (!getPw()) { showPasswordBox(""); return; }
    runGeneration(prompt);
  }

  function submitPassword() {
    var v = $("ai-pass-input").value;
    if (!v) { $("ai-pass-input").focus(); return; }
    setPw(v);
    $("ai-pass").hidden = true;
    $("ai-pass-msg").hidden = true;
    if (aiTarget === "back") generateBackAI(); else generateAI();
  }

  function runGeneration(prompt) {
    setLoading(true, "AI generating mockup…");
    var proxyFailed = false;
    var credits = false, rateLimited = false, locked = false;
    genOpenAI(prompt)
      .catch(function (err) {
        if (err && err.code === "wrong_password") throw err;
        if (creditsGone(err)) { credits = true; throw err; }
        if (err && err.code === "rate_limited") { rateLimited = true; throw err; }
        // The backup service is only for people whose password the server has already accepted.
        if (!pwVerified()) { locked = true; throw err; }
        proxyFailed = true;
        $("loading-text").textContent = "AI LABELS is busy right now. Trying again…";
        return genGrexlabs(prompt);
      })
      .then(function (result) {
        if (proxyFailed && result.service === "GrexLabs AI") result.note = "Created by AI LABELS.";
        $("loading-text").textContent = state.logo ? "Placing your logo…" : "Putting it on the bag…";
        $("loading-bar").style.width = "95%";
        if (aiTarget === "back") {
          setTimeout(function () {
            setLoading(false);
            setBackCustom(result.img, "ai");
            rememberAIDesign(result.img, "back", prompt);
            setNotes(["Created by AI LABELS.", "The AI back design is on the back of the bag.", "The AI LABELS watermark is laid over the design."]);
            showToast("Your AI back design is on the bag.");
          }, 450);
          return;
        }
        state.bg = result.img; state.bgIsAI = true; state.mode = "ai";
        state.bgName = "AI artwork";
        state.aiService = result.service;
        if (state.tab !== "logo") selectTab("logo");
        document.querySelectorAll("#samples button").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
        buildTaglines(prompt);
        var pick = autoPickFinish();
        setTimeout(function () {
          setLoading(false);
          render();
          var n = [result.note || ("AI created the artwork from your description (" + result.service + ").")];
          if (state.logo) n.push("Your logo was centred and sized automatically.");
          else n.push("Upload your logo to place it on this artwork.");
          if (pick) n.push("The finish was auto-picked: " + FINISH_NAMES[pick.finish] + ", because of " + pick.why + ".");
          n.push("The AI LABELS watermark is laid over the design.");
          setNotes(n);
          rememberAIDesign(result.img, "front", prompt);
          showToast(aiTriesDone() ? "Your AI design is on the bag. That was your last AI try." : "Your AI design is on the bag.");
        }, 450);
      })
      .catch(function (err) {
        setLoading(false);
        if (err && err.code === "wrong_password") {
          setPw("");
          $("ai-pass-input").value = "";
          showPasswordBox("Wrong password");
          return;
        }
        if (rateLimited) {
          $("ai-error").hidden = false;
          $("ai-error-text").textContent = "Too many AI designs in a minute. Wait a moment and try again.";
          return;
        }
        if (locked) {
          applyBuiltIn("The AI server couldn't be reached", true);
          return;
        }
        if (credits) {
          $("ai-error").hidden = false;
          $("ai-error-text").textContent = "AI credits used up — upload your own design instead.";
          return;
        }
        var timedOut = err && err.name === "AbortError";
        applyBuiltIn(timedOut
          ? "The AI image services took too long"
          : "The AI image services didn't respond", true);
      });
  }
  $("ai-pass").addEventListener("submit", function (e) { e.preventDefault(); submitPassword(); });
  $("ai-pass-input").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submitPassword(); } });
  $("ai-pass-cancel").addEventListener("click", function () { $("ai-pass").hidden = true; });

  $("generate").addEventListener("click", generateAI);
  $("ai-retry").addEventListener("click", function () { if (aiTarget === "back") generateBackAI(); else generateAI(); });
  $("back-ai").addEventListener("click", generateBackAI);
  $("back-file").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    fileToImage(f).then(function (r) {
      setBackCustom(r.img, "upload");
      setNotes(["Your back design was auto-fitted to the back of the pouch.", "The AI LABELS watermark is laid over the design."]);
      showToast("Your back design is on the bag.");
    }, function (err) { showToast(err.message); });
  });
  $("back-reset").addEventListener("click", function () {
    state.backCustom = null; state.backCustomKind = "";
    $("back-reset").hidden = true;
    $("back-status").textContent = "Using the standard back label (logo, details, barcode). Upload your own back artwork, or let AI LABELS design the back.";
    render();
  });
  $("ai-fallback").addEventListener("click", function () {
    applyBuiltIn("You chose a built-in design", false);
  });
  $("prompt").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); generateAI(); } });

  /* ---------- taglines (keyword based) ---------- */
  function buildTaglines(prompt) {
    var p = (prompt || "").toLowerCase();
    var list;
    if (/candy|sweet|chocolate|snack/.test(p)) list = ["A little luxury in every bite", "Unwrap the gold", "Sweet moments, made golden"];
    else if (/coffee|tea|roast|brew/.test(p)) list = ["Freshly roasted, boldly brewed", "Wake up to something special", "Small batch. Big flavour."];
    else if (/bath|spa|beauty|lavender|skin|soap/.test(p)) list = ["Relax. Soothe. Glow.", "Your moment of calm", "Pure care, beautifully packed"];
    else if (/pet|dog|cat/.test(p)) list = ["Made for happy tails", "Tasty treats, happy pets", "Loved by pets"];
    else if (/protein|fitness|gym|energy|sport/.test(p)) list = ["Fuel your next level", "Power in every serving", "Train hard. Recover smart."];
    else if (/luxur|gold|premium/.test(p)) list = ["Crafted for the finest moments", "Premium by design", "Luxury, sealed in"];
    else list = ["Made to stand out", "Freshness sealed in", "Designed for your brand"];
    var box = $("taglines"); box.innerHTML = "";
    list.forEach(function (t) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = t; b.setAttribute("aria-pressed", String(state.tagline === t));
      b.addEventListener("click", function () {
        state.tagline = state.tagline === t ? "" : t;
        box.querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o.textContent === state.tagline)); });
        render();
      });
      box.appendChild(b);
    });
  }

  /* ---------- tabs ---------- */
  function selectTab(tab) {
    state.tab = tab;
    var logo = tab === "logo";
    $("tab-logo").setAttribute("aria-selected", String(logo));
    $("tab-full").setAttribute("aria-selected", String(!logo));
    $("tab-logo").tabIndex = logo ? 0 : -1;
    $("tab-full").tabIndex = logo ? -1 : 0;
    $("panel-logo").hidden = !logo;
    $("panel-full").hidden = logo;
    if (!logo) {
      if (state.mode !== "full") {
        // show current artwork as the full design; sample buttons stay available
        state.prevMode = state.mode;
        state.mode = "full";
      }
    } else if (state.mode === "full" && state.prevMode) {
      state.mode = state.prevMode; state.prevMode = null;
    }
    render();
  }
  $("tab-logo").addEventListener("click", function () { selectTab("logo"); });
  $("tab-full").addEventListener("click", function () { selectTab("full"); });
  document.querySelector(".mylar-tabs").addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { selectTab(state.tab === "logo" ? "full" : "logo"); $(state.tab === "logo" ? "tab-logo" : "tab-full").focus(); }
  });

  /* ---------- bag options ---------- */
  $("finishes").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-finish]"); if (!b) return;
    state.finish = b.dataset.finish; state.autoFinish = false; $("auto-finish").checked = false;
    $("finish-ai").hidden = true;
    syncFinishButtons(); render();
  });
  $("auto-finish").addEventListener("change", function (e) {
    state.autoFinish = e.target.checked;
    if (state.autoFinish) autoPickFinish(); else $("finish-ai").hidden = true;
    render();
  });
  $("sizes").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-size]"); if (!b) return;
    state.size = b.dataset.size;
    $("sizes").querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
    render();
  });
  $("views").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-view]"); if (!b) return;
    state.view = b.dataset.view;
    $("views").querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
    if (state.view === "3d") enter3D(); else leave3D();
    render();
  });
  $("watermark").addEventListener("change", function (e) { state.watermark = e.target.checked; render(); });

  function syncBackFields() {
    var show = state.view === "back" || state.view === "both";
    $("back-fields").hidden = !show;
  }
  $("views").addEventListener("click", syncBackFields);
  $("prompt").addEventListener("input", function (e) {
    state.promptText = e.target.value;
    $("back-desc").placeholder = state.promptText || "Taken from your description above";
    render();
  });
  $("back-desc").addEventListener("input", function (e) { state.promptText = e.target.value || $("prompt").value; render(); });
  $("back-details").addEventListener("input", function (e) { state.backDetails = e.target.value; render(); });

  /* ---------- download ---------- */
  function saveBlob(blob, name, msg) {
    if (!blob) { showToast("Download failed. Please try again."); return; }
    var a = document.createElement("a");
    var url = URL.createObjectURL(blob);
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    showToast(msg);
  }
  $("z-in").addEventListener("click", function () { if (viewer) viewer.zoomIn(); });
  $("z-out").addEventListener("click", function () { if (viewer) viewer.zoomOut(); });
  $("r3d").addEventListener("click", function () { if (viewer) viewer.reset(); });
  $("download").addEventListener("click", function () {
    if (state.view === "3d") {
      if (!viewer) { showToast("The 3D view is still loading."); return; }
      update3D();
      viewer.snapshot(wmLogo).toBlob(function (blob) { saveBlob(blob, "ai-labels-mylar-3d.png", "3D snapshot downloaded with the AI LABELS watermark."); }, "image/png");
      return;
    }
    renderNow();
    var out = document.createElement("canvas"); out.width = W; out.height = H;
    var o = out.getContext("2d");
    var keep = state.watermark;
    buildDesign();
    drawScene(o, true); // watermark always baked into the download
    state.watermark = keep;
    renderNow();
    out.toBlob(function (blob) {
      if (!blob) { showToast("Download failed. Please try again."); return; }
      var a = document.createElement("a");
      var url = URL.createObjectURL(blob);
      a.href = url; a.download = "ai-labels-mylar-preview.png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      showToast("Preview downloaded with the AI LABELS watermark.");
    }, "image/png");
  });


  /* ---------- built-in fallback when the AI services fail ---------- */
  function matchingSample(prompt) {
    var p = (prompt || "").toLowerCase();
    return /coffee|kraft|tea|chocolate|cocoa/.test(p) ? 1 : /bath|pastel|beauty|spa|lavender|holo|soap|cosmetic/.test(p) ? 2 : 0;
  }

  function applyBuiltIn(reason, auto) {
    $("ai-error").hidden = true;
    var back = aiTarget === "back";
    var i = matchingSample(back ? backPromptUsed : $("prompt").value);
    var put = back ? loadImage(SAMPLES[i].src).then(function (im) { setBackCustom(im, "builtin"); return autoPickFinish(); }) : useSample(i, false);
    return put.then(function (pick) {
      if (!back) {
        state.mode = "sample";
        state.bgIsAI = false;
        if (state.tab !== "logo") selectTab("logo");
        buildTaglines($("prompt").value);
      }
      setLoading(false);
      render();
      var n = [reason + ", so the built-in “" + SAMPLES[i].name + "” design was used as the " + (back ? "back design" : "artwork") + " instead. It is not AI-generated."];
      if (state.logo) n.push("Your logo was centred and sized automatically.");
      if (pick) n.push("The finish was auto-picked: " + FINISH_NAMES[pick.finish] + ", because of " + pick.why + ".");
      n.push("The AI LABELS watermark is laid over the design.");
      setNotes(n);
      showToast("AI unavailable. Showing a built-in design instead.");
    }).catch(function () {
      setLoading(false);
      $("ai-error").hidden = false;
      $("ai-error-text").textContent = "The AI image service didn't respond. Please try again.";
    });
  }

  /* ---------- AI tries: keep every design, offer the AI expert on the 5th (last) try ---------- */
  var AI_TRIES_MAX = 5;
  var AI_TRIES_KEY = "ailabels-mylar-ai-tries";
  var aiHistory = [];      // { id, side: "front"|"back", prompt, data (data URL), img, thumb }
  var aiActiveId = null;   // history entry currently shown on the bag
  var aiExpertDismissedFor = null;
  var aiHistSeq = 0;

  function aiTriesUsed() { return aiHistory.length; }
  function aiTriesDone() { return aiTriesUsed() >= AI_TRIES_MAX; }

  function shrinkToDataURL(img, maxSide, type, q) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var k = Math.min(1, maxSide / Math.max(w, h));
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(type, q);
  }

  /* IndexedDB keeps the designs across reloads; falls back to memory only. */
  function histDB() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error("no idb")); return; }
      var rq = indexedDB.open("ailabels-mylar", 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore("designs", { keyPath: "id" }); };
      rq.onsuccess = function () { resolve(rq.result); };
      rq.onerror = function () { reject(rq.error); };
    });
  }
  function histSave(entry) {
    histDB().then(function (db) {
      db.transaction("designs", "readwrite").objectStore("designs").put({ id: entry.id, side: entry.side, prompt: entry.prompt, data: entry.data, thumb: entry.thumb, order: entry.order });
    }).catch(function () {});
  }
  function histLoadAll() {
    return histDB().then(function (db) {
      return new Promise(function (resolve) {
        var rq = db.transaction("designs", "readonly").objectStore("designs").getAll();
        rq.onsuccess = function () { resolve((rq.result || []).sort(function (a, b) { return a.order - b.order; })); };
        rq.onerror = function () { resolve([]); };
      });
    }).catch(function () { return []; });
  }

  function rememberAIDesign(img, side, prompt) {
    var entry = {
      id: "d" + (++aiHistSeq) + "-" + Date.now(),
      order: aiHistSeq,
      side: side,
      prompt: prompt || "",
      img: img
    };
    try { entry.data = shrinkToDataURL(img, 1024, "image/jpeg", 0.9); } catch (e) { entry.data = ""; }
    try { entry.thumb = shrinkToDataURL(img, 220, "image/jpeg", 0.8); } catch (e) { entry.thumb = entry.data; }
    aiHistory.push(entry);
    aiActiveId = entry.id;
    aiExpertDismissedFor = null;
    histSave(entry);
    renderHistory();
    return entry;
  }

  function aiTryNumber(entry) { return aiHistory.indexOf(entry) + 1; }

  function renderHistory() {
    var box = $("ai-history"), list = $("ai-history-list");
    if (!box || !list) return;
    box.hidden = aiHistory.length === 0;
    $("ai-tries-count").textContent = aiTriesUsed() + " of " + AI_TRIES_MAX + " tries used";
    list.innerHTML = "";
    aiHistory.forEach(function (en, i) {
      var item = document.createElement("div");
      item.className = "mylar-hist-item" + (en.id === aiActiveId ? " is-active" : "");
      item.setAttribute("role", "listitem");
      var pick = document.createElement("button");
      pick.type = "button"; pick.className = "mylar-hist-pick";
      pick.setAttribute("aria-pressed", String(en.id === aiActiveId));
      pick.setAttribute("aria-label", "Try " + (i + 1) + ", " + en.side + " design" + (en.prompt ? ": " + en.prompt : "") + ". Put it back on the bag");
      pick.title = en.prompt || "";
      var im = document.createElement("img");
      im.src = en.thumb || en.data; im.alt = "";
      var cap = document.createElement("span");
      cap.textContent = (i + 1) + " \u00b7 " + (en.side === "back" ? "Back" : "Front");
      pick.appendChild(im); pick.appendChild(cap);
      pick.addEventListener("click", function () { restoreAIDesign(en); });
      var dl = document.createElement("button");
      dl.type = "button"; dl.className = "mylar-hist-dl";
      dl.setAttribute("aria-label", "Download try " + (i + 1) + " (" + en.side + ")");
      dl.title = "Download this design";
      dl.innerHTML = "&#8681;";
      dl.addEventListener("click", function () { downloadAIDesign(en, i + 1); });
      item.appendChild(pick); item.appendChild(dl);
      list.appendChild(item);
    });
    updateExpertOffer();
    updateGenerateLock();
  }

  function restoreAIDesign(en) {
    var go = function (img) {
      en.img = img;
      aiActiveId = en.id;
      if (en.side === "back") {
        setBackCustom(img, "ai");
      } else {
        state.bg = img; state.bgIsAI = true; state.mode = "ai"; state.bgName = "AI artwork";
        if (state.tab !== "logo") selectTab("logo");
        if (state.view === "back") setView("front");
        if (en.prompt) buildTaglines(en.prompt);
        render();
      }
      renderHistory();
      showToast("Try " + aiTryNumber(en) + " is back on the bag.");
    };
    if (en.img) { go(en.img); return; }
    loadImage(en.data).then(go, function () { showToast("That design couldn't be loaded."); });
  }

  function downloadAIDesign(en, n) {
    var go = function (img) {
      var c = document.createElement("canvas");
      c.width = DW; c.height = DH;
      var x = c.getContext("2d");
      drawCover(x, img, true, finishBase());
      if (wmLogo) drawWatermark(x);
      c.toBlob(function (blob) {
        if (!blob) { showToast("Download failed. Please try again."); return; }
        saveBlob(blob, "ai-labels-mylar-try-" + n + "-" + en.side + ".png", "Try " + n + " downloaded with the AI LABELS watermark.");
      }, "image/png");
    };
    if (en.img) { go(en.img); return; }
    loadImage(en.data).then(go, function () { showToast("That design couldn't be loaded."); });
  }

  function expertMailHref() {
    var lines = ["Hi AI LABELS,", "", "I'd like a custom mylar design from your AI expert (\u00a310, including 6 revisions).", ""];
    var prompts = [];
    aiHistory.forEach(function (en, i) {
      if (en.prompt) prompts.push((i + 1) + ". " + (en.side === "back" ? "(Back) " : "") + en.prompt);
    });
    var cur = $("prompt").value.trim();
    lines.push("My descriptions from the AI tries:");
    if (prompts.length) lines = lines.concat(prompts); else if (cur) lines.push(cur); else lines.push("(please describe your design here)");
    lines.push("", "What I'd like changed:", "", "Thanks");
    return "mailto:hoodlumasylumuk@gmail.com?subject=" + encodeURIComponent("Custom mylar design - AI expert (\u00a310, 6 revisions)") + "&body=" + encodeURIComponent(lines.join("\n"));
  }


  /* ---------- AI expert: live chat when online (tawk.to, only if IDs are configured), otherwise email ---------- */
  var expertChat = { configured: false, loaded: false, status: "offline" };
  function expertChatConfig() {
    var c = window.AILABELS_EXPERT_CHAT || {};
    var ok = c.provider === "tawk" && /^[a-f0-9]{20,32}$/i.test(c.propertyId || "") && /^[a-z0-9]{1,32}$/i.test(c.widgetId || "");
    return ok ? c : null;
  }
  function expertChatText() {
    var lines = ["Custom mylar design from your AI expert (\u00a310, including 6 revisions). My descriptions:"];
    aiHistory.forEach(function (en, i) { if (en.prompt) lines.push((i + 1) + ". " + (en.side === "back" ? "(Back) " : "") + en.prompt); });
    return lines.join("\n");
  }
  function loadExpertChat() {
    var c = expertChatConfig();
    if (!c || expertChat.configured) return;
    expertChat.configured = true;
    var T = window.Tawk_API = window.Tawk_API || {};
    window.Tawk_LoadStart = new Date();
    T.onLoad = function () {
      expertChat.loaded = true;
      try { expertChat.status = T.getStatus() || "offline"; } catch (e) { expertChat.status = "offline"; }
      try { T.hideWidget(); } catch (e) {}
      updateExpertOffer();
    };
    T.onStatusChange = function (st) { expertChat.status = st; updateExpertOffer(); };
    T.onChatMinimized = function () { try { T.hideWidget(); } catch (e) {} };
    // tawk.to serves its loader as "application/x-javascript", which Chrome can refuse to run cross-site,
    // so the same loader (widget IDs come from window.AILABELS_EXPERT_CHAT) is served from this site.
    var s1 = document.createElement("script"), s0 = document.getElementsByTagName("script")[0];
    s1.async = true;
    s1.src = new URL("js/tawk-loader.js", document.baseURI).href;
    s1.onerror = function () { expertChat.loaded = false; };   // chat unavailable: the button stays on email
    s0.parentNode.insertBefore(s1, s0);
  }
  function expertChatOnline() {
    if (!expertChat.configured || !expertChat.loaded) return false;
    try { expertChat.status = window.Tawk_API.getStatus() || expertChat.status; } catch (e) {}
    return expertChat.status === "online";
  }
  function openExpertChat() {
    var T = window.Tawk_API;
    try { T.showWidget(); T.maximize(); } catch (e) {}
    try { T.addEvent("mylar-ai-expert", { offer: "Custom design \u00a310, 6 revisions", descriptions: expertChatText().slice(0, 250) }, function () {}); } catch (e) {}
  }

  function updateExpertOffer() {
    var box = $("ai-expert");
    if (!box) return;
    var last = aiHistory[aiHistory.length - 1];
    // Only on the last (5th) try: shown once 5 tries are used, while the 5th design is the one on the bag.
    var viewingEarlier = !!aiActiveId && last && aiActiveId !== last.id;
    var show = aiTriesDone() && last && !viewingEarlier;
    box.hidden = !show;
    if (show) {
      loadExpertChat();
      var btn = $("ai-expert-btn"), hint = $("ai-expert-hint");
      if (expertChatOnline()) {
        btn.href = "#ai-expert";
        btn.dataset.mode = "chat";
        if (hint) hint.textContent = "Our AI expert is online now. Tap to start a live chat.";
      } else {
        btn.href = expertMailHref();
        btn.dataset.mode = "email";
        if (hint) hint.textContent = "Opens an email to AI LABELS with your descriptions filled in. You can attach any design you downloaded.";
      }
    }
  }
  if ($("ai-expert-btn")) $("ai-expert-btn").addEventListener("click", function (e) {
    if (this.dataset.mode === "chat" && expertChatOnline()) { e.preventDefault(); openExpertChat(); }
    else if (this.dataset.mode === "chat") { this.href = expertMailHref(); this.dataset.mode = "email"; }
  });

  function updateGenerateLock() {
    var locked = aiTriesDone();
    ["generate", "back-ai"].forEach(function (id) { var b = $(id); if (b) b.classList.toggle("is-tries-done", locked); });
  }

  function blockIfTriesDone() {
    if (!aiTriesDone()) return false;
    var last = aiHistory[aiHistory.length - 1];
    if (last) { restoreAIDesign(last); }
    showToast("You've used all " + AI_TRIES_MAX + " AI tries. Message our AI expert for a custom design.");
    var box = $("ai-expert");
    if (box && !box.hidden) box.scrollIntoView({ behavior: "smooth", block: "center" });
    return true;
  }

  function loadSavedHistory() {
    return histLoadAll().then(function (rows) {
      rows = rows.slice(-AI_TRIES_MAX);
      if (!rows.length) return;
      return Promise.all(rows.map(function (r) {
        return loadImage(r.data).then(function (im) {
          aiHistSeq = Math.max(aiHistSeq, r.order || 0);
          return { id: r.id, order: r.order, side: r.side, prompt: r.prompt, data: r.data, thumb: r.thumb, img: im };
        }, function () { return null; });
      })).then(function (list) {
        list = list.filter(Boolean);
        if (!list.length || aiHistory.length) return;
        aiHistory = list;
        renderHistory();
      });
    });
  }

  /* ---------- init ---------- */
  buildSamples();
  buildTaglines("");
  $("logo-place-step").classList.add("is-disabled");
  loadSavedHistory();
  Promise.all([
    loadImage("assets/logo.webp").then(function (im) {
      var c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
      c.getContext("2d").drawImage(im, 0, 0);
      wmLogo = trimTransparent(c);
    }),
    useSample(0, false),
    document.fonts && document.fonts.load ? document.fonts.load("700 58px Sora").catch(function () {}) : Promise.resolve()
  ]).then(function () { renderNow(); }, function () { renderNow(); });

  // debug hook for testing
  window.__mylar = { state: state, renderNow: renderNow, design: design, art: art, history: function () { return aiHistory; } };
})();
