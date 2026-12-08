/*
  FairCall – "I'm giving feedback" mode: a zero-text feedback card.
  The manager only taps. The app builds a SMART goal and a card for the junior.
  Separate from app.js, so the decision app stays unchanged.
*/
(function () {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const CHOICES = {
    verdict: [["ship", "Ship it"], ["tweak", "Small tweak"], ["redo", "Start over"]],
    priority: [["optional", "Optional"], ["must", "Must fix"]],
    what: [["Numbers/data", "Numbers/data"], ["Structure", "Structure"], ["Wording", "Wording"], ["Design", "Design"], ["Missing part", "Missing part"]],
    day: [["Today", "Today"], ["Tomorrow", "Tomorrow"], ["Friday", "Friday"], ["Next week", "Next week"]],
    time: [["12:00", "12:00"], ["17:00", "17:00"]],
  };
  const fb = { verdict: null, priority: null, what: null, day: null, time: null, where: "" };

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }

  function label(field) {
    const found = CHOICES[field].find(([value]) => value === fb[field]);
    return found ? found[1] : "…";
  }

  // Build the tap chips
  document.querySelectorAll(".chips[data-field]").forEach((box) => {
    const field = box.dataset.field;
    box.innerHTML = CHOICES[field].map(([value, text]) =>
      `<label class="chip"><input type="radio" name="fb-${field}" value="${value}"><span>${text}</span></label>`
    ).join("");
  });

  function smartTiles() {
    const where = fb.where.trim();
    const what = fb.what === "Missing part"
      ? "Add the missing part in " + where + "."
      : "Change the " + (fb.what || "").toLowerCase() + " in " + where + ".";
    let achievable = "";
    let warn = false;
    if (fb.verdict === "tweak") achievable = "One change.";
    if (fb.verdict === "redo" && fb.day === "Today") {
      achievable = "⚠️ A full redo by today may not be achievable. Pick a later deadline.";
      warn = true;
    } else if (fb.verdict === "redo" && fb.day) {
      achievable = "One new version, with time to make it.";
    }
    return [
      { key: "S", name: "Specific", text: fb.what && where ? what : "", from: "What + Where", need: "Tap What and write Where." },
      {
        key: "M", name: "Measurable",
        text: fb.verdict === "tweak" ? "Done when only this part has changed."
          : fb.verdict === "redo" ? "Done when a new version is ready for review." : "",
        from: "Verdict", need: "Tap a verdict.",
      },
      { key: "A", name: "Achievable", text: achievable, warn, from: "Verdict + Deadline", need: "Tap a verdict and a day." },
      {
        key: "R", name: "Relevant",
        text: fb.priority === "must" ? "Required before this can be sent."
          : fb.priority === "optional" ? "Nice to have, only if there is time." : "",
        from: "Priority", need: "Tap a priority.",
      },
      { key: "T", name: "Time-bound", text: fb.day && fb.time ? "By " + fb.day + " " + fb.time + "." : "", from: "Deadline", need: "Tap a day and a time." },
    ];
  }

  function update() {
    const ship = fb.verdict === "ship";
    document.querySelectorAll(".fb-more").forEach((el) => { el.hidden = ship; });
    $("#fb-ship").hidden = !ship;
    $("#smart-tiles").hidden = ship;
    $("#smart-score").hidden = ship;

    const tiles = smartTiles();
    const score = tiles.filter((t) => t.text && !t.warn).length;
    $("#smart-score").textContent = score + "/5";
    $("#smart-tiles").innerHTML = tiles.map((t) => {
      const state = !t.text ? "empty" : t.warn ? "warn" : "ok";
      return `<div class="smart-tile ${state}">
        <div><b>${t.key}</b><span class="smart-name">${t.name}</span></div>
        <p>${esc(t.text || t.need)}</p>
        <small>${t.text ? "Filled by: " + t.from : "Not filled yet"}</small>
      </div>`;
    }).join("");

    const where = fb.where.trim();
    const ready = ship || Boolean(fb.verdict && fb.priority && fb.what && where && fb.day && fb.time);
    let card;
    if (ship) {
      card = "VERDICT: Ship it → ✅ Ship it. Nothing to change.";
    } else {
      card = "VERDICT: " + label("verdict") +
        " · PRIORITY: " + label("priority") +
        " · CHANGE: " + (fb.what || "…") + " in " + (where || "…") +
        " · BY: " + (fb.day && fb.time ? fb.day + " " + fb.time : "…") +
        " → SMART goal: " + (ready ? tiles.map((t) => t.text).join(" ") : "…");
    }
    $("#fb-card").textContent = card;
    $("#fb-copy").disabled = !ready;
    $("#fb-copy").textContent = "Copy card";
    $("#fb-hint").textContent = ready ? "" : "Tap Verdict, Priority, What and Deadline, and write Where, to finish.";
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      // Try the older way below.
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    area.remove();
    return ok;
  }

  $("#give-mode").addEventListener("change", (event) => {
    const input = event.target;
    if (input.type === "radio" && input.name.startsWith("fb-")) {
      fb[input.name.slice(3)] = input.value;
      update();
    }
  });

  $("#fb-where").addEventListener("input", (event) => {
    fb.where = event.target.value;
    update();
  });

  $("#fb-copy").addEventListener("click", async () => {
    const ok = await copyText($("#fb-card").textContent);
    const button = $("#fb-copy");
    button.textContent = ok ? "Copied!" : "Could not copy";
    setTimeout(() => { button.textContent = "Copy card"; }, 2000);
  });

  // The two-option switch at the top
  function setMode(mode) {
    const give = mode === "give";
    document.querySelectorAll(".mode-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    $("nav.steps").hidden = give;
    $("#decide-mode").hidden = give;
    $(".top-actions").hidden = give;
    $("#give-mode").hidden = !give;
    window.scrollTo(0, 0);
  }

  $(".mode-bar").addEventListener("click", (event) => {
    const button = event.target.closest("[data-mode]");
    if (button) setMode(button.dataset.mode);
  });

  update();
})();
