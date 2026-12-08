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
      { id: "o1", name: "Latvia" },
      { id: "o2", name: "Poland" },
      { id: "o3", name: "Germany" },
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
      question: "Which country do we launch in first?",
      options,
      criteria,
      members,
      scores,
      step: 1,
      activeMember: members[0].id,
    };
  }

  function newItem(kind) {
    const item = { id: uid(kind.charAt(0)), name: "" };
    if (kind === "criteria") item.weight = 2;
    return item;
  }

  function emptyState() {
    return {
      isExample: false,
      question: "",
      options: [newItem("options"), newItem("options")],
      criteria: [newItem("criteria")],
      members: [newItem("members"), newItem("members"), newItem("members")],
      scores: {},
      step: 1,
      activeMember: null,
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
      if (isValidState(saved)) return saved;
    } catch (err) {
      // No saved data, or the browser blocks storage. Use the example.
    }
    return exampleState();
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
  function computeResult() {
    const criteria = state.criteria;
    const totalWeight = criteria.reduce((sum, c) => sum + c.weight, 0);

    const rows = state.options.map((option) => {
      const cells = criteria.map((c) => {
        let sum = 0;
        let count = 0;
        state.members.forEach((m) => {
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
      return { option, cells, weightedSum, score, complete, rank: null };
    });

    const ready = rows.every((row) => row.complete);
    const ranked = rows.filter((row) => row.complete).sort((a, b) => b.score - a.score);
    ranked.forEach((row) => { row.rank = 1 + ranked.filter((other) => other.score > row.score).length; });
    const winners = ready ? ranked.filter((row) => row.rank === 1) : [];
    const unfinished = state.members
      .map((member) => Object.assign({ member }, progress(member)))
      .filter((p) => !p.finished);

    return { rows, ranked, winners, ready, totalWeight, unfinished };
  }

  /* ---------- Step 1: Frame the decision ---------- */

  function renderFrame() {
    $("#question").value = state.question;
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
    return `
      <div class="row">
        <input type="text" class="name-input" data-kind="${kind}" data-id="${item.id}"
          value="${esc(item.name)}" placeholder="${words.label} ${n}" aria-label="${words.label} ${n}"
          maxlength="40" autocomplete="off">
        ${weight}
        <button type="button" class="icon-btn" data-remove="${kind}" data-id="${item.id}"
          aria-label="Remove ${words.one} ${n}" title="Remove"${canRemove ? "" : " disabled"}>×</button>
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

  /* ---------- Step 2: Score ---------- */

  function activeMember() {
    return state.members.find((m) => m.id === state.activeMember) || state.members[0];
  }

  function renderScore() {
    state.activeMember = activeMember().id;
    renderMemberTabs();
    renderScoreForm();
    updateScoreStatus();
  }

  function renderMemberTabs() {
    $("#member-tabs").innerHTML = state.members.map((m) => {
      const p = progress(m);
      const active = m.id === state.activeMember;
      return `
        <button type="button" class="member-tab${active ? " active" : ""}${p.finished ? " done" : ""}"
          data-member="${m.id}" aria-pressed="${active}">
          <span class="member-name">${esc(clean(m.name))}</span>
          <span class="member-progress">${p.finished ? "✓ Done" : p.done + " of " + p.total}</span>
        </button>`;
    }).join("");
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
      ? "All " + p.total + " scores done. Thank you!"
      : p.done + " of " + p.total + " scores done.";
    const next = nextUnfinishedMember();
    const button = $("#score-next");
    if (next) {
      button.textContent = "Next person: " + clean(next.name) + " →";
      button.dataset.member = next.id;
    } else {
      button.textContent = "See the result →";
      delete button.dataset.member;
    }
  }

  function selectMember(id) {
    state.activeMember = id;
    save();
    renderMemberTabs();
    renderScoreForm();
    updateScoreStatus();
  }

  $("#member-tabs").addEventListener("click", (event) => {
    const tab = event.target.closest("[data-member]");
    if (!tab) return;
    const id = tab.dataset.member;
    selectMember(id);
    $('#member-tabs [data-member="' + id + '"]').focus();
  });

  $("#score-form").addEventListener("change", (event) => {
    const input = event.target;
    if (!input.dataset.option) return;
    setScore(state.activeMember, input.dataset.option, input.dataset.criterion, Number(input.value));
    save();
    renderMemberTabs();
    updateScoreStatus();
  });

  $("#score-next").addEventListener("click", () => {
    const id = $("#score-next").dataset.member;
    if (!id) {
      goTo(3);
      return;
    }
    selectMember(id);
    $("#who").scrollIntoView({ behavior: "smooth", block: "start" });
    $('#member-tabs [data-member="' + id + '"]').focus({ preventScroll: true });
  });

  /* ---------- Step 3: Result ---------- */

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

    $("#winner-box").innerHTML = winnerHtml(result);

    // The matrix: criteria in rows, options in columns, weighted score at the bottom.
    const head = '<thead><tr><th scope="col">Criterion</th>' +
      result.rows.map((row) => `<th scope="col"${winClass(row)}>${esc(clean(row.option.name))}` +
        `${isWinner(row) ? `<span class="badge">${badge}</span>` : ""}</th>`).join("") +
      "</tr></thead>";
    const body = "<tbody>" + criteria.map((c, i) => "<tr>" +
      `<th scope="row">${esc(clean(c.name))}<span class="th-sub">weight ${c.weight}</span></th>` +
      result.rows.map((row) => `<td${winClass(row)}>${row.cells[i].avg === null ? "–" : fmt(row.cells[i].avg)}</td>`).join("") +
      "</tr>").join("") + "</tbody>";
    const foot = '<tfoot><tr><th scope="row">Weighted score</th>' +
      result.rows.map((row) => `<td${winClass(row)}>${row.score === null ? "–" : fmt(row.score)}</td>`).join("") +
      "</tr></tfoot>";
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
        <p class="result-score">${fmt(top[0].score)} out of 5 each</p>
        <p class="result-note">Talk together and choose one of them.</p>
      </div>`;
    }
    const second = result.ranked[1];
    return `<div class="result-box win">
      <p class="result-label">Winner</p>
      <p class="result-name">${esc(clean(top[0].option.name))}</p>
      <p class="result-score">${fmt(top[0].score)} out of 5</p>
      ${second ? `<p class="result-note">Second: ${esc(clean(second.option.name))} with ${fmt(second.score)}.</p>` : ""}
    </div>`;
  }

  /* ---------- Step 4: Decision card ---------- */

  function cardText(result) {
    const count = state.members.length;
    const lines = [];
    if (state.isExample) lines.push("(Example data – not a real decision)", "");
    lines.push("FairCall result");
    lines.push("Question: " + clean(state.question));
    if (result.winners.length > 1) {
      const names = joinNames(result.winners.map((row) => clean(row.option.name)));
      lines.push("Result: a tie between " + names + " (" + fmt(result.winners[0].score) + " each).");
      lines.push("Next step: let's talk and choose one of them.");
    } else {
      const w = result.winners[0];
      lines.push("Our choice: " + clean(w.option.name) + " (" + fmt(w.score) + " out of 5)");
    }
    lines.push("", "All options:");
    result.ranked.forEach((row) => lines.push(row.rank + ". " + clean(row.option.name) + " – " + fmt(row.score)));
    lines.push("", "How we decided:");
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
    lines.push("- Everyone's scores counted the same.");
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

  function goTo(step) {
    if (step > 1) {
      const check = validateFrame();
      if (!check.ok) {
        showStep(1);
        showFrameErrors(check, true);
        return;
      }
    }
    showStep(step);
  }

  function showStep(step, moveFocus = true) {
    state.step = step;
    [1, 2, 3, 4].forEach((n) => { $("#screen-" + n).hidden = n !== step; });
    $$(".step-btn").forEach((btn) => {
      const current = Number(btn.dataset.step) === step;
      btn.classList.toggle("current", current);
      if (current) btn.setAttribute("aria-current", "step");
      else btn.removeAttribute("aria-current");
    });
    $("#example-banner").hidden = !state.isExample;

    if (step === 1) {
      renderFrame();
      showFrameErrors({ ok: true }, false);
    }
    if (step === 2) renderScore();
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
    showStep(1);
    $("#question").focus();
  }

  $("#btn-new").addEventListener("click", startNew);
  $("#btn-banner-new").addEventListener("click", startNew);

  $("#btn-example").addEventListener("click", () => {
    if (!window.confirm("Load the example? This replaces the data in this browser.")) return;
    state = exampleState();
    showStep(1);
  });

  /* ---------- Start ---------- */

  const firstStep = [1, 2, 3, 4].includes(state.step) ? state.step : 1;
  showStep(firstStep > 1 && !validateFrame().ok ? 1 : firstStep, false);
})();
