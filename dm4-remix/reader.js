/* Reader settings: theme (system/light/dark), text size, line spacing,
   letter spacing and word spacing. Settings are saved in localStorage and
   applied on every page. Load this in <head>, without defer, so the saved
   theme is applied before the page first paints. */
(function () {
  var KEY = "dm4-reader";
  var root = document.documentElement;

  var DEFAULTS = {
    theme: "system",
    fontScale: 1,
    lineHeight: 1.7,
    letterSpacing: 0,
    wordSpacing: 0
  };

  var SLIDERS = [
    { key: "fontScale", label: "Text size", min: 0.8, max: 1.6, step: 0.1,
      show: function (v) { return Math.round(v * 100) + "%"; } },
    { key: "lineHeight", label: "Line spacing", min: 1.3, max: 2.5, step: 0.1,
      show: function (v) { return v.toFixed(1); } },
    { key: "letterSpacing", label: "Letter spacing", min: 0, max: 0.12, step: 0.02,
      show: function (v) { return v ? "+" + Math.round(v * 100) + "%" : "Normal"; } },
    { key: "wordSpacing", label: "Word spacing", min: 0, max: 0.5, step: 0.1,
      show: function (v) { return v ? "+" + Math.round(v * 100) + "%" : "Normal"; } }
  ];

  var THEMES = [
    { value: "system", label: "Auto" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" }
  ];

  function load() {
    var settings = {};
    for (var k in DEFAULTS) settings[k] = DEFAULTS[k];
    try {
      var saved = JSON.parse(localStorage.getItem(KEY));
      if (saved) {
        for (var s in DEFAULTS) {
          if (typeof saved[s] === typeof DEFAULTS[s]) settings[s] = saved[s];
        }
      }
    } catch (e) {}
    return settings;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch (e) {}
  }

  function apply() {
    if (settings.theme === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", settings.theme);
    }
    root.style.setProperty("--font-scale", settings.fontScale);
    root.style.setProperty("--line-height", settings.lineHeight);
    root.style.setProperty("--letter-spacing", settings.letterSpacing);
    root.style.setProperty("--word-spacing", settings.wordSpacing);
  }

  var settings = load();
  apply();

  function build() {
    var wrap = document.createElement("div");
    wrap.className = "reader";

    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "reader-toggle";
    toggle.textContent = "Aa";
    toggle.title = "Reading settings";
    toggle.setAttribute("aria-label", "Reading settings");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "reader-panel");

    var panel = document.createElement("div");
    panel.className = "reader-panel";
    panel.id = "reader-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Reading settings");
    panel.hidden = true;

    var themeSet = document.createElement("fieldset");
    var legend = document.createElement("legend");
    legend.textContent = "Theme";
    var themes = document.createElement("div");
    themes.className = "reader-themes";
    var themeButtons = THEMES.map(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = t.label;
      b.addEventListener("click", function () {
        settings.theme = t.value;
        update();
      });
      themes.appendChild(b);
      return { value: t.value, el: b };
    });
    themeSet.appendChild(legend);
    themeSet.appendChild(themes);
    panel.appendChild(themeSet);

    var sliders = SLIDERS.map(function (def) {
      var field = document.createElement("div");
      field.className = "reader-field";
      var id = "reader-" + def.key;
      var label = document.createElement("label");
      label.htmlFor = id;
      label.appendChild(document.createTextNode(def.label));
      var out = document.createElement("output");
      out.htmlFor = id;
      label.appendChild(out);
      var input = document.createElement("input");
      input.type = "range";
      input.id = id;
      input.min = def.min;
      input.max = def.max;
      input.step = def.step;
      input.addEventListener("input", function () {
        settings[def.key] = parseFloat(input.value);
        update();
      });
      field.appendChild(label);
      field.appendChild(input);
      panel.appendChild(field);
      return { def: def, input: input, out: out };
    });

    var reset = document.createElement("button");
    reset.type = "button";
    reset.className = "reader-reset";
    reset.textContent = "Reset to defaults";
    reset.addEventListener("click", function () {
      for (var k in DEFAULTS) settings[k] = DEFAULTS[k];
      update();
    });
    panel.appendChild(reset);

    function sync() {
      themeButtons.forEach(function (b) {
        b.el.setAttribute("aria-pressed", String(b.value === settings.theme));
      });
      sliders.forEach(function (s) {
        var v = settings[s.def.key];
        s.input.value = v;
        s.out.textContent = s.def.show(v);
      });
    }

    function update() {
      apply();
      save();
      sync();
    }

    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    }

    toggle.addEventListener("click", function () {
      setOpen(panel.hidden);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) {
        setOpen(false);
        toggle.focus();
      }
    });
    document.addEventListener("click", function (e) {
      if (!panel.hidden && !wrap.contains(e.target)) setOpen(false);
    });

    // Keep other open tabs in step when settings change in one of them.
    window.addEventListener("storage", function (e) {
      if (e.key === KEY) {
        settings = load();
        apply();
        sync();
      }
    });

    sync();
    wrap.appendChild(panel);
    wrap.appendChild(toggle);
    document.body.appendChild(wrap);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
