(function () {
  var CART_KEY = "ailabels-cart";
  var USER_KEY = "ailabels-user";
  var BRIEF_KEY = "ailabels-brief";

  var SEARCH = [
    { title: "Home", hint: "Back to the start", href: "index.html", keys: "home" },
    { title: "Labels", hint: "Rolls and sheets", href: "design.html?product=labels", keys: "labels product rolls" },
    { title: "Stickers", hint: "Die-cut stickers", href: "design.html?product=stickers", keys: "stickers product" },
    { title: "Barcodes", hint: "Retail barcodes", href: "design.html?product=barcodes", keys: "barcode barcodes product" },
    { title: "QR labels", hint: "Scannable codes", href: "design.html?product=qr", keys: "qr code product" },
    { title: "Packaging", hint: "Boxes and sleeves", href: "design.html?product=packaging", keys: "packaging box product" },
    { title: "Brand labels", hint: "Tags and brand marks", href: "design.html?product=brand", keys: "brand swing tag product" },
    { title: "Design online", hint: "Live label studio", href: "design.html", keys: "design ai studio create" },
    { title: "Industries", hint: "Food, beauty, retail, logistics", href: "index.html#industries", keys: "industries food beauty retail logistics health makers" },
    { title: "About", hint: "The studio", href: "index.html#about", keys: "about studio wolverhampton" },
    { title: "Get a quote", hint: "Contact the studio", href: "index.html#contact", keys: "contact quote email form" }
  ];

  var nav = document.getElementById("site-nav");
  var menuBtn = document.getElementById("menu-button");
  var lastFocus = null;
  var toastTimer = 0;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function readCart() {
    try {
      var items = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      return Array.isArray(items) ? items : [];
    } catch (err) {
      return [];
    }
  }

  function writeCart(items) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch (err) {
      /* private mode can refuse storage; the drawer still renders this session */
    }
    renderCart();
  }

  function readUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch (err) {
      return null;
    }
  }

  function dialogOpen() {
    return ["search", "account", "cart"].some(function (name) {
      var el = document.getElementById(name + "-overlay");
      return el && !el.hidden;
    });
  }

  function syncLock() {
    var menuOpen = nav && nav.classList.contains("is-open");
    document.body.classList.toggle("lock", menuOpen || dialogOpen());
  }

  function closeMenu() {
    if (!nav || !menuBtn) return;
    nav.classList.remove("is-open");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.setAttribute("aria-label", "Open menu");
    syncLock();
  }

  function openMenu() {
    closeDialogs(true);
    nav.classList.add("is-open");
    menuBtn.setAttribute("aria-expanded", "true");
    menuBtn.setAttribute("aria-label", "Close menu");
    syncLock();
  }

  function closeDialogs(silent) {
    ["search", "account", "cart"].forEach(function (name) {
      var el = document.getElementById(name + "-overlay");
      if (el) el.hidden = true;
    });
    syncLock();
    if (!silent && lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function openDialog(name) {
    closeMenu();
    lastFocus = document.activeElement;
    ["search", "account", "cart"].forEach(function (item) {
      var el = document.getElementById(item + "-overlay");
      if (el) el.hidden = item !== name;
    });
    syncLock();
    if (name === "search") renderSearch(document.getElementById("search-input").value || "");
    if (name === "account") renderAccount();
    var overlay = document.getElementById(name + "-overlay");
    var focus = overlay && overlay.querySelector("input, button, a, select, textarea");
    if (focus) focus.focus();
  }

  function renderCart() {
    var items = readCart();
    var count = document.getElementById("cart-count");
    var label = document.getElementById("cart-count-label");
    var list = document.getElementById("cart-list");
    var empty = document.getElementById("cart-empty");
    var request = document.getElementById("request-quote");
    if (count) {
      count.textContent = String(items.length);
      count.hidden = items.length === 0;
    }
    if (label) label.textContent = "Your quote" + (items.length ? " (" + items.length + ")" : "");
    if (!list || !empty) return;
    empty.hidden = items.length !== 0;
    list.hidden = items.length === 0;
    if (request) request.hidden = items.length === 0;
    list.innerHTML = items.map(function (item) {
      return (
        '<li class="cart-item"><div><strong>' + escapeHtml(item.name) + "</strong><p>" +
        escapeHtml(item.detail) + '</p></div><button type="button" data-remove="' +
        escapeHtml(item.id) + '">Remove</button></li>'
      );
    }).join("");
  }

  function renderAccount() {
    var user = readUser();
    var form = document.getElementById("account-form");
    var signedIn = document.getElementById("account-in");
    var name = document.getElementById("account-name");
    if (!form || !signedIn) return;
    if (user && user.name) {
      form.hidden = true;
      signedIn.hidden = false;
      if (name) name.textContent = user.name;
    } else {
      form.hidden = false;
      signedIn.hidden = true;
    }
  }

  function renderSearch(query) {
    var list = document.getElementById("search-results");
    if (!list) return;
    var q = query.trim().toLowerCase();
    var results = SEARCH.filter(function (item) {
      if (!q) return true;
      return (item.title + " " + item.keys + " " + item.hint).toLowerCase().indexOf(q) !== -1;
    });
    if (!results.length) {
      list.innerHTML = '<p class="search-empty">Nothing matches. Try labels, barcodes or quote.</p>';
      return;
    }
    list.innerHTML = results.map(function (item) {
      return '<a href="' + item.href + '"><span>' + escapeHtml(item.title) + "</span><small>" +
        escapeHtml(item.hint) + "</small></a>";
    }).join("");
  }

  function toast(message) {
    var el = document.getElementById("toast");
    var text = document.getElementById("toast-text");
    if (!el || !text) return;
    text.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 4200);
  }

  function quoteText(items) {
    if (!items.length) return "";
    return items.map(function (item, index) {
      return (index + 1) + ". " + item.name + " — " + item.detail;
    }).join("\n");
  }

  function goQuote() {
    var message = quoteText(readCart());
    var box = document.getElementById("quote-message");
    if (box) {
      if (message) box.value = message;
      closeDialogs(true);
      var contact = document.getElementById("contact");
      if (contact) contact.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      sessionStorage.setItem(BRIEF_KEY, JSON.stringify({ message: message }));
    } catch (err) { /* ignore */ }
    window.location.href = "index.html#contact";
  }

  function applyBrief() {
    var box = document.getElementById("quote-message");
    if (!box) return;
    var raw = null;
    try { raw = sessionStorage.getItem(BRIEF_KEY); } catch (err) { raw = null; }
    if (!raw) return;
    try {
      var data = JSON.parse(raw);
      if (data.message && !box.value.trim()) box.value = data.message;
      if (data.need) {
        var need = document.getElementById("quote-need");
        if (need) need.value = data.need;
      }
    } catch (err) { /* ignore */ }
    try { sessionStorage.removeItem(BRIEF_KEY); } catch (err) { /* ignore */ }
  }

  function showError(id, message) {
    var field = document.getElementById(id);
    var err = document.getElementById(id + "-err");
    if (field) field.setAttribute("aria-invalid", message ? "true" : "false");
    if (err) err.textContent = message || "";
    var wrap = field && field.closest(".field");
    if (wrap) wrap.classList.toggle("is-invalid", Boolean(message));
  }

  if (menuBtn && nav) {
    menuBtn.addEventListener("click", function () {
      if (nav.classList.contains("is-open")) closeMenu();
      else openMenu();
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeMenu();
    });
  }

  document.addEventListener("click", function (event) {
    if (!nav || !nav.classList.contains("is-open")) return;
    if (nav.contains(event.target) || (menuBtn && menuBtn.contains(event.target))) return;
    closeMenu();
  });

  document.querySelectorAll("[data-open]").forEach(function (button) {
    button.addEventListener("click", function () {
      openDialog(button.getAttribute("data-open"));
    });
  });

  document.querySelectorAll("[data-close]").forEach(function (button) {
    button.addEventListener("click", function () {
      closeDialogs(false);
    });
  });

  document.querySelectorAll(".overlay").forEach(function (overlay) {
    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) closeDialogs(false);
    });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (dialogOpen()) closeDialogs(false);
    else closeMenu();
  });

  var searchInput = document.getElementById("search-input");
  if (searchInput) {
    searchInput.addEventListener("input", function () {
      renderSearch(searchInput.value);
    });
  }

  var cartList = document.getElementById("cart-list");
  if (cartList) {
    cartList.addEventListener("click", function (event) {
      var button = event.target.closest("[data-remove]");
      if (!button) return;
      var id = button.getAttribute("data-remove");
      writeCart(readCart().filter(function (item) { return item.id !== id; }));
    });
  }

  var request = document.getElementById("request-quote");
  if (request) request.addEventListener("click", goQuote);

  var toastView = document.getElementById("toast-view");
  if (toastView) {
    toastView.addEventListener("click", function () {
      document.getElementById("toast").hidden = true;
      openDialog("cart");
    });
  }

  var accountForm = document.getElementById("account-form");
  if (accountForm) {
    accountForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var name = document.getElementById("account-name-input").value.trim();
      var email = document.getElementById("account-email-input").value.trim();
      if (!name) {
        document.getElementById("account-name-input").focus();
        return;
      }
      try {
        localStorage.setItem(USER_KEY, JSON.stringify({ name: name, email: email }));
      } catch (err) { /* ignore */ }
      renderAccount();
      toast("Saved on this device, " + name + ".");
    });
  }

  var signOut = document.getElementById("sign-out");
  if (signOut) {
    signOut.addEventListener("click", function () {
      try { localStorage.removeItem(USER_KEY); } catch (err) { /* ignore */ }
      renderAccount();
    });
  }

  document.querySelectorAll("[data-brief]").forEach(function (link) {
    link.addEventListener("click", function () {
      var box = document.getElementById("quote-message");
      if (box && !box.value.trim()) box.value = link.getAttribute("data-brief");
    });
  });

  var form = document.getElementById("quote-form");
  var thanks = document.getElementById("thanks");
  if (form && thanks) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var name = document.getElementById("quote-name");
      var email = document.getElementById("quote-email");
      var message = document.getElementById("quote-message");
      var firstInvalid = null;
      function check(el, ok, text) {
        showError(el.id, ok ? "" : text);
        if (!ok && !firstInvalid) firstInvalid = el;
      }
      check(name, name.value.trim().length > 1, "Add your name.");
      check(email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()), "Add a real email address.");
      check(message, message.value.trim().length > 3, "Tell us what you want printed.");
      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }
      form.hidden = true;
      thanks.hidden = false;
      document.getElementById("thanks-title").textContent = "Thanks, " + name.value.trim() + ".";
      document.getElementById("thanks-copy").textContent =
        "Your brief stays on this device. Nothing was emailed — this is the front of the quote, ready to connect to a real inbox.";
      thanks.querySelector("button").focus();
    });
    var reset = document.getElementById("thanks-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        thanks.hidden = true;
        form.hidden = false;
        nameFocus();
      });
    }
    function nameFocus() {
      var name = document.getElementById("quote-name");
      if (name) name.focus();
    }
  }

  applyBrief();
  renderCart();
  renderAccount();

  window.AILabels = {
    addToCart: function (item) {
      var items = readCart();
      items.push({
        id: uid(),
        name: item.name || "Custom label",
        detail: item.detail || ""
      });
      if (items.length > 20) items = items.slice(items.length - 20);
      writeCart(items);
      toast("Added to your quote.");
    },
    toast: toast
  };
})();
