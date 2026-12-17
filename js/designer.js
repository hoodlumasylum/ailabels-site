(function () {
  var root = document.getElementById("designer");
  if (!root) return;

  var PATTERNS = (
    "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 " +
    "221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 " +
    "221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 " +
    "212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 " +
    "231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 " +
    "231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 " +
    "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 " +
    "112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
    "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 " +
    "214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 " +
    "114131 311141 411131 211412 211214 211232 2331112"
  ).split(" ");

  var SIZES = {
    small: [50, 30],
    medium: [80, 48],
    large: [110, 64]
  };

  var LOOKS = [
    { name: "Studio white", colour: "#f6f3ee", shape: "rounded", material: "paper", finish: "gloss", code: "qr", tag: "Smart label printing" },
    { name: "Midnight violet", colour: "#2a1454", shape: "rounded", material: "vinyl", finish: "gloss", code: "qr", tag: "Printed after dark" },
    { name: "Signal cyan", colour: "#12343f", shape: "rect", material: "vinyl", finish: "gloss", code: "barcode", tag: "Scan and go" },
    { name: "Foil gold", colour: "#1b1408", shape: "rounded", material: "metallic", finish: "gloss", code: "qr", tag: "A finish with weight" },
    { name: "Sticker pop", colour: "#ff4fa3", shape: "circle", material: "vinyl", finish: "gloss", code: "qr", tag: "Stick it" },
    { name: "Soft kraft", colour: "#c4a574", shape: "rect", material: "paper", finish: "matte", code: "barcode", tag: "Packed by hand" }
  ];

  var PRODUCTS = {
    labels: { shape: "rounded", code: "qr", material: "paper", finish: "gloss", text: "YOUR BRAND", tag: "Custom labels", size: "medium" },
    stickers: { shape: "circle", code: "qr", material: "vinyl", finish: "gloss", text: "HELLO", tag: "Die-cut sticker", size: "small" },
    barcodes: { shape: "rect", code: "barcode", material: "paper", finish: "matte", text: "YOUR BRAND", tag: "Retail barcode", size: "medium" },
    qr: { shape: "rounded", code: "qr", material: "vinyl", finish: "gloss", text: "SCAN ME", tag: "Point. Open. Buy.", size: "medium" },
    packaging: { shape: "rect", code: "qr", material: "paper", finish: "matte", text: "AI LABELS", tag: "Packed with care", size: "large" },
    brand: { shape: "rounded", code: "qr", material: "metallic", finish: "soft", text: "AI LABELS", tag: "The name, on the work", size: "medium" }
  };

  var INITIAL = {
    text: "AI LABELS",
    tag: "Smart label printing",
    colour: "#f6f3ee",
    shape: "rounded",
    material: "paper",
    finish: "gloss",
    code: "qr",
    size: "medium",
    width: 80,
    height: 48,
    cmyk: true,
    quantity: "100"
  };

  var state = Object.assign({}, INITIAL);
  var lookIndex = 0;

  var params = new URLSearchParams(location.search);
  var productKey = params.get("product") || "";
  if (productKey === "qr-labels") productKey = "qr";
  if (productKey === "brand-labels") productKey = "brand";
  if (PRODUCTS[productKey]) {
    Object.assign(state, PRODUCTS[productKey]);
    var preset = SIZES[state.size] || SIZES.medium;
    state.width = preset[0];
    state.height = preset[1];
  }

  var brandInput = document.getElementById("brand-text");
  var tagInput = document.getElementById("tag-text");
  var colourPick = document.getElementById("colour-pick");
  var widthInput = document.getElementById("width");
  var heightInput = document.getElementById("height");
  var cmykToggle = document.getElementById("cmyk-toggle");
  var quantity = document.getElementById("quantity");
  var label = document.getElementById("label");
  var stagePad = document.getElementById("stage-pad");

  function srgb(channel) {
    var c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function inkFor(hex) {
    var h = String(hex || "").replace("#", "");
    if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(h, 16);
    if (!isFinite(n)) return "#16131f";
    var r = (n >> 16) & 255;
    var g = (n >> 8) & 255;
    var b = n & 255;
    var L = 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
    return L > 0.42 ? "#16131f" : "#f7f8ff";
  }

  function setPressed(group, value) {
    root.querySelectorAll('[data-group="' + group + '"]').forEach(function (button) {
      button.setAttribute("aria-pressed", button.getAttribute("data-value") === String(value) ? "true" : "false");
    });
  }

  function sizeKey(width, height) {
    if (width === 50 && height === 30) return "small";
    if (width === 80 && height === 48) return "medium";
    if (width === 110 && height === 64) return "large";
    return "custom";
  }

  function qrSvg(text) {
    try {
      if (typeof qrcode === "undefined") throw new Error("no qr");
      qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
      var qr = qrcode(0, "M");
      qr.addData(String(text || "AI LABELS").slice(0, 80));
      qr.make();
      var n = qr.getModuleCount();
      var parts = [];
      for (var r = 0; r < n; r += 1) {
        for (var c = 0; c < n; c += 1) {
          if (qr.isDark(r, c)) parts.push('<rect x="' + c + '" y="' + r + '" width="1" height="1"/>');
        }
      }
      return '<svg viewBox="0 0 ' + n + " " + n + '" role="img" aria-label="QR code">' + parts.join("") + "</svg>";
    } catch (err) {
      return '<svg viewBox="0 0 21 21" aria-hidden="true"><rect width="21" height="21" fill="#fff"/><path fill="#111" d="M0 0h7v7H0zM2 2h3v3H2zM14 0h7v7h-7zM16 2h3v3h-3zM0 14h7v7H0zM2 16h3v3H2zM9 0h2v2H9zM9 4h1v3H9zM11 9h2v2h-2zM4 9h3v1H4zM14 9h3v2h-3zM18 10h3v2h-3zM9 14h2v3H9zM12 16h2v2h-2zM16 14h2v3h-2zM14 18h3v3h-3z"/></svg>';
    }
  }

  function barcodeWidths(text) {
    var clean = String(text || "").replace(/[^\x20-\x7e]/g, "").slice(0, 20) || "LABEL";
    var values = [104];
    for (var i = 0; i < clean.length; i += 1) values.push(clean.charCodeAt(i) - 32);
    var sum = values[0];
    for (var j = 1; j < values.length; j += 1) sum += values[j] * j;
    values.push(sum % 103);
    values.push(106);
    return values.map(function (value) { return PATTERNS[value]; }).join("");
  }

  function barcodeSvg(text) {
    var widths = barcodeWidths(text);
    var x = 0;
    var black = true;
    var rects = [];
    for (var i = 0; i < widths.length; i += 1) {
      var w = Number(widths.charAt(i));
      if (black) rects.push('<rect x="' + x + '" y="0" width="' + w + '" height="100"/>');
      x += w;
      black = !black;
    }
    return '<svg viewBox="0 0 ' + x + ' 100" preserveAspectRatio="none" role="img" aria-label="Barcode">' + rects.join("") + "</svg>";
  }

  function drawCode(target, text, mode) {
    var payload = mode === "barcode" ? text : (text + (state.tag ? " — " + state.tag : ""));
    target.innerHTML = mode === "barcode" ? barcodeSvg(text) : qrSvg(payload);
    target.classList.toggle("is-barcode", mode === "barcode");
  }

  function previewSize() {
    var mobile = window.innerWidth < 760;
    var maxW = Math.min(mobile ? 300 : 460, window.innerWidth - (mobile ? 72 : 120));
    var maxH = mobile ? 168 : 300;
    var w = state.width;
    var h = state.shape === "circle" ? state.width : state.height;
    var scale = Math.min(maxW / w, maxH / h);
    return { width: Math.max(96, Math.round(w * scale)), height: Math.max(96, Math.round(h * scale)) };
  }

  function shapeName(shape) {
    if (shape === "circle") return "Circle";
    if (shape === "rect") return "Rectangle";
    return "Rounded";
  }

  function render() {
    if (state.shape === "circle") state.height = state.width;
    var box = previewSize();
    label.style.width = box.width + "px";
    label.style.height = box.height + "px";
    label.style.borderRadius = state.shape === "circle"
      ? "50%"
      : (state.shape === "rounded" ? Math.round(Math.min(box.width, box.height) * 0.16) + "px" : "4px");
    label.className = "label shape-" + state.shape + " mat-" + state.material + " finish-" + state.finish;

    var ink = state.material === "clear" ? "#f7fbff" : inkFor(state.colour);
    label.style.color = ink;
    if (state.material === "metallic") {
      label.style.background = "linear-gradient(128deg, rgba(255,255,255,.78), " + state.colour + " 30%, rgba(0,0,0,.38) 50%, " + state.colour + " 72%, rgba(255,255,255,.9))";
    } else if (state.material === "clear") {
      label.style.background = "rgba(255,255,255,.16)";
    } else {
      label.style.background = state.colour;
    }
    stagePad.classList.toggle("is-clear", state.material === "clear");

    var brand = state.text.trim() || "Your brand";
    var tag = state.tag.trim();
    document.getElementById("label-brand").textContent = brand;
    var tagEl = document.getElementById("label-tag");
    tagEl.textContent = tag;
    tagEl.hidden = !tag;
    document.getElementById("cmyk").hidden = !state.cmyk;

    var codeText = state.text.trim() || "AI LABELS";
    drawCode(document.getElementById("label-code"), codeText, state.code);

    var dims = state.shape === "circle"
      ? ("Ø " + state.width + " mm")
      : (state.width + " × " + state.height + " mm");
    var meta = dims + " · " + shapeName(state.shape) + " · " + state.material + " · " + state.finish + " · " + (state.code === "barcode" ? "Barcode" : "QR") + " · ×" + state.quantity;
    document.getElementById("stage-meta").textContent = meta;
    label.setAttribute("aria-label", "Label preview. " + brand + ". " + meta);

    setPressed("shape", state.shape);
    setPressed("material", state.material);
    setPressed("finish", state.finish);
    setPressed("code", state.code);
    setPressed("size", state.size);
    setPressed("colour", state.colour.toLowerCase());
    if (document.activeElement !== colourPick) colourPick.value = toInputColour(state.colour);
    if (document.activeElement !== widthInput) widthInput.value = String(state.width);
    if (document.activeElement !== heightInput) heightInput.value = String(state.height);
    document.getElementById("width-out").textContent = state.width + " mm";
    document.getElementById("height-out").textContent = (state.shape === "circle" ? state.width : state.height) + " mm";
    heightInput.disabled = state.shape === "circle";
    document.getElementById("height-row").hidden = state.shape === "circle";
    document.getElementById("height-note").hidden = state.shape !== "circle";
    cmykToggle.checked = state.cmyk;
    if (document.activeElement !== quantity) quantity.value = state.quantity;
    if (document.activeElement !== brandInput) brandInput.value = state.text;
    if (document.activeElement !== tagInput) tagInput.value = state.tag;
  }

  function toInputColour(hex) {
    var h = String(hex || "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(h)) return h;
    if (/^#[0-9a-fA-F]{3}$/.test(h)) {
      return "#" + h.slice(1).split("").map(function (c) { return c + c; }).join("");
    }
    return "#f6f3ee";
  }

  function syncFromInputs() {
    state.text = brandInput.value.slice(0, 32);
    state.tag = tagInput.value.slice(0, 48);
    state.cmyk = cmykToggle.checked;
    state.quantity = quantity.value;
    render();
  }

  root.addEventListener("click", function (event) {
    var button = event.target.closest("[data-group]");
    if (!button || !root.contains(button)) return;
    var group = button.getAttribute("data-group");
    var value = button.getAttribute("data-value");
    if (group === "size") {
      state.size = value;
      if (SIZES[value]) {
        state.width = SIZES[value][0];
        state.height = SIZES[value][1];
      }
    } else if (group === "colour") {
      state.colour = value;
    } else {
      state[group] = value;
    }
    render();
  });

  brandInput.addEventListener("input", syncFromInputs);
  tagInput.addEventListener("input", syncFromInputs);
  cmykToggle.addEventListener("change", syncFromInputs);
  quantity.addEventListener("change", syncFromInputs);

  colourPick.addEventListener("input", function () {
    state.colour = colourPick.value;
    render();
  });

  function onRange() {
    state.width = Number(widthInput.value);
    state.height = Number(heightInput.value);
    state.size = sizeKey(state.width, state.shape === "circle" ? state.width : state.height);
    render();
  }
  widthInput.addEventListener("input", onRange);
  heightInput.addEventListener("input", onRange);

  document.getElementById("inspire").addEventListener("click", function () {
    var look = LOOKS[lookIndex % LOOKS.length];
    lookIndex += 1;
    state.colour = look.colour;
    state.shape = look.shape;
    state.material = look.material;
    state.finish = look.finish;
    state.code = look.code;
    if (!tagInput.dataset.touched) state.tag = look.tag;
    if (window.AILabels) window.AILabels.toast(look.name + " style applied.");
    render();
  });

  tagInput.addEventListener("input", function () {
    tagInput.dataset.touched = "1";
  });

  document.getElementById("reset-design").addEventListener("click", function () {
    state = Object.assign({}, INITIAL);
    delete tagInput.dataset.touched;
    lookIndex = 0;
    render();
  });

  document.getElementById("add-quote").addEventListener("click", function () {
    var brand = state.text.trim() || "Custom label";
    var dims = state.shape === "circle" ? ("Ø " + state.width + " mm") : (state.width + " × " + state.height + " mm");
    var detail = [
      dims,
      shapeName(state.shape),
      state.material,
      state.finish,
      state.code === "barcode" ? "barcode" : "QR",
      state.tag.trim(),
      "×" + state.quantity
    ].filter(Boolean).join(" · ");
    if (window.AILabels) window.AILabels.addToCart({ name: brand, detail: detail });
  });

  document.getElementById("download-png").addEventListener("click", function () {
    downloadPng();
  });

  window.addEventListener("resize", function () {
    render();
  });

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    var lines = [];
    var line = words[0];
    for (var i = 1; i < words.length; i += 1) {
      var test = line + " " + words[i];
      if (ctx.measureText(test).width > maxWidth) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    lines.push(line);
    return lines.slice(0, 3);
  }

  function downloadPng() {
    var wmm = state.width;
    var hmm = state.shape === "circle" ? state.width : state.height;
    var longSide = Math.max(wmm, hmm);
    var scale = Math.min(10, 1400 / longSide);
    var w = Math.round(wmm * scale);
    var h = Math.round(hmm * scale);
    var canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext("2d");
    var radius = state.shape === "circle" ? w / 2 : (state.shape === "rounded" ? Math.min(w, h) * 0.16 : 4 * scale / 4);
    roundRect(ctx, 0, 0, w, h, radius);
    ctx.save();
    ctx.clip();
    if (state.material === "clear") {
      ctx.fillStyle = "#241838";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,.16)";
      ctx.fillRect(0, 0, w, h);
    } else if (state.material === "metallic") {
      var grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.32, state.colour);
      grad.addColorStop(0.5, "#2a2418");
      grad.addColorStop(0.72, state.colour);
      grad.addColorStop(1, "#fff8e8");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = state.colour;
      ctx.fillRect(0, 0, w, h);
    }
    if (state.finish === "gloss") {
      var shine = ctx.createLinearGradient(0, 0, w, h);
      shine.addColorStop(0.35, "rgba(255,255,255,0)");
      shine.addColorStop(0.5, "rgba(255,255,255,.35)");
      shine.addColorStop(0.62, "rgba(255,255,255,0)");
      ctx.fillStyle = shine;
      ctx.fillRect(0, 0, w, h);
    }
    var ink = state.material === "clear" ? "#f7fbff" : inkFor(state.colour);
    ctx.fillStyle = ink;
    ctx.textBaseline = "top";
    var wide = state.shape !== "circle" && w > h * 1.15;
    var pad = Math.round(Math.min(w, h) * 0.1);
    var codeSize = Math.round(Math.min(w, h) * (state.shape === "circle" ? 0.34 : 0.42));
    var textWidth = wide ? w - codeSize - pad * 3 : w - pad * 2;
    var fontSize = Math.max(16, Math.round(Math.min(w, h) * (state.shape === "circle" ? 0.12 : 0.16)));
    ctx.font = "800 " + fontSize + "px Sora, sans-serif";
    var brand = state.text.trim() || "Your brand";
    var lines = wrapLines(ctx, brand, textWidth);
    var textX = pad;
    var textY = wide ? (h - (lines.length * fontSize * 1.15 + 28)) / 2 : pad;
    if (!wide && state.shape === "circle") textY = h * 0.16;
    lines.forEach(function (line, index) {
      var measured = ctx.measureText(line).width;
      var x = wide ? textX : (w - measured) / 2;
      ctx.fillText(line, x, textY + index * fontSize * 1.15);
    });
    if (state.tag.trim()) {
      ctx.globalAlpha = 0.82;
      ctx.font = "600 " + Math.max(12, Math.round(fontSize * 0.42)) + "px Sora, sans-serif";
      var tag = state.tag.trim();
      var tagW = ctx.measureText(tag).width;
      ctx.fillText(tag, wide ? textX : (w - Math.min(tagW, textWidth)) / 2, textY + lines.length * fontSize * 1.15 + 6);
      ctx.globalAlpha = 1;
    }
    var codeX = wide ? w - codeSize - pad : (w - codeSize) / 2;
    var codeY = wide ? (h - codeSize) / 2 : h - codeSize - pad;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, codeX, codeY, codeSize, state.code === "barcode" ? codeSize * 0.62 : codeSize, 8);
    ctx.fill();
    drawCodeOnCanvas(ctx, codeX, codeY, codeSize, state.code === "barcode" ? codeSize * 0.62 : codeSize, state.code);
    if (state.cmyk && wide) {
      var colours = ["#00a3e0", "#e10078", "#ffe100", "#1a1a1a"];
      colours.forEach(function (colour, index) {
        ctx.fillStyle = colour;
        ctx.fillRect(textX + index * 16, h - pad - 8, 12, 12);
      });
    }
    ctx.restore();
    var link = document.createElement("a");
    var slug = (state.text || "label").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "label";
    link.download = "ailabels-" + slug + ".png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function drawCodeOnCanvas(ctx, x, y, w, h, mode) {
    var text = state.text.trim() || "AI LABELS";
    ctx.save();
    if (mode === "barcode") {
      var widths = barcodeWidths(text);
      var total = 0;
      for (var i = 0; i < widths.length; i += 1) total += Number(widths.charAt(i));
      var cursor = x + w * 0.06;
      var inner = w * 0.88;
      var black = true;
      ctx.fillStyle = "#111111";
      for (var k = 0; k < widths.length; k += 1) {
        var bar = Number(widths.charAt(k)) / total * inner;
        if (black) ctx.fillRect(cursor, y + h * 0.12, bar, h * 0.76);
        cursor += bar;
        black = !black;
      }
    } else {
      try {
        qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
        var qr = qrcode(0, "M");
        qr.addData(String(text + (state.tag ? " — " + state.tag : "")).slice(0, 80));
        qr.make();
        var n = qr.getModuleCount();
        var pad = w * 0.08;
        var cell = (w - pad * 2) / n;
        ctx.fillStyle = "#111111";
        for (var r = 0; r < n; r += 1) {
          for (var c = 0; c < n; c += 1) {
            if (qr.isDark(r, c)) ctx.fillRect(x + pad + c * cell, y + pad + r * cell, cell, cell);
          }
        }
      } catch (err) {
        ctx.fillStyle = "#111";
        ctx.fillRect(x + 8, y + 8, w - 16, h - 16);
      }
    }
    ctx.restore();
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(render);
  }
  render();
})();
