/* Shared theme runtime.
 *
 * Loaded by the template (index.html) and by the admin dashboard. It owns:
 *   - the light/dark mode decision (saved choice, else the OS preference)
 *   - the custom palette + font tokens saved from the dashboard
 *   - the <style> tag that pushes those tokens over the ones in styles.css
 *
 * Config reaches a page one of three ways, in priority order:
 *   1. a ?theme= parameter on the URL   (works with no storage at all —
 *      this is what makes file:// double-clicking work)
 *   2. localStorage
 *   3. the built-in defaults
 *
 * Must be loaded in <head> without defer so the page never paints with the
 * wrong colors first.
 */
(function () {
  "use strict";

  var CONFIG_KEY = "template.theme.config";
  var MODE_KEY = "theme";
  var STYLE_ID = "template-theme-vars";
  var MESSAGE = "template-theme";
  var PARAM = "theme";

  var root = document.documentElement;
  // Inside the dashboard's preview iframe we render whatever the parent sends
  // and never write to storage.
  var embedded = window.parent !== window;

  // Five editable tokens. --line, --btn-bg and --btn-text are derived from
  // these so there is less to keep in sync by hand.
  var TOKENS = [
    { key: "ink", label: "Text", hint: "Headings, body copy, buttons" },
    { key: "paper", label: "Background", hint: "Page background, button labels" },
    { key: "paper-alt", label: "Alt background", hint: "Banded sections" },
    { key: "accent", label: "Accent", hint: "Links, numbers, hover states" },
    { key: "muted", label: "Muted text", hint: "Secondary copy" }
  ];

  // Alpha used for --line (hairline borders), derived from the ink color.
  var LINE_ALPHA = { light: 0.15, dark: 0.16 };

  var DEFAULTS = {
    light: {
      "ink": "#16150f",
      "paper": "#f5f1e8",
      "paper-alt": "#e0dacc",
      "accent": "#c8482f",
      "muted": "#6b665a"
    },
    dark: {
      "ink": "#f2eee5",
      "paper": "#121211",
      "paper-alt": "#262421",
      "accent": "#e8674a",
      "muted": "#9c968a"
    },
    fonts: {
      body: '"Helvetica Neue", Helvetica, Arial, sans-serif',
      heading: ""  // empty = headings inherit the body font
    }
  };

  /* ---------- storage (never throws: Safari blocks it on file://) ---------- */

  var storageOk = null;

  function storageAvailable() {
    if (storageOk === null) {
      try {
        window.localStorage.setItem("__probe__", "1");
        window.localStorage.removeItem("__probe__");
        storageOk = true;
      } catch (e) {
        storageOk = false;
      }
    }
    return storageOk;
  }

  function getItem(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function setItem(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* ignore */ }
  }
  function removeItem(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }

  /* ---------- url transport ---------- */

  function encode(value) {
    var bytes = new TextEncoder().encode(JSON.stringify(value));
    var binary = "";
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decode(text) {
    var base64 = String(text).replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) base64 += "=";
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function readParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (e) {
      return null;
    }
  }

  // Build "index.html?theme=..." style links that carry the theme with them.
  function withParam(url, name, value) {
    var parts = String(url).split("#");
    var base = parts[0].split("?")[0];
    var query = parts[0].indexOf("?") > -1 ? parts[0].split("?")[1] : "";
    var params = new URLSearchParams(query);
    params.set(name, encode(value));
    return base + "?" + params.toString() + (parts[1] ? "#" + parts[1] : "");
  }

  /* ---------- config ---------- */

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalize(raw) {
    var config = clone(DEFAULTS);
    if (!raw || typeof raw !== "object") return config;

    ["light", "dark"].forEach(function (scheme) {
      var incoming = raw[scheme];
      if (!incoming || typeof incoming !== "object") return;
      TOKENS.forEach(function (token) {
        if (typeof incoming[token.key] === "string") {
          config[scheme][token.key] = incoming[token.key];
        }
      });
    });

    if (raw.fonts && typeof raw.fonts === "object") {
      if (typeof raw.fonts.body === "string" && raw.fonts.body) {
        config.fonts.body = raw.fonts.body;
      }
      if (typeof raw.fonts.heading === "string") {
        config.fonts.heading = raw.fonts.heading;
      }
    }

    return config;
  }

  function read() {
    var fromUrl = readParam(PARAM);
    if (fromUrl) {
      try {
        return normalize(decode(fromUrl));
      } catch (e) { /* fall through to storage */ }
    }

    var raw = getItem(CONFIG_KEY);
    if (!raw) return clone(DEFAULTS);
    try {
      return normalize(JSON.parse(raw));
    } catch (e) {
      return clone(DEFAULTS);
    }
  }

  function save(config) {
    setItem(CONFIG_KEY, JSON.stringify(normalize(config)));
  }

  function clear() {
    removeItem(CONFIG_KEY);
  }

  /* ---------- css generation ---------- */

  function toRgbChannels(hex) {
    var value = String(hex).trim().replace("#", "");
    if (value.length === 3) {
      value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    }
    if (!/^[0-9a-f]{6}$/i.test(value)) return null;
    return [
      parseInt(value.slice(0, 2), 16),
      parseInt(value.slice(2, 4), 16),
      parseInt(value.slice(4, 6), 16)
    ];
  }

  function schemeBlock(scheme, values) {
    var lines = TOKENS.map(function (token) {
      return "  --" + token.key + ": " + values[token.key] + ";";
    });

    var channels = toRgbChannels(values.ink);
    if (channels) {
      lines.push("  --line: rgba(" + channels.join(", ") + ", " + LINE_ALPHA[scheme] + ");");
    }

    lines.push("  --btn-bg: var(--ink);");
    lines.push("  --btn-text: var(--paper);");

    return ':root[data-theme="' + scheme + '"] {\n' + lines.join("\n") + "\n}";
  }

  function toCss(config) {
    config = normalize(config);
    var heading = config.fonts.heading || config.fonts.body;

    return [
      schemeBlock("light", config.light),
      schemeBlock("dark", config.dark),
      ":root {\n" +
      "  --font-body: " + config.fonts.body + ";\n" +
      "  --font-heading: " + heading + ";\n" +
      "}"
    ].join("\n\n");
  }

  function applyConfig(config) {
    var style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || root).appendChild(style);
    }
    // Appended last, so these win over the same-specificity rules in styles.css.
    style.textContent = toCss(config);
  }

  /* ---------- light / dark mode ---------- */

  var media = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : { matches: false, addEventListener: function () {} };

  function systemMode() {
    return media.matches ? "dark" : "light";
  }

  function savedMode() {
    var mode = getItem(MODE_KEY);
    return mode === "light" || mode === "dark" ? mode : null;
  }

  function currentMode() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  // data-theme is always set explicitly. The generated overrides key off it, so
  // leaving it unset would make the custom palette lose to styles.css.
  function setMode(mode, persist) {
    root.setAttribute("data-theme", mode === "dark" ? "dark" : "light");
    if (persist && !embedded) setItem(MODE_KEY, mode);
    syncToggle();
  }

  function syncToggle() {
    var toggle = document.getElementById("themeToggle");
    if (toggle) toggle.setAttribute("aria-pressed", String(currentMode() === "dark"));
  }

  /* ---------- boot ---------- */

  var active = read();

  setMode(savedMode() || systemMode(), false);
  applyConfig(active);

  // A config that arrived by URL is worth keeping if this browser will take it.
  if (!embedded && readParam(PARAM)) save(active);

  // Follow the OS until the visitor picks a side themselves.
  media.addEventListener("change", function () {
    if (!savedMode() && !embedded) setMode(systemMode(), false);
  });

  function onReady() {
    var toggle = document.getElementById("themeToggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        setMode(currentMode() === "dark" ? "light" : "dark", true);
      });
      syncToggle();
    }

    // Carry the active theme back to the dashboard, so the round trip survives
    // browsers that refuse storage on file://.
    document.querySelectorAll("a.admin-link").forEach(function (link) {
      link.href = withParam(link.getAttribute("href"), PARAM, active);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onReady);
  } else {
    onReady();
  }

  /* ---------- preview channel (dashboard -> iframe) ---------- */

  if (embedded) {
    window.addEventListener("message", function (event) {
      var data = event.data;
      if (!data || data.type !== MESSAGE) return;
      if (data.config) applyConfig(normalize(data.config));
      if (data.mode) setMode(data.mode, false);
    });

    // The dashboard replies with the current draft.
    try {
      window.parent.postMessage({ type: MESSAGE + "-ready" }, "*");
    } catch (e) { /* ignore */ }
  }

  window.TemplateTheme = {
    CONFIG_KEY: CONFIG_KEY,
    MESSAGE: MESSAGE,
    PARAM: PARAM,
    TOKENS: TOKENS,
    defaults: function () { return clone(DEFAULTS); },
    normalize: normalize,
    read: read,
    save: save,
    clear: clear,
    apply: applyConfig,
    toCss: toCss,
    setMode: setMode,
    currentMode: currentMode,
    encode: encode,
    decode: decode,
    readParam: readParam,
    withParam: withParam,
    storageAvailable: storageAvailable,
    getItem: getItem,
    setItem: setItem
  };
})();
