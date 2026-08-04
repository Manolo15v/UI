/* Theme Studio — dashboard logic.
 *
 * Two kinds of state:
 *   draft   — the colors/fonts being edited. Pushed to the previews on every
 *             keystroke, but only reaches the site on "Save changes".
 *   library — saved palettes and fonts. CRUD here is immediate.
 *
 * Both are mirrored into this page's own ?studio= parameter, so the tool still
 * survives a reload in browsers that refuse localStorage on file://.
 */
(function () {
  "use strict";

  var Theme = window.TemplateTheme;
  var LIB_KEY = "template.theme.library";
  var STUDIO_PARAM = "studio";

  var DEFAULT_PALETTES = [
    {
      id: "warm-paper", name: "Warm Paper",
      light: { "ink": "#16150f", "paper": "#f5f1e8", "paper-alt": "#e0dacc", "accent": "#c8482f", "muted": "#6b665a" },
      dark:  { "ink": "#f2eee5", "paper": "#121211", "paper-alt": "#262421", "accent": "#e8674a", "muted": "#9c968a" }
    },
    {
      id: "nordic", name: "Nordic",
      light: { "ink": "#1b2430", "paper": "#f4f6f8", "paper-alt": "#e2e8ee", "accent": "#2f6f9f", "muted": "#5f6b7a" },
      dark:  { "ink": "#e6ecf3", "paper": "#10151b", "paper-alt": "#1d242d", "accent": "#5aa7dc", "muted": "#8e99a7" }
    },
    {
      id: "monochrome", name: "Monochrome",
      light: { "ink": "#111111", "paper": "#ffffff", "paper-alt": "#f0f0f0", "accent": "#111111", "muted": "#6a6a6a" },
      dark:  { "ink": "#f2f2f2", "paper": "#0d0d0d", "paper-alt": "#1c1c1c", "accent": "#f2f2f2", "muted": "#949494" }
    },
    {
      id: "botanica", name: "Botanica",
      light: { "ink": "#1c2419", "paper": "#f3f5ee", "paper-alt": "#dfe6d6", "accent": "#4f7a3f", "muted": "#63705c" },
      dark:  { "ink": "#e9efe3", "paper": "#111510", "paper-alt": "#1f261c", "accent": "#88b872", "muted": "#8d9986" }
    },
    {
      id: "violet-ink", name: "Violet Ink",
      light: { "ink": "#1d1830", "paper": "#f6f4fb", "paper-alt": "#e5e0f1", "accent": "#6b4fc7", "muted": "#655e7d" },
      dark:  { "ink": "#ece8f7", "paper": "#121020", "paper-alt": "#1f1b33", "accent": "#a08cf0", "muted": "#948da8" }
    },
    {
      id: "ember", name: "Ember",
      light: { "ink": "#241a14", "paper": "#fbf6f1", "paper-alt": "#efe2d6", "accent": "#b8531a", "muted": "#75655a" },
      dark:  { "ink": "#f6ece3", "paper": "#151010", "paper-alt": "#251c18", "accent": "#e0803f", "muted": "#a39285" }
    }
  ];

  var DEFAULT_FONTS = [
    { id: "helvetica", name: "Helvetica Neue", stack: '"Helvetica Neue", Helvetica, Arial, sans-serif' },
    { id: "system", name: "System UI", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    { id: "avenir", name: "Avenir / Geometric", stack: '"Avenir Next", Avenir, Futura, "Century Gothic", sans-serif' },
    { id: "optima", name: "Optima / Humanist", stack: 'Optima, Candara, "Segoe UI", sans-serif' },
    { id: "trebuchet", name: "Trebuchet", stack: '"Trebuchet MS", "Lucida Grande", sans-serif' },
    { id: "verdana", name: "Verdana", stack: 'Verdana, Geneva, "DejaVu Sans", sans-serif' },
    { id: "georgia", name: "Georgia", stack: 'Georgia, "Times New Roman", serif' },
    { id: "baskerville", name: "Baskerville", stack: 'Baskerville, "Baskerville Old Face", Garamond, serif' },
    { id: "palatino", name: "Palatino", stack: '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif' },
    { id: "mono", name: "Monospace", stack: '"SF Mono", ui-monospace, Menlo, Consolas, monospace' }
  ];

  /* ---------- boot state ---------- */

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function seedLibrary() {
    return { palettes: clone(DEFAULT_PALETTES), fonts: clone(DEFAULT_FONTS) };
  }

  function normalizeLibrary(raw) {
    var lib = seedLibrary();
    if (!raw || typeof raw !== "object") return lib;

    if (Array.isArray(raw.palettes)) {
      lib.palettes = raw.palettes
        .filter(function (item) {
          return item && typeof item.name === "string" && item.light && item.dark;
        })
        .map(function (item) {
          return {
            id: String(item.id || uid("p")),
            name: item.name,
            light: Theme.normalize({ light: item.light }).light,
            dark: Theme.normalize({ dark: item.dark }).dark
          };
        });
    }

    if (Array.isArray(raw.fonts)) {
      lib.fonts = raw.fonts
        .filter(function (item) {
          return item && typeof item.name === "string" && typeof item.stack === "string" && item.stack;
        })
        .map(function (item) {
          return { id: String(item.id || uid("f")), name: item.name, stack: item.stack };
        });
    }

    return lib;
  }

  var counter = 0;
  function uid(prefix) {
    counter += 1;
    return prefix + "-" + Date.now().toString(36) + "-" + counter;
  }

  function loadStudio() {
    var param = Theme.readParam(STUDIO_PARAM);
    if (param) {
      try {
        var decoded = Theme.decode(param);
        return {
          config: Theme.normalize(decoded.config),
          library: normalizeLibrary(decoded.library)
        };
      } catch (e) { /* fall through */ }
    }

    var stored = null;
    try {
      stored = JSON.parse(Theme.getItem(LIB_KEY));
    } catch (e) { /* ignore */ }

    return { config: Theme.read(), library: normalizeLibrary(stored) };
  }

  var boot = loadStudio();
  var saved = boot.config;
  var draft = clone(saved);
  var library = boot.library;

  var els = {
    status: document.getElementById("status"),
    banner: document.getElementById("storageBanner"),
    openSite: document.getElementById("openSite"),
    saveBtn: document.getElementById("saveBtn"),
    resetBtn: document.getElementById("resetBtn"),
    exportBtn: document.getElementById("exportBtn"),
    exportModal: document.getElementById("exportModal"),
    exportCss: document.getElementById("exportCss"),
    exportClose: document.getElementById("exportClose"),
    copyBtn: document.getElementById("copyBtn"),
    sameFont: document.getElementById("sameFont"),
    fontName: document.getElementById("fontName"),
    fontStack: document.getElementById("fontStack"),
    addFont: document.getElementById("addFont"),
    fontError: document.getElementById("fontError"),
    searchFonts: document.getElementById("search-fonts"),
    countFonts: document.getElementById("count-fonts"),
    specDisplay: document.getElementById("specDisplay"),
    specHeading: document.getElementById("specHeading"),
    specBody: document.getElementById("specBody")
  };

  var hexInputs = {};                       // "light:ink" -> { color, text }
  var frames = [];                          // { iframe, mode, ready }
  var queries = { light: "", dark: "", fonts: "" };

  /* ---------- color helpers ---------- */

  function isHex(value) {
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value).trim());
  }

  function expand(hex) {
    var v = String(hex).trim().replace("#", "");
    if (v.length === 3) v = v[0] + v[0] + v[1] + v[1] + v[2] + v[2];
    return "#" + v.toLowerCase();
  }

  function luminance(hex) {
    var v = expand(hex).slice(1);
    return [0, 2, 4].reduce(function (sum, offset, index) {
      var c = parseInt(v.slice(offset, offset + 2), 16) / 255;
      c = c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      return sum + c * [0.2126, 0.7152, 0.0722][index];
    }, 0);
  }

  function contrast(a, b) {
    var la = luminance(a);
    var lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  /* ---------- persistence ---------- */

  function persistLibrary() {
    Theme.setItem(LIB_KEY, JSON.stringify(library));
    syncStudioUrl();
  }

  // Keep the tool's own URL loaded with everything, so reload/bookmark works
  // even when storage is unavailable. Encodes `saved`, never `draft` — unsaved
  // edits should not come back from the dead.
  function syncStudioUrl() {
    try {
      // Relative target on purpose: re-encoding a file:// pathname is a good
      // way to mangle it.
      var params = new URLSearchParams(window.location.search);
      params.delete(Theme.PARAM);
      params.set(STUDIO_PARAM, Theme.encode({ config: saved, library: library }));
      window.history.replaceState(null, "", "admin.html?" + params.toString());
    } catch (e) { /* some browsers refuse replaceState on file:// */ }
  }

  function syncOpenSite() {
    els.openSite.href = Theme.withParam("index.html", Theme.PARAM, saved);
  }

  /* ---------- preview plumbing ---------- */

  function sendTo(frame) {
    try {
      frame.iframe.contentWindow.postMessage(
        { type: Theme.MESSAGE, config: draft, mode: frame.mode },
        "*"
      );
    } catch (e) { /* iframe not reachable yet */ }
  }

  function push() {
    frames.forEach(function (frame) {
      if (frame.ready) sendTo(frame);
    });
  }

  window.addEventListener("message", function (event) {
    if (!event.data || event.data.type !== Theme.MESSAGE + "-ready") return;
    frames.forEach(function (frame) {
      if (frame.iframe.contentWindow === event.source) {
        frame.ready = true;
        sendTo(frame);
      }
    });
  });

  // Render the iframe at desktop width, then scale it into whatever space the
  // panel gives us.
  function fitFrames() {
    document.querySelectorAll(".preview-frame").forEach(function (box) {
      var iframe = box.querySelector("iframe");
      if (!iframe || !box.clientWidth || !iframe.offsetWidth) return;
      var scale = box.clientWidth / iframe.offsetWidth;
      iframe.style.transform = "scale(" + scale + ")";
      box.style.height = Math.round(iframe.offsetHeight * scale) + "px";
    });
  }

  /* ---------- draft state ---------- */

  function isDirty() {
    return JSON.stringify(draft) !== JSON.stringify(saved);
  }

  // "light" and "dark" compare that scheme's colors; "fonts" compares typography.
  function sectionDirty(section) {
    var key = section === "fonts" ? "fonts" : section;
    return JSON.stringify(draft[key]) !== JSON.stringify(saved[key]);
  }

  function syncStatus() {
    var dirty = isDirty();

    els.status.textContent = dirty ? "Unsaved changes" : "All changes saved";
    els.status.classList.toggle("is-dirty", dirty);
    els.saveBtn.disabled = !dirty;
    els.saveBtn.textContent = dirty ? "Save changes" : "Saved";
    document.body.classList.toggle("is-editing", dirty);

    ["light", "dark", "fonts"].forEach(function (section) {
      document.getElementById("flag-" + section).hidden = !sectionDirty(section);
    });

    document.querySelectorAll(".dirty-chip").forEach(function (chip) {
      chip.hidden = !dirty;
    });
  }

  function changed() {
    push();
    syncStatus();
    syncFieldStates();
    renderContrast("light");
    renderContrast("dark");
    markActivePalettes();
  }

  /* ---------- color fields ---------- */

  function buildFields(scheme) {
    var host = document.getElementById("fields-" + scheme);

    Theme.TOKENS.forEach(function (token) {
      var row = document.createElement("div");
      row.className = "field";

      var color = document.createElement("input");
      color.type = "color";
      color.id = "color-" + scheme + "-" + token.key;
      color.value = expand(draft[scheme][token.key]);

      var label = document.createElement("label");
      label.className = "field-label";
      label.htmlFor = color.id;
      label.textContent = token.label;
      var hint = document.createElement("small");
      hint.textContent = token.hint;
      label.appendChild(hint);

      var text = document.createElement("input");
      text.type = "text";
      text.value = expand(draft[scheme][token.key]);
      text.spellcheck = false;
      text.setAttribute("aria-label", token.label + " hex value");

      // Only shows up once this token differs from what's saved.
      var revert = document.createElement("button");
      revert.type = "button";
      revert.className = "icon-btn revert";
      revert.textContent = "↺";
      revert.title = "Revert " + token.label + " to the saved value";
      revert.setAttribute("aria-label", "Revert " + token.label + " to the saved value");
      revert.addEventListener("click", function () {
        draft[scheme][token.key] = saved[scheme][token.key];
        syncFields();
        changed();
      });

      color.addEventListener("input", function () {
        draft[scheme][token.key] = color.value;
        text.value = color.value;
        text.classList.remove("is-invalid");
        changed();
      });

      text.addEventListener("input", function () {
        if (!isHex(text.value)) {
          text.classList.add("is-invalid");
          return;
        }
        text.classList.remove("is-invalid");
        draft[scheme][token.key] = expand(text.value);
        color.value = expand(text.value);
        changed();
      });

      text.addEventListener("blur", function () {
        text.value = expand(draft[scheme][token.key]);
        text.classList.remove("is-invalid");
      });

      row.append(color, label, text, revert);
      host.appendChild(row);

      hexInputs[scheme + ":" + token.key] = { row: row, color: color, text: text };
    });
  }

  function syncFields() {
    ["light", "dark"].forEach(function (scheme) {
      Theme.TOKENS.forEach(function (token) {
        var pair = hexInputs[scheme + ":" + token.key];
        if (!pair) return;
        pair.color.value = expand(draft[scheme][token.key]);
        pair.text.value = expand(draft[scheme][token.key]);
        pair.text.classList.remove("is-invalid");
      });
    });
  }

  // Flag exactly which tokens moved since the last save.
  function syncFieldStates() {
    ["light", "dark"].forEach(function (scheme) {
      Theme.TOKENS.forEach(function (token) {
        var pair = hexInputs[scheme + ":" + token.key];
        if (!pair) return;
        pair.row.classList.toggle(
          "is-changed",
          expand(draft[scheme][token.key]) !== expand(saved[scheme][token.key])
        );
      });
    });
  }

  /* ---------- contrast ---------- */

  var PAIRS = [
    { label: "Body text on background", fg: "ink", bg: "paper" },
    { label: "Muted text on background", fg: "muted", bg: "paper" },
    { label: "Body text on alt section", fg: "ink", bg: "paper-alt" },
    { label: "Accent on background", fg: "accent", bg: "paper" }
  ];

  function renderContrast(scheme) {
    var host = document.getElementById("contrast-" + scheme);
    host.textContent = "";

    PAIRS.forEach(function (pair) {
      var fg = draft[scheme][pair.fg];
      var bg = draft[scheme][pair.bg];
      if (!isHex(fg) || !isHex(bg)) return;

      var ratio = contrast(fg, bg);
      var badge = ratio >= 4.5
        ? { text: "AA", cls: "badge-pass" }
        : ratio >= 3
          ? { text: "LARGE", cls: "badge-warn" }
          : { text: "FAIL", cls: "badge-fail" };

      var row = document.createElement("div");
      row.className = "contrast-row";

      var sample = document.createElement("span");
      sample.className = "contrast-sample";
      sample.textContent = pair.label;
      sample.style.color = fg;
      sample.style.background = bg;

      var value = document.createElement("span");
      value.className = "contrast-ratio";
      value.textContent = ratio.toFixed(2) + ":1";

      var tag = document.createElement("span");
      tag.className = "badge " + badge.cls;
      tag.textContent = badge.text;

      row.append(sample, value, tag);
      host.appendChild(row);
    });
  }

  /* ---------- palette library (CRUD) ---------- */

  function paletteMatches(palette, config) {
    return ["light", "dark"].every(function (scheme) {
      return Theme.TOKENS.every(function (token) {
        return expand(palette[scheme][token.key]) === expand(config[scheme][token.key]);
      });
    });
  }

  // Loaded in the editor right now (may be unsaved).
  function paletteInEditor(palette) { return paletteMatches(palette, draft); }

  // Actually applied to the site — this is what the ✓ reports.
  function paletteIsLive(palette) { return paletteMatches(palette, saved); }

  function applyPalette(palette) {
    draft.light = clone(palette.light);
    draft.dark = clone(palette.dark);
    syncFields();
    changed();
  }

  function createPalette(scheme) {
    var input = document.getElementById("newname-" + scheme);
    var name = input.value.trim();
    if (!name) {
      input.focus();
      input.classList.add("is-invalid");
      return;
    }
    input.classList.remove("is-invalid");

    library.palettes.unshift({
      id: uid("p"),
      name: name,
      light: clone(draft.light),
      dark: clone(draft.dark)
    });

    document.getElementById("newname-light").value = "";
    document.getElementById("newname-dark").value = "";
    persistLibrary();
    renderPalettes();
  }

  function updatePalette(palette) {
    palette.light = clone(draft.light);
    palette.dark = clone(draft.dark);
    persistLibrary();
    renderPalettes();
  }

  function deletePalette(palette) {
    library.palettes = library.palettes.filter(function (item) {
      return item.id !== palette.id;
    });
    persistLibrary();
    renderPalettes();
  }

  function filteredPalettes(scheme) {
    var query = queries[scheme].trim().toLowerCase();
    if (!query) return library.palettes;
    return library.palettes.filter(function (palette) {
      return palette.name.toLowerCase().indexOf(query) > -1;
    });
  }

  function renderPalettes() {
    ["light", "dark"].forEach(function (scheme) {
      var host = document.getElementById("palettes-" + scheme);
      var list = filteredPalettes(scheme);

      document.getElementById("count-" + scheme).textContent =
        list.length === library.palettes.length
          ? library.palettes.length + " saved"
          : list.length + " of " + library.palettes.length;

      host.textContent = "";

      if (!list.length) {
        var empty = document.createElement("p");
        empty.className = "empty";
        empty.textContent = library.palettes.length
          ? "No palette matches that search."
          : "No saved palettes yet — name the current colors below to start one.";
        host.appendChild(empty);
        return;
      }

      list.forEach(function (palette) {
        var row = document.createElement("div");
        row.className = "lib-row";
        row.dataset.paletteId = palette.id;

        var apply = document.createElement("button");
        apply.type = "button";
        apply.className = "lib-main";
        apply.title = "Apply " + palette.name;

        var swatches = document.createElement("span");
        swatches.className = "swatches";
        ["paper", "paper-alt", "accent", "ink"].forEach(function (key) {
          var chip = document.createElement("i");
          chip.style.background = palette[scheme][key];
          swatches.appendChild(chip);
        });

        var name = document.createElement("span");
        name.className = "lib-name";
        name.textContent = palette.name;

        var check = document.createElement("span");
        check.className = "check";
        check.textContent = "✓";
        check.title = "Live on the site";
        check.hidden = true;

        apply.append(swatches, name, check);
        apply.addEventListener("click", function () { applyPalette(palette); });

        var actions = document.createElement("span");
        actions.className = "lib-actions";

        var update = document.createElement("button");
        update.type = "button";
        update.className = "icon-btn";
        update.textContent = "⤓";
        update.title = "Overwrite with the current colors";
        update.setAttribute("aria-label", "Overwrite " + palette.name + " with the current colors");
        update.addEventListener("click", function () { updatePalette(palette); });

        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "icon-btn danger";
        remove.textContent = "✕";
        remove.title = "Delete " + palette.name;
        remove.setAttribute("aria-label", "Delete " + palette.name);
        remove.addEventListener("click", function () { deletePalette(palette); });

        actions.append(update, remove);
        row.append(apply, actions);
        host.appendChild(row);
      });
    });

    markActivePalettes();
  }

  function markActivePalettes() {
    document.querySelectorAll(".lib-row[data-palette-id]").forEach(function (row) {
      var palette = library.palettes.filter(function (item) {
        return item.id === row.dataset.paletteId;
      })[0];
      if (!palette) return;

      // Two independent states: what you're editing, and what the site serves.
      row.classList.toggle("is-active", paletteInEditor(palette));
      row.querySelector(".check").hidden = !paletteIsLive(palette);
    });

    // A search can hide the matching row, so check the whole library, not the
    // rows currently on screen.
    var matched = library.palettes.some(paletteInEditor);
    ["light", "dark"].forEach(function (scheme) {
      document.getElementById("hint-" + scheme).hidden = matched;
    });
  }

  /* ---------- font library (CRUD) ---------- */

  function validStack(stack) {
    if (!stack || /[;{}]/.test(stack)) return false;
    try {
      return window.CSS && window.CSS.supports
        ? window.CSS.supports("font-family", stack)
        : true;
    } catch (e) {
      return true;
    }
  }

  function addFont() {
    var name = els.fontName.value.trim();
    var stack = els.fontStack.value.trim();

    if (!name || !stack) {
      els.fontError.textContent = "Both a name and a CSS stack are required.";
      return;
    }
    if (!validStack(stack)) {
      els.fontError.textContent = "That is not a font-family value the browser accepts.";
      return;
    }

    els.fontError.textContent = "";
    library.fonts.unshift({ id: uid("f"), name: name, stack: stack });
    els.fontName.value = "";
    els.fontStack.value = "";
    persistLibrary();
    renderFonts();
  }

  function deleteFont(font) {
    library.fonts = library.fonts.filter(function (item) {
      return item.id !== font.id;
    });

    // Don't leave the draft pointing at a font that no longer exists.
    if (draft.fonts.heading === font.stack) draft.fonts.heading = "";
    if (draft.fonts.body === font.stack) {
      draft.fonts.body = library.fonts.length
        ? library.fonts[0].stack
        : Theme.defaults().fonts.body;
    }

    persistLibrary();
    renderFonts();
    changed();
  }

  function filteredFonts() {
    var query = queries.fonts.trim().toLowerCase();
    if (!query) return library.fonts;
    return library.fonts.filter(function (font) {
      return font.name.toLowerCase().indexOf(query) > -1 ||
        font.stack.toLowerCase().indexOf(query) > -1;
    });
  }

  function renderFonts() {
    var host = document.getElementById("fonts");
    var list = filteredFonts();
    var linked = !draft.fonts.heading;

    els.countFonts.textContent = list.length === library.fonts.length
      ? library.fonts.length + " fonts"
      : list.length + " of " + library.fonts.length;

    host.textContent = "";

    if (!list.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = library.fonts.length
        ? "No font matches that search."
        : "The library is empty — add a stack below.";
      host.appendChild(empty);
      return;
    }

    list.forEach(function (font) {
      // In the editor…
      var isBody = draft.fonts.body === font.stack;
      var isHeading = draft.fonts.heading === font.stack;
      var inEditor = isBody || isHeading;

      // …versus what the site is actually serving.
      var liveBody = saved.fonts.body === font.stack;
      var liveHeading = saved.fonts.heading === font.stack;
      var isLive = liveBody || liveHeading;

      var row = document.createElement("div");
      row.className = "lib-row font-row" + (inEditor ? " is-active" : "");

      var info = document.createElement("span");
      info.className = "font-info";

      var name = document.createElement("span");
      name.className = "lib-name";
      name.textContent = font.name;

      var check = document.createElement("span");
      check.className = "check";
      check.textContent = "✓";
      check.hidden = !isLive;
      check.title = liveBody && liveHeading
        ? "Live on the site — body text and headings"
        : liveBody ? "Live on the site — body text" : "Live on the site — headings";

      var sample = document.createElement("span");
      sample.className = "font-sample";
      sample.textContent = "Ag 123";
      sample.style.fontFamily = font.stack;

      info.append(name, check, sample);

      var actions = document.createElement("span");
      actions.className = "lib-actions";

      var body = document.createElement("button");
      body.type = "button";
      body.className = "chip" + (isBody ? " is-on" : "");
      body.textContent = "Body";
      body.title = "Use " + font.name + " for body text";
      body.setAttribute("aria-pressed", String(isBody));
      body.addEventListener("click", function () {
        draft.fonts.body = font.stack;
        renderFonts();
        syncSpecimen();
        changed();
      });

      var heading = document.createElement("button");
      heading.type = "button";
      heading.className = "chip" + (isHeading ? " is-on" : "");
      heading.textContent = "Head";
      heading.title = linked
        ? "Headings are following the body font"
        : "Use " + font.name + " for headings";
      heading.disabled = linked;
      heading.setAttribute("aria-pressed", String(isHeading));
      heading.addEventListener("click", function () {
        draft.fonts.heading = font.stack;
        renderFonts();
        syncSpecimen();
        changed();
      });

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "icon-btn danger";
      remove.textContent = "✕";
      remove.title = "Remove " + font.name + " from the library";
      remove.setAttribute("aria-label", "Remove " + font.name + " from the library");
      remove.addEventListener("click", function () { deleteFont(font); });

      actions.append(body, heading, remove);
      row.append(info, actions);
      host.appendChild(row);
    });
  }

  function syncSpecimen() {
    els.sameFont.checked = !draft.fonts.heading;
    els.specDisplay.style.fontFamily = draft.fonts.heading || draft.fonts.body;
    els.specHeading.style.fontFamily = draft.fonts.body;
    els.specBody.style.fontFamily = draft.fonts.body;
  }

  /* ---------- search boxes ---------- */

  function initSearch() {
    ["light", "dark"].forEach(function (scheme) {
      document.getElementById("search-" + scheme).addEventListener("input", function (event) {
        queries[scheme] = event.target.value;
        renderPalettes();
      });
    });

    els.searchFonts.addEventListener("input", function (event) {
      queries.fonts = event.target.value;
      renderFonts();
    });

    document.querySelectorAll("[data-save-palette]").forEach(function (button) {
      button.addEventListener("click", function () {
        createPalette(button.dataset.savePalette);
      });
    });

    ["light", "dark"].forEach(function (scheme) {
      document.getElementById("newname-" + scheme).addEventListener("keydown", function (event) {
        if (event.key === "Enter") createPalette(scheme);
      });
    });
  }

  /* ---------- tabs ---------- */

  function initTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        tabs.forEach(function (other) {
          var active = other === tab;
          other.classList.toggle("is-active", active);
          other.setAttribute("aria-selected", String(active));

          var panel = document.getElementById(other.getAttribute("aria-controls"));
          panel.classList.toggle("is-active", active);
          panel.hidden = !active;
        });
        // The newly visible panel had no width to measure until now.
        requestAnimationFrame(fitFrames);
      });
    });
  }

  function initModeSwitch() {
    document.querySelectorAll(".segmented .seg").forEach(function (button) {
      button.addEventListener("click", function () {
        var group = button.parentElement;
        group.querySelectorAll(".seg").forEach(function (other) {
          other.classList.toggle("is-active", other === button);
        });

        var iframe = group.closest(".preview").querySelector("iframe");
        frames.forEach(function (frame) {
          if (frame.iframe === iframe) frame.mode = button.dataset.mode;
        });
        push();
      });
    });
  }

  /* ---------- top bar actions ---------- */

  function initActions() {
    els.sameFont.addEventListener("change", function () {
      if (els.sameFont.checked) {
        draft.fonts.heading = "";
      } else if (!draft.fonts.heading) {
        draft.fonts.heading = draft.fonts.body;
      }
      renderFonts();
      syncSpecimen();
      changed();
    });

    els.addFont.addEventListener("click", addFont);
    els.fontStack.addEventListener("keydown", function (event) {
      if (event.key === "Enter") addFont();
    });

    els.saveBtn.addEventListener("click", function () {
      Theme.save(draft);
      saved = clone(draft);
      Theme.apply(draft);
      syncStatus();
      syncFieldStates();
      // What's live just moved, so the ✓ marks have to follow it.
      markActivePalettes();
      renderFonts();
      syncOpenSite();
      syncStudioUrl();
    });

    els.resetBtn.addEventListener("click", function () {
      var defaults = Theme.defaults();
      draft.light = defaults.light;
      draft.dark = defaults.dark;
      draft.fonts = defaults.fonts;
      syncFields();
      renderFonts();
      syncSpecimen();
      changed();
    });

    els.exportBtn.addEventListener("click", function () {
      els.exportCss.value = Theme.toCss(draft);
      els.exportModal.hidden = false;
      els.copyBtn.textContent = "Copy to clipboard";
    });

    function closeModal() { els.exportModal.hidden = true; }

    els.exportClose.addEventListener("click", closeModal);
    els.exportModal.addEventListener("click", function (event) {
      if (event.target === els.exportModal) closeModal();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !els.exportModal.hidden) closeModal();
    });

    els.copyBtn.addEventListener("click", function () {
      els.exportCss.select();
      var done = function () { els.copyBtn.textContent = "Copied ✓"; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(els.exportCss.value).then(done, function () {
          document.execCommand("copy");
          done();
        });
      } else {
        document.execCommand("copy");
        done();
      }
    });

    window.addEventListener("beforeunload", function (event) {
      if (!isDirty()) return;
      event.preventDefault();
      event.returnValue = "";
    });
  }

  /* ---------- boot ---------- */

  document.querySelectorAll("iframe[data-preview]").forEach(function (iframe) {
    frames.push({ iframe: iframe, mode: iframe.dataset.preview, ready: false });
    iframe.addEventListener("load", fitFrames);
  });

  els.banner.hidden = Theme.storageAvailable();

  buildFields("light");
  buildFields("dark");
  syncFieldStates();
  renderContrast("light");
  renderContrast("dark");
  renderPalettes();
  renderFonts();
  syncSpecimen();
  syncStatus();
  syncOpenSite();
  syncStudioUrl();
  initSearch();
  initTabs();
  initModeSwitch();
  initActions();

  fitFrames();
  window.addEventListener("resize", fitFrames);
})();
