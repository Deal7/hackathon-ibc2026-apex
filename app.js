/*
  FairCall v1
  Plain JavaScript: no frameworks, no network requests.
  All data is saved only in this browser (localStorage).
*/
(function () {
  "use strict";

  const STORAGE_KEY = "faircall-v1";
  const LIMITS = { options: [2, 6], criteria: [1, 6], members: [2, 8] }; // [min, max]
  const WORDS = {
    options: { one: "option", label: "Option" },
    criteria: { one: "criterion", label: "Criterion" },
    members: { one: "person", label: "Person" },
  };
  const WEIGHT_WORDS = { 1: "a little important", 2: "important", 3: "very important" };
  const KINDS = ["routine", "new"];
  const KNOWLEDGE = ["certainty", "risk", "uncertainty"];
  const TEST_TIP = "🧪 Start with a small, reversible test, not the full plan.";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  let state = load();

  /* ---------- Small helpers ---------- */

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }

  function clean(text) {
    return String(text || "").trim();
  }

  function uid(prefix) {
    return prefix + Math.random().toString(36).slice(2, 10);
  }

  // Averages and scores are kept in hundredths (4.6 -> 460),
  // so every sum shown on the Result screen is exact.
  function fmt(hundredths) {
    return (hundredths / 100).toFixed(2);
  }

  function joinNames(names) {
    if (names.length < 2) return names.join("");
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  /* ---------- Data ---------- */

  function exampleState() {
    const options = [
      { id: "o1", name: "Latvia", chance: 70 },
      { id: "o2", name: "Poland", chance: 50 },
      { id: "o3", name: "Germany", chance: 30 },
    ];
    const criteria = [
      { id: "c1", name: "Cost", weight: 3 },
      { id: "c2", name: "Speed", weight: 1 },
      { id: "c3", name: "Market size", weight: 2 },
    ];
    const members = ["Ana", "Ben", "Chen", "Dalia", "Emre"].map((name, i) => ({ id: "m" + (i + 1), name }));

    // Invented scores. Each list is: Ana, Ben, Chen, Dalia, Emre.
    const invented = {
      o1: { c1: [5, 5, 4, 5, 4], c2: [4, 5, 4, 5, 4], c3: [1, 2, 2, 1, 2] }, // Latvia: cheap and fast, small market
      o2: { c1: [4, 3, 4, 4, 4], c2: [3, 4, 3, 4, 3], c3: [4, 4, 5, 4, 4] }, // Poland: good at everything
      o3: { c1: [2, 1, 2, 2, 2], c2: [2, 2, 3, 2, 2], c3: [5, 5, 5, 4, 5] }, // Germany: big market, costly and slow
    };
    const scores = {};
    members.forEach((m, i) => {
      scores[m.id] = {};
      options.forEach((o) => {
        scores[m.id][o.id] = {};
        criteria.forEach((c) => { scores[m.id][o.id][c.id] = invented[o.id][c.id][i]; });
      });
    });

    return {
      isExample: true,
      kind: "new",
      knowledge: "risk",
      rule: { who: "", what: "", when: "" },
      question: "Which country do we launch in first?",
      options,
      criteria,
      members,
      scores,
      step: 0,
      activeMember: members[0].id,
      devil: null,
    };
  }

  function newItem(kind) {
    const item = { id: uid(kind.charAt(0)), name: "" };
    if (kind === "criteria") item.weight = 2;
    if (kind === "options") item.chance = 50;
    return item;
  }

  function emptyState() {
    return {
      isExample: false,
      kind: null,
      knowledge: null,
      rule: { who: "", what: "", when: "" },
      question: "",
      options: [newItem("options"), newItem("options")],
      criteria: [newItem("criteria")],
      members: [newItem("members"), newItem("members"), newItem("members")],
      scores: {},
      step: 0,
      activeMember: null,
      devil: null,
    };
  }

  function isValidState(s) {
    const listOk = (kind) => Array.isArray(s[kind]) &&
      s[kind].length >= LIMITS[kind][0] && s[kind].length <= LIMITS[kind][1] &&
      s[kind].every((x) => x && typeof x.id === "string" && typeof x.name === "string");
    return Boolean(s) && typeof s === "object" && typeof s.question === "string" &&
      listOk("options") && listOk("criteria") && listOk("members") &&
      s.criteria.every((c) => [1, 2, 3].includes(c.weight)) &&
      Boolean(s.scores) && typeof s.scores === "object";
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (isValidState(saved)) {
        // The old example had no decision type: load the new example instead.
        if (!("kind" in saved) && saved.isExample) return exampleState();
        return upgrade(saved);
      }
    } catch (err) {
      // No saved data, or the browser blocks storage. Use the example.
    }
    return exampleState();
  }

  // Fill in fields that older saved data does not have.
  function upgrade(s) {
    const old = !("kind" in s);
    if (!KINDS.includes(s.kind)) s.kind = old ? "new" : null;
    if (!KNOWLEDGE.includes(s.knowledge)) s.knowledge = old ? "certainty" : null;
    const rule = s.rule && typeof s.rule === "object" ? s.rule : {};
    s.rule = { who: String(rule.who || ""), what: String(rule.what || ""), when: String(rule.when || "") };
    s.options.forEach((o) => {
      if (!Number.isInteger(o.chance) || o.chance < 10 || o.chance > 90) o.chance = 50;
    });
    return s;
  }

  function typeReady() {
    return state.kind === "new" && KNOWLEDGE.includes(state.knowledge);
  }

  function isRisk() {
    return state.kind === "new" && state.knowledge === "risk";
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Storage is full or blocked. The app still works until the page is closed.
    }
  }

  /* ---------- Scores ---------- */

  function getScore(memberId, optionId, criterionId) {
    const byMember = state.scores[memberId] || {};
    const byOption = byMember[optionId] || {};
    const value = byOption[criterionId];
    return Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
  }

  function setScore(memberId, optionId, criterionId, value) {
    const byMember = (state.scores[memberId] = state.scores[memberId] || {});
    const byOption = (byMember[optionId] = byMember[optionId] || {});
    byOption[criterionId] = value;
  }

  function progress(member) {
    let done = 0;
    state.options.forEach((o) => {
      state.criteria.forEach((c) => {
        if (getScore(member.id, o.id, c.id) !== null) done += 1;
      });
    });
    const total = state.options.length * state.criteria.length;
    return { done, total, finished: done === total };
  }

  function countScores(kind, id) {
    let count = 0;
    state.members.forEach((m) => {
      state.options.forEach((o) => {
        state.criteria.forEach((c) => {
          const match = (kind === "members" && m.id === id) ||
            (kind === "options" && o.id === id) ||
            (kind === "criteria" && c.id === id);
          if (match && getScore(m.id, o.id, c.id) !== null) count += 1;
        });
      });
    });
    return count;
  }

  function deleteScores(kind, id) {
    if (kind === "members") {
      delete state.scores[id];
      return;
    }
    Object.values(state.scores).forEach((byOption) => {
      if (!byOption) return;
      if (kind === "options") {
        delete byOption[id];
      } else {
        Object.values(byOption).forEach((byCriterion) => { if (byCriterion) delete byCriterion[id]; });
      }
    });
  }

  /* ---------- The decision matrix ---------- */

  // Weighted score = Σ(average score × weight) ÷ Σ weights
  function computeResult(members = state.members) {
    const criteria = state.criteria;
    const totalWeight = criteria.reduce((sum, c) => sum + c.weight, 0);
    const risk = isRisk();

    const rows = state.options.map((option) => {
      const cells = criteria.map((c) => {
        let sum = 0;
        let count = 0;
        members.forEach((m) => {
          const value = getScore(m.id, option.id, c.id);
          if (value !== null) {
            sum += value;
            count += 1;
          }
        });
        // Average in hundredths, rounded to 2 decimals.
        return { avg: count ? Math.round((sum * 100) / count) : null, count };
      });
      const complete = cells.every((cell) => cell.avg !== null);
      const weightedSum = complete ? cells.reduce((sum, cell, i) => sum + cell.avg * criteria[i].weight, 0) : null;
      const score = complete ? Math.round(weightedSum / totalWeight) : null;
      // Risk: expected value = weighted score × chance (chance in %, so ÷ 100).
      const chance = risk ? option.chance : null;
      const ev = complete && risk ? Math.round((score * option.chance) / 100) : null;
      const value = risk ? ev : score; // what decides the winner
      return { option, cells, weightedSum, score, chance, ev, value, complete, rank: null };
    });

    const ready = rows.every((row) => row.complete);
    const ranked = rows.filter((row) => row.complete).sort((a, b) => b.value - a.value);
    ranked.forEach((row) => { row.rank = 1 + ranked.filter((other) => other.value > row.value).length; });
    const winners = ready ? ranked.filter((row) => row.rank === 1) : [];
    const unfinished = members
      .map((member) => Object.assign({ member }, progress(member)))
      .filter((p) => !p.finished);

    return { rows, ranked, winners, ready, totalWeight, unfinished, risk };
  }

  /* ---------- Step 1: What kind of decision is this? ---------- */

  const RULE_PARTS = ["who", "what", "when"];

  function renderType() {
    $$('#screen-0 input[name="kind"]').forEach((r) => { r.checked = r.value === state.kind; });
    $$('#screen-0 input[name="knowledge"]').forEach((r) => { r.checked = r.value === state.knowledge; });
    $("#routine-box").hidden = state.kind !== "routine";
    $("#know-box").hidden = state.kind !== "new";
    // Routine decisions stop here: no "Next" button.
    $("#type-nav").hidden = state.kind !== "new";
    $("#type-next").disabled = !typeReady();
    RULE_PARTS.forEach((k) => {
      const input = $("#rule-" + k);
      if (input.value !== state.rule[k]) input.value = state.rule[k];
    });
    renderRule();
    renderKnowNote();
    updateStepNav();
  }

  function rulePart(key) {
    return clean(state.rule[key]).replace(/[.!]+$/, "") || "[" + key + "]";
  }

  function ruleText() {
    return "From now on, " + rulePart("who") + " decides " + rulePart("what") + " by " + rulePart("when") + ".";
  }

  function renderRule() {
    $("#rule-text").textContent = ruleText();
    $("#rule-copy").disabled = !RULE_PARTS.every((k) => clean(state.rule[k]));
    $("#rule-status").textContent = "";
  }

  function renderKnowNote() {
    const note = $("#know-note");
    const k = state.knowledge;
    note.hidden = !KNOWLEDGE.includes(k);
    note.classList.toggle("test", k === "uncertainty");
    if (k === "certainty") {
      note.textContent = "FairCall picks the option with the highest weighted score.";
    } else if (k === "risk") {
      note.textContent = "Next, give each option a “Chance it works” from 10% to 90%. " +
        "FairCall picks the highest expected value = weighted score × chance.";
    } else if (k === "uncertainty") {
      note.innerHTML = "<strong>" + esc(TEST_TIP) + "</strong><br>FairCall still shows which option your team likes most. Test that one first.";
    }
  }

  // Later steps are locked until the decision is "new and big" and the knowledge level is chosen.
  function updateStepNav() {
    const ready = typeReady();
    $$(".step-btn").forEach((btn) => { btn.disabled = Number(btn.dataset.step) > 0 && !ready; });
  }

  const screen0 = $("#screen-0");

  screen0.addEventListener("change", (event) => {
    const el = event.target;
    if (el.name === "kind" && KINDS.includes(el.value)) state.kind = el.value;
    else if (el.name === "knowledge" && KNOWLEDGE.includes(el.value)) state.knowledge = el.value;
    else return;
    save();
    renderType();
  });

  screen0.addEventListener("input", (event) => {
    const key = event.target.id.replace("rule-", "");
    if (!event.target.classList.contains("rule-input") || !RULE_PARTS.includes(key)) return;
    state.rule[key] = event.target.value;
    save();
    renderRule();
  });

  $("#rule-copy").addEventListener("click", async () => {
    const ok = await copyText(ruleText());
    $("#rule-status").textContent = ok
      ? "Copied. Paste it into your group chat."
      : "Could not copy. Please select the text and copy it.";
  });

  /* ---------- Step 2: Frame the decision ---------- */

  function renderFrame() {
    $("#question").value = state.question;
    $("#chance-hint").hidden = !isRisk();
    ["options", "criteria", "members"].forEach(renderList);
  }

  function renderList(kind) {
    const list = state[kind];
    const [min, max] = LIMITS[kind];
    $("#" + kind + "-list").innerHTML = list.map((item, i) => rowHtml(kind, item, i, list.length > min)).join("");
    $("#add-" + kind).disabled = list.length >= max;
  }

  function rowHtml(kind, item, index, canRemove) {
    const words = WORDS[kind];
    const n = index + 1;
    const weight = kind !== "criteria" ? "" : `
      <div class="seg" role="radiogroup" aria-label="Weight">
        ${[1, 2, 3].map((w) => `
          <label class="seg-btn" title="${w} = ${WEIGHT_WORDS[w]}">
            <input type="radio" name="weight-${item.id}" value="${w}" data-weight="${item.id}"${item.weight === w ? " checked" : ""}>
            <span>${w}</span>
          </label>`).join("")}
      </div>`;
    const row = `
      <div class="row">
        <input type="text" class="name-input" data-kind="${kind}" data-id="${item.id}"
          value="${esc(item.name)}" placeholder="${words.label} ${n}" aria-label="${words.label} ${n}"
          maxlength="40" autocomplete="off">
        ${weight}
        <button type="button" class="icon-btn" data-remove="${kind}" data-id="${item.id}"
          aria-label="Remove ${words.one} ${n}" title="Remove"${canRemove ? "" : " disabled"}>×</button>
      </div>`;
    if (kind !== "options" || !isRisk()) return row;
    return `<div class="row-group">${row}
        <label class="chance-row">
          <span>Chance it works</span>
          <input type="range" min="10" max="90" step="5" value="${item.chance}" data-chance="${item.id}"
            aria-label="Chance that option ${n} works">
          <output id="chance-${item.id}">${item.chance}%</output>
        </label>
      </div>`;
  }

  function validateFrame() {
    const errors = [];
    const invalid = new Set();
    if (!clean(state.question)) {
      errors.push("Write the question.");
      invalid.add("question");
    }
    checkNames("options", "Give every option a name.", "Two options have the same name.", errors, invalid);
    checkNames("criteria", "Give every criterion a name.", "Two criteria have the same name.", errors, invalid);
    checkNames("members", "Write a name for every person.", "Two people have the same name.", errors, invalid);
    return { ok: errors.length === 0, errors, invalid };
  }

  function checkNames(kind, emptyText, sameText, errors, invalid) {
    const seen = new Map();
    let empty = false;
    let same = false;
    state[kind].forEach((item) => {
      const key = clean(item.name).toLowerCase();
      if (!key) {
        empty = true;
        invalid.add(item.id);
      } else if (seen.has(key)) {
        same = true;
        invalid.add(item.id);
        invalid.add(seen.get(key));
      } else {
        seen.set(key, item.id);
      }
    });
    if (empty) errors.push(emptyText);
    if (same) errors.push(sameText);
  }

  function showFrameErrors(check, moveFocus) {
    const box = $("#frame-errors");
    $$("#screen-1 .invalid").forEach((el) => {
      el.classList.remove("invalid");
      el.removeAttribute("aria-invalid");
    });
    if (check.ok) {
      box.hidden = true;
      box.innerHTML = "";
      box.dataset.key = "";
      return;
    }
    const key = check.errors.join("|");
    if (box.dataset.key !== key) {
      // Only rewrite the box when the list changes, so screen readers do not repeat it on every key.
      box.innerHTML = "<strong>Please fix this first:</strong><ul>" +
        check.errors.map((text) => "<li>" + esc(text) + "</li>").join("") + "</ul>";
      box.dataset.key = key;
    }
    box.hidden = false;
    let first = null;
    check.invalid.forEach((id) => {
      const el = id === "question" ? $("#question") : $('#screen-1 .name-input[data-id="' + id + '"]');
      if (!el) return;
      el.classList.add("invalid");
      el.setAttribute("aria-invalid", "true");
      if (!first) first = el;
    });
    if (moveFocus && first) first.focus();
  }

  function refreshErrors() {
    if (!$("#frame-errors").hidden) showFrameErrors(validateFrame(), false);
  }

  function addItem(kind) {
    if (state[kind].length >= LIMITS[kind][1]) return;
    state[kind].push(newItem(kind));
    save();
    renderList(kind);
    const inputs = $$("#" + kind + "-list .name-input");
    inputs[inputs.length - 1].focus();
  }

  function removeItem(kind, id) {
    const list = state[kind];
    const index = list.findIndex((item) => item.id === id);
    if (index < 0 || list.length <= LIMITS[kind][0]) return;
    if (countScores(kind, id) > 0) {
      const name = clean(list[index].name);
      const what = name ? "“" + name + "”" : "this " + WORDS[kind].one;
      if (!window.confirm("Remove " + what + "? All scores for " + what + " will be deleted too.")) return;
    }
    list.splice(index, 1);
    deleteScores(kind, id);
    if (kind === "members" && state.activeMember === id) state.activeMember = null;
    save();
    renderList(kind);
    const inputs = $$("#" + kind + "-list .name-input");
    inputs[Math.min(index, inputs.length - 1)].focus();
    refreshErrors();
  }

  const screen1 = $("#screen-1");

  screen1.addEventListener("input", (event) => {
    const el = event.target;
    if (el.id === "question") {
      state.question = el.value;
    } else if (el.classList.contains("name-input")) {
      const item = state[el.dataset.kind].find((x) => x.id === el.dataset.id);
      if (!item) return;
      item.name = el.value;
    } else if (el.dataset.chance) {
      const option = state.options.find((o) => o.id === el.dataset.chance);
      if (!option) return;
      option.chance = Math.min(90, Math.max(10, Number(el.value)));
      $("#chance-" + option.id).textContent = option.chance + "%";
    } else {
      return;
    }
    save();
    refreshErrors();
  });

  screen1.addEventListener("change", (event) => {
    const el = event.target;
    if (!el.dataset.weight) return;
    const criterion = state.criteria.find((c) => c.id === el.dataset.weight);
    if (criterion) {
      criterion.weight = Number(el.value);
      save();
    }
  });

  screen1.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove]");
    if (remove) removeItem(remove.dataset.remove, remove.dataset.id);
    const add = event.target.closest("[data-add]");
    if (add) addItem(add.dataset.add);
  });

  /* ---------- Step 3: Score (blind, one person at a time) ---------- */

  let voteView = "status"; // "status" | "form" | "devil"
  let pass = null; // who the phone is being passed to

  function memberById(id) {
    return state.members.find((m) => m.id === id) || null;
  }

  function activeMember() {
    return memberById(state.activeMember) || state.members[0];
  }

  function waitingMembers() {
    return state.members.filter((m) => !progress(m).finished);
  }

  // One person's own weighted score for one option, in hundredths (null if not complete).
  function memberScore(member, option) {
    const totalWeight = state.criteria.reduce((sum, c) => sum + c.weight, 0);
    let sum = 0;
    for (const c of state.criteria) {
      const value = getScore(member.id, option.id, c.id);
      if (value === null) return null;
      sum += value * 100 * c.weight;
    }
    return Math.round(sum / totalWeight);
  }

  // The option this person likes most (by their own scores).
  function favourite(member) {
    let best = null;
    let bestScore = -1;
    state.options.forEach((o) => {
      const s = memberScore(member, o);
      if (s !== null && s > bestScore) {
        best = o;
        bestScore = s;
      }
    });
    return best;
  }

  // When everyone has scored, pick the devil's advocate at random (once).
  function ensureDevil() {
    if (waitingMembers().length) return null;
    if (!state.devil || !memberById(state.devil.memberId)) {
      const pick = state.members[Math.floor(Math.random() * state.members.length)];
      state.devil = { memberId: pick.id, text: "", against: null, saved: false };
      save();
    }
    return state.devil;
  }

  // Results stay hidden until everyone has scored and the devil's advocate has written.
  function resultsUnlocked() {
    return waitingMembers().length === 0 &&
      Boolean(state.devil && state.devil.saved && memberById(state.devil.memberId));
  }

  function renderScore() {
    $("#vote-status").hidden = voteView !== "status";
    $("#vote-form").hidden = voteView !== "form";
    $("#devil-form").hidden = voteView !== "devil";
    $("#score-nav").hidden = voteView !== "status";
    if (voteView === "status") renderVoteStatus();
    if (voteView === "form") {
      renderScoreForm();
      updateScoreStatus();
    }
    if (voteView === "devil") renderDevilForm();
  }

  function renderVoteStatus() {
    const waiting = waitingMembers();
    const count = state.members.length;
    $("#vote-list").innerHTML = state.members.map((m) => {
      const name = esc(clean(m.name));
      return progress(m).finished
        ? `<span class="member-tab done"><span class="member-name">${name}</span><span class="member-progress">✓ Scored, hidden</span></span>`
        : `<button type="button" class="member-tab" data-pass="${m.id}"><span class="member-name">${name}</span><span class="member-progress">🔒 Waiting</span></button>`;
    }).join("");
    $("#vote-summary").textContent = waiting.length
      ? (count - waiting.length) + " of " + count + " people have scored. Tap a name to pass the phone to that person."
      : "All " + count + " people have scored. Their scores stay hidden until the result.";

    const button = $("#score-next");
    delete button.dataset.pass;
    delete button.dataset.devil;
    const box = $("#devil-box");
    const devil = ensureDevil();
    if (waiting.length) {
      box.innerHTML = "";
      button.textContent = "Pass the phone to " + clean(waiting[0].name) + " 🔒";
      button.dataset.pass = waiting[0].id;
      return;
    }
    const name = clean(memberById(devil.memberId).name);
    if (!resultsUnlocked()) {
      box.innerHTML = `<div class="card devil-card">
          <h3>🎲 Devil's advocate: ${esc(name)}</h3>
          <p>FairCall picked ${esc(name)} at random. Before the result, ${esc(name)} writes the strongest argument against the option they like most.</p>
        </div>`;
      button.textContent = "Pass the phone to " + name + " 🔒";
      button.dataset.devil = devil.memberId;
    } else {
      box.innerHTML = `<div class="card devil-card">
          <h3>🎲 Devil's advocate: ${esc(name)} ✓</h3>
          <p>The argument is saved. Everyone reads it with the result.</p>
        </div>`;
      button.textContent = "See the result →";
    }
  }

  function renderScoreForm() {
    const member = activeMember();
    $("#scoring-name").textContent = clean(member.name);
    $("#score-form").innerHTML = state.criteria.map((c) => `
      <section class="card crit-card" aria-labelledby="crit-${c.id}">
        <h4 id="crit-${c.id}">${esc(clean(c.name))}</h4>
        ${state.options.map((o) => scoreRowHtml(member, o, c)).join("")}
      </section>`).join("");
  }

  function scoreRowHtml(member, option, criterion) {
    const value = getScore(member.id, option.id, criterion.id);
    const labelId = "label-" + option.id + "-" + criterion.id;
    return `
      <div class="score-row" role="radiogroup" aria-labelledby="${labelId} crit-${criterion.id}">
        <span class="score-label" id="${labelId}">${esc(clean(option.name))}</span>
        <div class="seg seg-score">
          ${[1, 2, 3, 4, 5].map((n) => `
            <label class="seg-btn">
              <input type="radio" name="score-${option.id}-${criterion.id}" value="${n}"
                data-option="${option.id}" data-criterion="${criterion.id}"${value === n ? " checked" : ""}>
              <span>${n}</span>
            </label>`).join("")}
        </div>
      </div>`;
  }

  function nextUnfinishedMember() {
    const list = state.members;
    const start = list.findIndex((m) => m.id === state.activeMember);
    for (let k = 1; k < list.length; k += 1) {
      const m = list[(start + k) % list.length];
      if (!progress(m).finished) return m;
    }
    return null;
  }

  function updateScoreStatus() {
    const p = progress(activeMember());
    $("#scoring-progress").textContent = p.finished
      ? "All " + p.total + " scores done. Tap “Done, hide my scores”."
      : p.done + " of " + p.total + " scores done.";
    $("#score-done").disabled = !p.finished;
  }

  function renderDevilForm() {
    const member = memberById(state.devil.memberId);
    const top = favourite(member);
    $("#devil-name").textContent = clean(member.name);
    $("#devil-top").textContent = top ? clean(top.name) : "";
    $("#devil-text").value = state.devil.text || "";
    updateDevilSave();
  }

  function updateDevilSave() {
    $("#devil-save").disabled = clean($("#devil-text").value).length < 15;
  }

  // The full-screen "Pass the phone to …" screen
  function openPass(kind, memberId) {
    const member = memberById(memberId);
    if (!member) return;
    pass = { kind, memberId };
    const name = clean(member.name);
    $("#pass-name").textContent = name;
    $("#pass-note").textContent = kind === "devil"
      ? name + ", you are the devil's advocate. Only you should look at the screen now."
      : "Only " + name + " should look at the screen now.";
    $("#pass-go").textContent = "I'm " + name + ", start";
    $("#vote-form").hidden = true;
    $("#devil-form").hidden = true;
    $("#score-form").innerHTML = "";
    $("#pass-screen").hidden = false;
    document.body.classList.add("locked");
    $("#pass-go").focus();
  }

  function closePass() {
    $("#pass-screen").hidden = true;
    document.body.classList.remove("locked");
    pass = null;
  }

  function cancelPass() {
    closePass();
    voteView = "status";
    renderScore();
  }

  $("#pass-go").addEventListener("click", () => {
    if (!pass) return;
    const current = pass;
    closePass();
    if (current.kind === "devil") {
      voteView = "devil";
    } else {
      state.activeMember = current.memberId;
      save();
      voteView = "form";
    }
    renderScore();
    window.scrollTo(0, 0);
    $("#title-2").focus({ preventScroll: true });
  });

  $("#pass-cancel").addEventListener("click", cancelPass);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("#pass-screen").hidden) cancelPass();
  });

  $("#vote-list").addEventListener("click", (event) => {
    const tab = event.target.closest("[data-pass]");
    if (tab) openPass("score", tab.dataset.pass);
  });

  $("#score-form").addEventListener("change", (event) => {
    const input = event.target;
    if (!input.dataset.option) return;
    setScore(state.activeMember, input.dataset.option, input.dataset.criterion, Number(input.value));
    save();
    updateScoreStatus();
  });

  $("#score-done").addEventListener("click", () => {
    if (!progress(activeMember()).finished) return;
    const next = nextUnfinishedMember();
    voteView = "status";
    renderScore();
    if (next) {
      openPass("score", next.id);
      return;
    }
    const devil = ensureDevil();
    if (devil && !devil.saved) openPass("devil", devil.memberId);
  });

  $("#devil-text").addEventListener("input", updateDevilSave);

  $("#devil-save").addEventListener("click", () => {
    const text = clean($("#devil-text").value);
    if (text.length < 15 || !state.devil) return;
    const top = favourite(memberById(state.devil.memberId));
    state.devil.text = text;
    state.devil.against = top ? top.id : null;
    state.devil.saved = true;
    save();
    voteView = "status";
    renderScore();
    window.scrollTo(0, 0);
  });

  $("#score-next").addEventListener("click", () => {
    const button = $("#score-next");
    if (button.dataset.pass) openPass("score", button.dataset.pass);
    else if (button.dataset.devil) openPass("devil", button.dataset.devil);
    else goTo(3);
  });

  /* ---------- Step 4: Result ---------- */

  function renderResult() {
    const result = computeResult();
    const criteria = state.criteria;
    const isWinner = (row) => result.winners.includes(row);
    const winClass = (row) => (isWinner(row) ? ' class="win"' : "");
    const badge = result.winners.length > 1 ? "Tie" : "Winner";

    // Warning when some people have not finished
    const warning = $("#result-warning");
    if (result.unfinished.length) {
      const names = result.unfinished
        .map((p) => esc(clean(p.member.name)) + " (" + p.done + " of " + p.total + ")")
        .join(", ");
      warning.innerHTML = "<strong>Not everyone has finished.</strong> Missing scores: " + names + ". " +
        (result.ready ? "The result can still change." : "Every option needs scores for every criterion.");
      warning.hidden = false;
    } else {
      warning.hidden = true;
    }

    $("#result-intro").textContent = result.risk
      ? "Each number is the team's average score. Expected value = weighted score × chance. The highest expected value wins."
      : "Each number is the team's average score. The highest weighted score wins.";
    $("#winner-box").innerHTML = winnerHtml(result);
    $("#type-note").innerHTML = state.knowledge === "uncertainty" ? `<p class="test-tip">${esc(TEST_TIP)}</p>` : "";
    $("#fair-warnings").innerHTML = fairnessWarnings(result).map((w) => `<p class="fair-warning">${esc(w)}</p>`).join("");
    $("#devil-note").innerHTML = devilNoteHtml();
    $("#voice-hint").textContent = "Each bar is one person's own weighted score (1 to 5). Every person counts the same: 1/" +
      state.members.length + " of the result." +
      (result.risk ? " The winner is the highest expected value (weighted score × chance)." : "");
    $("#voice-bars").innerHTML = voiceBarsHtml(result);

    // The matrix: criteria in rows, options in columns, weighted score at the bottom.
    const head = '<thead><tr><th scope="col">Criterion</th>' +
      result.rows.map((row) => `<th scope="col"${winClass(row)}>${esc(clean(row.option.name))}` +
        `${isWinner(row) ? `<span class="badge">${badge}</span>` : ""}</th>`).join("") +
      "</tr></thead>";
    const body = "<tbody>" + criteria.map((c, i) => "<tr>" +
      `<th scope="row">${esc(clean(c.name))}<span class="th-sub">weight ${c.weight}</span></th>` +
      result.rows.map((row) => `<td${winClass(row)}>${row.cells[i].avg === null ? "–" : fmt(row.cells[i].avg)}</td>`).join("") +
      "</tr>").join("") + "</tbody>";
    let foot = '<tfoot><tr><th scope="row">Weighted score</th>' +
      result.rows.map((row) => `<td${winClass(row)}>${row.score === null ? "–" : fmt(row.score)}</td>`).join("") +
      "</tr>";
    if (result.risk) {
      foot += '<tr class="chance-tr"><th scope="row">Chance</th>' +
        result.rows.map((row) => `<td${winClass(row)}>${row.chance}%</td>`).join("") + "</tr>" +
        '<tr><th scope="row">Expected value<span class="th-sub">score × chance</span></th>' +
        result.rows.map((row) => `<td${winClass(row)}>${row.ev === null ? "–" : fmt(row.ev)}</td>`).join("") + "</tr>";
    }
    foot += "</tfoot>";
    $("#matrix").innerHTML = head + body + foot;

    // The formula again, with the real numbers for each option
    const weights = criteria.map((c) => c.weight).join(" + ");
    $("#workings").innerHTML = result.rows.filter((row) => row.complete).map((row) => {
      const terms = row.cells
        .map((cell, i) => `<span class="nowrap">${fmt(cell.avg)} × ${criteria[i].weight}</span>`)
        .join(" + ");
      return `<li${winClass(row)}><strong>${esc(clean(row.option.name))}</strong> = (${terms}) ÷ <span class="nowrap">(${weights})</span> = ` +
        `<span class="nowrap">${fmt(row.weightedSum)} ÷ ${result.totalWeight}</span> = <strong>${fmt(row.score)}</strong></li>`;
    }).join("");

    // Risk: expected value = weighted score × chance, with the real numbers
    $("#ev-formula").hidden = !result.risk;
    $("#ev-workings").innerHTML = !result.risk ? "" : result.rows.filter((row) => row.complete).map((row) =>
      `<li${winClass(row)}><strong>${esc(clean(row.option.name))}</strong> = ` +
      `<span class="nowrap">${fmt(row.score)} × ${row.chance}%</span> = <strong>${fmt(row.ev)}</strong></li>`).join("");
  }

  // Warnings appear only when they are true.
  function fairnessWarnings(result) {
    const list = [];
    if (!result.ready || !result.winners.length) return list;
    const members = state.members;

    // Groupthink: everyone likes the same option most, and their scores barely differ (max 1 point apart).
    const tops = members.map(favourite);
    const sameTop = members.length > 1 && tops.every((o) => o && o.id === tops[0].id);
    let narrow = true;
    state.options.forEach((o) => state.criteria.forEach((c) => {
      const values = members.map((m) => getScore(m.id, o.id, c.id)).filter((v) => v !== null);
      if (values.length && Math.max(...values) - Math.min(...values) > 1) narrow = false;
    }));
    if (sameTop && narrow) list.push("⚠️ Possible groupthink: read the devil's advocate argument out loud before you decide.");

    // One voice decides: leaving out one single person changes the winner.
    const winnerKey = result.winners.map((w) => w.option.id).sort().join();
    const oneVoice = members.length > 1 && members.some((m) => {
      const without = computeResult(members.filter((x) => x !== m));
      return without.winners.map((w) => w.option.id).sort().join() !== winnerKey;
    });
    if (oneVoice) list.push("⚠️ One person's votes decide this. Talk before you finalise.");

    // Close call: the top two are within 5%.
    const first = result.ranked[0];
    const second = result.ranked[1];
    if (first && second && first.value > 0 && (first.value - second.value) / first.value <= 0.05) {
      list.push("⚖️ Too close to call. Add a criterion or collect more evidence.");
    }
    return list;
  }

  function devilNoteHtml() {
    const devil = state.devil;
    const member = devil && memberById(devil.memberId);
    if (!devil || !devil.saved || !member) return "";
    const against = state.options.find((o) => o.id === devil.against);
    return `<div class="card devil-card">
      <h3>🎲 Devil's advocate: ${esc(clean(member.name))}</h3>
      <p class="hint">The strongest argument against ${against ? esc(clean(against.name)) : "their favourite option"}:</p>
      <blockquote>“${esc(devil.text)}”</blockquote>
    </div>`;
  }

  // A small bar per person under each option
  function voiceBarsHtml(result) {
    return result.rows.map((row) => {
      const bars = state.members.map((m) => {
        const s = memberScore(m, row.option);
        const width = s === null ? 0 : Math.round(s / 5);
        return `<div class="voice-row">
          <span class="voice-name">${esc(clean(m.name))}</span>
          <span class="voice-track"><span class="voice-bar" style="width:${width}%"></span></span>
          <span class="voice-val">${s === null ? "–" : fmt(s)}</span>
        </div>`;
      }).join("");
      const win = result.winners.includes(row);
      return `<div class="voice-option${win ? " win" : ""}"><h4>${esc(clean(row.option.name))}${win ? " ✓" : ""}</h4>${bars}</div>`;
    }).join("");
  }

  function winnerHtml(result) {
    if (!result.ready) {
      return `<div class="result-box">
        <p class="result-label">No result yet</p>
        <p>Some options do not have scores yet.</p>
        <button type="button" class="secondary" data-go="2">Go to scores</button>
      </div>`;
    }
    const top = result.winners;
    if (top.length > 1) {
      return `<div class="result-box tie">
        <p class="result-label">It's a tie</p>
        <p class="result-name">${esc(joinNames(top.map((row) => clean(row.option.name))))}</p>
        <p class="result-score">${result.risk ? "Expected value " + fmt(top[0].ev) : fmt(top[0].score) + " out of 5"} each</p>
        <p class="result-note">Talk together and choose one of them.</p>
      </div>`;
    }
    const second = result.ranked[1];
    return `<div class="result-box win">
      <p class="result-label">Winner</p>
      <p class="result-name">${esc(clean(top[0].option.name))}</p>
      <p class="result-score">${result.risk
        ? `Expected value ${fmt(top[0].ev)} <span class="nowrap">(${fmt(top[0].score)} × ${top[0].chance}% chance)</span>`
        : fmt(top[0].score) + " out of 5"}</p>
      ${second ? `<p class="result-note">Second: ${esc(clean(second.option.name))} with ${fmt(second.value)}.</p>` : ""}
    </div>`;
  }

  /* ---------- Step 5: Decision card ---------- */

  function cardText(result) {
    const count = state.members.length;
    const lines = [];
    if (state.isExample) lines.push("(Example data – not a real decision)", "");
    lines.push("FairCall result");
    lines.push("Question: " + clean(state.question));
    if (result.winners.length > 1) {
      const names = joinNames(result.winners.map((row) => clean(row.option.name)));
      lines.push("Result: a tie between " + names + " (" + (result.risk ? "expected value " : "") +
        fmt(result.winners[0].value) + " each).");
      lines.push("Next step: let's talk and choose one of them.");
    } else {
      const w = result.winners[0];
      lines.push("Our choice: " + clean(w.option.name) + (result.risk
        ? " (expected value " + fmt(w.ev) + " = " + fmt(w.score) + " × " + w.chance + "% chance)"
        : " (" + fmt(w.score) + " out of 5)"));
    }
    lines.push("", "All options:");
    result.ranked.forEach((row) => lines.push(row.rank + ". " + clean(row.option.name) + " – " + (result.risk
      ? "expected value " + fmt(row.ev) + " (" + fmt(row.score) + " × " + row.chance + "%)"
      : fmt(row.score))));
    lines.push("", "How we decided:");
    lines.push("- Type: a new and big decision (nonprogrammed). " + {
      certainty: "We know what will happen, so the highest weighted score wins.",
      risk: "We can estimate the chances, so the highest expected value (weighted score × chance) wins.",
      uncertainty: "We can't estimate the chances.",
    }[state.knowledge]);
    if (result.unfinished.length === 0) {
      lines.push(count === 2
        ? "- Both of us scored every option from 1 to 5."
        : "- All " + count + " of us scored every option from 1 to 5.");
    } else {
      lines.push("- " + (count - result.unfinished.length) + " of " + count + " people finished scoring (1 to 5).");
      lines.push("- Not finished yet: " + joinNames(result.unfinished.map((p) => clean(p.member.name))) +
        ". The result can still change.");
    }
    const byWeight = state.criteria.slice().sort((a, b) => b.weight - a.weight);
    lines.push("- Weights (3 = very important): " + byWeight.map((c) => clean(c.name) + " " + c.weight).join(", ") + ".");
    lines.push("- Everyone scored alone, one at a time, without seeing other scores.");
    lines.push("- Everyone's scores counted the same.");
    const devil = state.devil;
    if (devil && devil.saved && memberById(devil.memberId)) {
      const against = state.options.find((o) => o.id === devil.against);
      lines.push("- Devil's advocate: " + clean(memberById(devil.memberId).name) +
        " argued against " + (against ? clean(against.name) : "their favourite") + ".");
    }
    const warnings = fairnessWarnings(result);
    if (warnings.length) lines.push("", ...warnings);
    if (state.knowledge === "uncertainty") lines.push("", TEST_TIP);
    lines.push("", "Do you see a problem? Please write it here. Every voice counts.");
    return lines.join("\n");
  }

  function renderCard() {
    const result = computeResult();
    const box = $("#card-box");
    if (!result.ready) {
      box.innerHTML = `<div class="result-box">
        <p class="result-label">Not ready yet</p>
        <p>The card needs a result. Every option needs scores for every criterion.</p>
        <button type="button" class="secondary" data-go="2">Go to scores</button>
      </div>`;
      return;
    }
    box.innerHTML = `
      <div class="chat-bubble"><pre id="card-text">${esc(cardText(result))}</pre></div>
      <div class="copy-row">
        <button type="button" class="primary" id="copy-btn">Copy message</button>
        <span id="copy-status" class="copy-status" role="status"></span>
      </div>`;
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
    const before = document.activeElement;
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (err) {
      ok = false;
    }
    area.remove();
    if (before) before.focus();
    return ok;
  }

  $("#card-box").addEventListener("click", async (event) => {
    if (!event.target.closest("#copy-btn")) return;
    const ok = await copyText($("#card-text").textContent);
    $("#copy-status").textContent = ok
      ? "Copied. Now paste it into your group chat."
      : "Could not copy. Please select the text and copy it.";
  });

  /* ---------- Moving between steps ---------- */

  function goTo(step, moveFocus = true) {
    // Routine decisions stop at step 1; new ones need "How much do we know?" first.
    if (step > 0 && !typeReady()) {
      showStep(0, moveFocus);
      return;
    }
    if (step > 1) {
      const check = validateFrame();
      if (!check.ok) {
        showStep(1, moveFocus);
        showFrameErrors(check, moveFocus);
        return;
      }
    }
    // Results stay hidden until everyone has scored and the devil's advocate has written.
    if (step > 2 && !resultsUnlocked()) {
      showStep(2, moveFocus);
      return;
    }
    showStep(step, moveFocus);
  }

  function showStep(step, moveFocus = true) {
    state.step = step;
    [0, 1, 2, 3, 4].forEach((n) => { $("#screen-" + n).hidden = n !== step; });
    $$(".step-btn").forEach((btn) => {
      const current = Number(btn.dataset.step) === step;
      btn.classList.toggle("current", current);
      if (current) btn.setAttribute("aria-current", "step");
      else btn.removeAttribute("aria-current");
    });
    $("#example-banner").hidden = !state.isExample;
    updateStepNav();

    if (step === 0) renderType();
    if (step === 1) {
      renderFrame();
      showFrameErrors({ ok: true }, false);
    }
    closePass();
    if (step === 2) {
      voteView = "status";
      renderScore();
    }
    if (step === 3) renderResult();
    if (step === 4) renderCard();
    save();

    if (moveFocus) {
      window.scrollTo(0, 0);
      $("#title-" + step).focus({ preventScroll: true });
    }
  }

  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-go], [data-step]");
    if (target) goTo(Number(target.dataset.go || target.dataset.step));
  });

  function startNew() {
    if (!window.confirm("Start a new decision? This deletes the data in this browser.")) return;
    state = emptyState();
    showStep(0);
  }

  $("#btn-new").addEventListener("click", startNew);
  $("#btn-banner-new").addEventListener("click", startNew);

  $("#btn-example").addEventListener("click", () => {
    if (!window.confirm("Load the example? This replaces the data in this browser.")) return;
    state = exampleState();
    showStep(0);
  });

  /* ---------- Start ---------- */

  goTo([0, 1, 2, 3, 4].includes(state.step) ? state.step : 0, false);
})();
