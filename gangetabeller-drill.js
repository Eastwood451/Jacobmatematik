/* Lille, statisk træningsværktøj til /gangetabeller/. Ingen login, ingen netværkskald. */
(function (root) {
  "use strict";

  var ROUND_SIZE = 10;
  var MAX_TRIES = 3;

  function buildRound(table, random) {
    var n = Number(table);
    if (!Number.isInteger(n) || n < 1 || n > 10) {
      throw new Error("Ugyldig tabel");
    }
    var roll = typeof random === "function" ? random : Math.random;
    var items = [];
    var i;
    for (i = 1; i <= ROUND_SIZE; i++) {
      items.push({ a: n, b: i, product: n * i });
    }
    for (i = items.length - 1; i > 0; i--) {
      var j = Math.floor(roll() * (i + 1));
      var tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  function parseAnswer(raw) {
    if (raw == null) return null;
    var text = String(raw).trim().replace(",", ".");
    if (text === "" || !/^-?\d+$/.test(text)) return null;
    return Number(text);
  }

  function check(answer, expected) {
    return Number(answer) === Number(expected);
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === "className") node.className = attrs[key];
      else if (key === "text") node.textContent = attrs[key];
      else if (key.indexOf("on") === 0 && typeof attrs[key] === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), attrs[key]);
      } else if (attrs[key] === false || attrs[key] == null) {
        /* skip */
      } else if (attrs[key] === true) {
        node.setAttribute(key, "");
      } else {
        node.setAttribute(key, String(attrs[key]));
      }
    });
    (children || []).forEach(function (child) {
      if (child != null) node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  function mount(rootEl) {
    if (!rootEl) return null;
    var state = { table: 2, items: [], index: 0, correct: 0, tries: 0, done: false };

    function current() {
      return state.items[state.index];
    }

    function startRound(table) {
      state.table = table;
      state.items = buildRound(table);
      state.index = 0;
      state.correct = 0;
      state.tries = 0;
      state.done = false;
      render();
      var input = rootEl.querySelector("#lp-drill-answer");
      if (input) input.focus();
    }

    function submit(raw) {
      if (state.done) return { status: "done" };
      var item = current();
      if (!item) return { status: "done" };
      var answer = parseAnswer(raw);
      if (answer == null) return { status: "invalid" };
      if (check(answer, item.product)) {
        state.correct += 1;
        state.tries = 0;
        state.index += 1;
        if (state.index >= state.items.length) state.done = true;
        return { status: "correct", item: item };
      }
      state.tries += 1;
      if (state.tries >= MAX_TRIES) {
        state.tries = 0;
        state.index += 1;
        if (state.index >= state.items.length) state.done = true;
        return { status: "revealed", item: item };
      }
      return { status: "wrong", item: item, remaining: MAX_TRIES - state.tries };
    }

    function renderPicker() {
      var frag = document.createDocumentFragment();
      frag.appendChild(el("p", { className: "lp-drill-label", id: "lp-drill-table-label", text: "Vælg tabel" }));
      var list = el("div", { className: "lp-drill-tables", role: "group", "aria-labelledby": "lp-drill-table-label" });
      for (var n = 1; n <= 10; n++) {
        list.appendChild(el("button", {
          type: "button",
          className: "lp-drill-table" + (n === state.table && state.items.length ? " is-active" : ""),
          "data-table": String(n),
          "aria-pressed": n === state.table && state.items.length ? "true" : "false",
          text: String(n)
        }));
      }
      frag.appendChild(list);
      return frag;
    }

    function renderQuestion() {
      var item = current();
      var wrap = el("div", { className: "lp-drill-play" });
      wrap.appendChild(el("p", { className: "lp-drill-progress", text: "Opgave " + (state.index + 1) + " af " + state.items.length + " · " + state.table + "-tabellen" }));
      wrap.appendChild(el("p", { className: "lp-drill-q", id: "lp-drill-question" }, [
        el("span", { text: item.a + " × " + item.b + " = " })
      ]));
      var form = el("form", { className: "lp-drill-form", id: "lp-drill-form" });
      form.appendChild(el("label", { className: "visually-hidden", for: "lp-drill-answer", text: "Dit svar" }));
      form.appendChild(el("input", {
        id: "lp-drill-answer",
        className: "lp-drill-input",
        type: "text",
        inputmode: "numeric",
        autocomplete: "off",
        "aria-describedby": "lp-drill-question lp-drill-feedback",
        "aria-label": "Svar på " + item.a + " gange " + item.b
      }));
      form.appendChild(el("button", { type: "submit", className: "lp-btn", text: "Tjek" }));
      wrap.appendChild(form);
      wrap.appendChild(el("p", { className: "lp-drill-feedback", id: "lp-drill-feedback", "aria-live": "polite" }));
      return wrap;
    }

    function renderDone() {
      var wrap = el("div", { className: "lp-drill-done" });
      wrap.appendChild(el("p", { className: "lp-drill-score", text: "Færdig! Du fik " + state.correct + " ud af " + state.items.length + " rigtige i " + state.table + "-tabellen." }));
      var actions = el("div", { className: "lp-drill-actions" });
      actions.appendChild(el("button", { type: "button", className: "lp-btn", "data-retry": "1", text: "Træn igen" }));
      actions.appendChild(el("a", { className: "lp-btn secondary", href: "/?start=multiplication", text: "Åbn den fulde øvelse" }));
      wrap.appendChild(actions);
      return wrap;
    }

    function renderIdle() {
      var wrap = el("div", { className: "lp-drill-idle" });
      wrap.appendChild(el("p", { text: "Tryk på en tabel, og få 10 opgaver. Du får svar med det samme." }));
      return wrap;
    }

    function render() {
      rootEl.innerHTML = "";
      rootEl.appendChild(renderPicker());
      if (!state.items.length) rootEl.appendChild(renderIdle());
      else if (state.done) rootEl.appendChild(renderDone());
      else rootEl.appendChild(renderQuestion());
    }

    rootEl.addEventListener("click", function (event) {
      var tableBtn = event.target.closest("[data-table]");
      if (tableBtn) {
        startRound(Number(tableBtn.getAttribute("data-table")));
        return;
      }
      if (event.target.closest("[data-retry]")) {
        startRound(state.table);
      }
    });

    rootEl.addEventListener("submit", function (event) {
      if (!event.target.closest("#lp-drill-form")) return;
      event.preventDefault();
      var input = rootEl.querySelector("#lp-drill-answer");
      var feedback = rootEl.querySelector("#lp-drill-feedback");
      var result = submit(input ? input.value : "");
      if (result.status === "invalid") {
        if (feedback) {
          feedback.dataset.ok = "0";
          feedback.textContent = "Skriv et helt tal, og prøv igen.";
        }
        if (input) input.focus();
        return;
      }
      if (result.status === "wrong") {
        if (feedback) {
          feedback.dataset.ok = "0";
          feedback.textContent = "Ikke helt. Prøv igen – du har " + result.remaining + " forsøg tilbage.";
        }
        if (input) {
          input.select();
          input.focus();
        }
        return;
      }
      render();
      if (result.status === "correct" && !state.done) {
        var ok = rootEl.querySelector("#lp-drill-feedback");
        if (ok) {
          ok.dataset.ok = "1";
          ok.textContent = "Rigtigt! Næste stykke:";
        }
      }
      if (result.status === "revealed") {
        var note = rootEl.querySelector("#lp-drill-feedback") || rootEl.querySelector(".lp-drill-score");
        if (note && !state.done) {
          note.dataset.ok = "0";
          note.textContent = "Svaret var " + result.item.product + ". Næste stykke:";
        } else if (state.done) {
          var score = rootEl.querySelector(".lp-drill-score");
          if (score) {
            score.textContent = "Svaret på det sidste stykke var " + result.item.product + ". " + score.textContent;
          }
        }
      }
      var next = rootEl.querySelector("#lp-drill-answer");
      if (next) next.focus();
    });

    render();
    return state;
  }

  function bindPrint(selector) {
    var buttons = document.querySelectorAll(selector || "[data-print-table]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener("click", function () {
        window.print();
      });
    });
  }

  var api = {
    ROUND_SIZE: ROUND_SIZE,
    MAX_TRIES: MAX_TRIES,
    buildRound: buildRound,
    parseAnswer: parseAnswer,
    check: check,
    mount: mount,
    bindPrint: bindPrint
  };

  root.GangetabelDrill = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

if (typeof document !== "undefined") {
  function initGangetabelDrill() {
    var api = globalThis.GangetabelDrill;
    if (!api) return;
    var app = document.getElementById("lp-drill-app");
    if (app && !app.getAttribute("data-mounted")) {
      api.mount(app);
      app.setAttribute("data-mounted", "1");
    }
    api.bindPrint();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initGangetabelDrill);
  else initGangetabelDrill();
}
