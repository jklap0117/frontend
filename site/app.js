/* CIPP/US Daily Quiz — all state lives in localStorage under one key. */
(function () {
  "use strict";

  var STORAGE_KEY = "cippus-quiz-v1";
  var DAILY_COUNT = 10;

  // ---------- Dates (device-local) ----------

  function dateStr(d) {
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  }
  function todayStr() {
    return dateStr(new Date());
  }
  function yesterdayStr() {
    var d = new Date();
    return dateStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
  }

  // ---------- State ----------

  function defaultState() {
    return {
      seen: [], // question ids used in daily sets this cycle
      streak: { current: 0, longest: 0, lastCompleted: null },
      daily: null, // { date, ids: [10], answers: [10 x (0-3|null)], counted: bool }
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var s = JSON.parse(raw);
      if (!s || !s.streak || !Array.isArray(s.seen)) return defaultState();
      return s;
    } catch (e) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* storage full/unavailable — app still works for this session */
    }
  }

  var state = loadState();

  // ---------- Daily question selection ----------

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function pickDailyIds() {
    var allIds = QUESTIONS.map(function (q) {
      return q.id;
    });
    var seenSet = {};
    state.seen.forEach(function (id) {
      seenSet[id] = true;
    });
    // Drop stale ids (bank may have changed) from the unseen pool calc.
    var unseen = allIds.filter(function (id) {
      return !seenSet[id];
    });

    var ids;
    if (unseen.length >= DAILY_COUNT) {
      ids = shuffle(unseen.slice()).slice(0, DAILY_COUNT);
    } else {
      // End of cycle: use every remaining unseen question, reset history,
      // and top up from a fresh reshuffle of the rest of the bank.
      ids = shuffle(unseen.slice());
      var pool = allIds.filter(function (id) {
        return ids.indexOf(id) === -1;
      });
      ids = ids.concat(shuffle(pool).slice(0, DAILY_COUNT - ids.length));
      state.seen = [];
    }
    state.seen = state.seen.concat(ids);
    return ids;
  }

  function ensureDaily() {
    var today = todayStr();
    if (!state.daily || state.daily.date !== today) {
      state.daily = {
        date: today,
        ids: pickDailyIds(),
        answers: new Array(DAILY_COUNT).fill(null),
        counted: false,
      };
      saveState();
    }
    return state.daily;
  }

  function answeredCount(daily) {
    return daily.answers.filter(function (a) {
      return a !== null;
    }).length;
  }

  function isComplete(daily) {
    return answeredCount(daily) === daily.ids.length;
  }

  function scoreOf(daily) {
    var s = 0;
    daily.ids.forEach(function (id, i) {
      if (daily.answers[i] === byId(id).answer) s++;
    });
    return s;
  }

  var qIndex = {};
  QUESTIONS.forEach(function (q) {
    qIndex[q.id] = q;
  });
  function byId(id) {
    return qIndex[id];
  }

  // ---------- Streak ----------

  // Current streak counts only if the last completed day is today or yesterday.
  function effectiveStreak() {
    var lc = state.streak.lastCompleted;
    if (lc === todayStr() || lc === yesterdayStr()) return state.streak.current;
    return 0;
  }

  function recordCompletion() {
    var daily = state.daily;
    if (daily.counted) return;
    daily.counted = true;
    var today = todayStr();
    var st = state.streak;
    if (st.lastCompleted !== today) {
      st.current = st.lastCompleted === yesterdayStr() ? st.current + 1 : 1;
      st.lastCompleted = today;
      if (st.current > st.longest) st.longest = st.current;
    }
    saveState();
  }

  // ---------- DOM helpers ----------

  function $(id) {
    return document.getElementById(id);
  }

  var views = ["view-home", "view-quiz", "view-summary", "view-settings"];
  function show(viewId) {
    views.forEach(function (v) {
      $(v).hidden = v !== viewId;
    });
    window.scrollTo(0, 0);
  }

  // ---------- Home ----------

  function renderHome() {
    // A new calendar day invalidates yesterday's unfinished session; ensure
    // today's set exists so the home screen reflects real state.
    ensureDaily();
    var daily = state.daily;

    $("streak-current").textContent = effectiveStreak();
    $("streak-longest").textContent = "Longest: " + state.streak.longest;

    var done = answeredCount(daily);
    var status = $("today-status");
    var btn = $("btn-start");

    if (isComplete(daily)) {
      status.textContent =
        "Today's quiz complete — you scored " + scoreOf(daily) + "/" + daily.ids.length + ".";
      btn.textContent = "Review today's answers";
    } else if (done > 0) {
      status.textContent = "In progress: " + done + " of " + daily.ids.length + " answered.";
      btn.textContent = "Resume today's quiz";
    } else {
      status.textContent = "10 fresh questions are ready for you.";
      btn.textContent = "Start today's quiz";
    }

    var seenCount = Math.min(state.seen.length, QUESTIONS.length);
    $("bank-progress").textContent =
      seenCount + " of " + QUESTIONS.length + " bank questions seen this cycle";

    show("view-home");
  }

  // ---------- Quiz ----------

  var LETTERS = ["A", "B", "C", "D"];

  function currentIndex(daily) {
    for (var i = 0; i < daily.answers.length; i++) {
      if (daily.answers[i] === null) return i;
    }
    return daily.answers.length; // all answered
  }

  function startOrResume() {
    var daily = ensureDaily();
    if (isComplete(daily)) {
      renderSummary();
      return;
    }
    renderQuestion(currentIndex(daily));
  }

  function renderQuestion(i) {
    var daily = state.daily;
    var q = byId(daily.ids[i]);

    $("quiz-progress-text").textContent = "Question " + (i + 1) + " of " + daily.ids.length;
    $("progress-fill").style.width = (i / daily.ids.length) * 100 + "%";
    $("q-domain").textContent = q.domain;
    $("q-text").textContent = q.question;

    var wrap = $("q-options");
    wrap.innerHTML = "";
    q.options.forEach(function (opt, oi) {
      var b = document.createElement("button");
      b.className = "option-btn";
      b.innerHTML =
        '<span class="option-letter">' + LETTERS[oi] + "</span><span>" + escapeHtml(opt) + "</span>";
      b.addEventListener("click", function () {
        answer(i, oi);
      });
      wrap.appendChild(b);
    });

    $("feedback").hidden = true;
    show("view-quiz");
    window.scrollTo(0, 0);
  }

  function escapeHtml(s) {
    var d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  function answer(i, chosen) {
    var daily = state.daily;
    if (daily.answers[i] !== null) return; // already answered
    daily.answers[i] = chosen;
    saveState();

    var q = byId(daily.ids[i]);
    var correct = chosen === q.answer;

    // Lock options and color them.
    var buttons = $("q-options").children;
    for (var b = 0; b < buttons.length; b++) {
      buttons[b].disabled = true;
      if (b === q.answer) buttons[b].classList.add("is-correct");
      else if (b === chosen) buttons[b].classList.add("is-wrong");
      else buttons[b].classList.add("is-dimmed");
    }

    var verdict = $("feedback-verdict");
    verdict.textContent = correct
      ? "Correct!"
      : "Incorrect — the answer is " + LETTERS[q.answer] + ".";
    verdict.className = "feedback-verdict " + (correct ? "verdict-correct" : "verdict-wrong");
    $("feedback-explanation").textContent = q.explanation;

    var last = i === daily.ids.length - 1;
    $("btn-next").textContent = last ? "See today's results" : "Next question";
    $("btn-next").onclick = function () {
      if (last) {
        renderSummary();
      } else {
        renderQuestion(i + 1);
      }
    };
    $("feedback").hidden = false;
    $("progress-fill").style.width = ((i + 1) / daily.ids.length) * 100 + "%";
    $("feedback").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------- Summary ----------

  function renderSummary() {
    var daily = state.daily;
    recordCompletion();

    var score = scoreOf(daily);
    $("score-big").textContent = score + "/" + daily.ids.length;
    $("score-note").textContent =
      score === daily.ids.length
        ? "Perfect score — outstanding!"
        : score >= 7
          ? "Solid work. Review the misses below."
          : "Keep at it — review the misses below.";
    $("score-streak").textContent = "🔥 " + effectiveStreak() + " day streak";

    var list = $("summary-list");
    list.innerHTML = "";
    var missed = 0;

    daily.ids.forEach(function (id, i) {
      var q = byId(id);
      var chosen = daily.answers[i];
      if (chosen === q.answer) return;
      missed++;

      var card = document.createElement("div");
      card.className = "missed-card";
      card.innerHTML =
        '<div class="missed-domain">' + escapeHtml(q.domain) + "</div>" +
        '<div class="missed-question">' + escapeHtml(q.question) + "</div>" +
        '<div class="missed-row missed-yours">Your answer: ' +
        LETTERS[chosen] + ". " + escapeHtml(q.options[chosen]) + "</div>" +
        '<div class="missed-row missed-right">Correct: ' +
        LETTERS[q.answer] + ". " + escapeHtml(q.options[q.answer]) + "</div>" +
        '<div class="missed-expl">' + escapeHtml(q.explanation) + "</div>";
      list.appendChild(card);
    });

    if (missed === 0) {
      var none = document.createElement("p");
      none.className = "no-misses";
      none.textContent = "No missed questions today. 🎉";
      list.appendChild(none);
    } else {
      var h = document.createElement("h2");
      h.className = "summary-heading";
      h.textContent = "Missed questions (" + missed + ")";
      list.insertBefore(h, list.firstChild);
    }

    show("view-summary");
  }

  // ---------- Settings ----------

  function renderSettings() {
    $("settings-stats").textContent =
      "Current streak: " + effectiveStreak() +
      " · Longest: " + state.streak.longest +
      " · Questions seen this cycle: " + Math.min(state.seen.length, QUESTIONS.length) +
      " of " + QUESTIONS.length;
    show("view-settings");
  }

  function resetAll() {
    if (!window.confirm("Reset ALL progress? Your streak and history will be permanently cleared.")) {
      return;
    }
    localStorage.removeItem(STORAGE_KEY);
    state = defaultState();
    renderHome();
  }

  // ---------- Wire up ----------

  $("btn-start").addEventListener("click", startOrResume);
  $("btn-quiz-home").addEventListener("click", renderHome);
  $("btn-summary-home").addEventListener("click", renderHome);
  $("btn-settings").addEventListener("click", renderSettings);
  $("btn-settings-back").addEventListener("click", renderHome);
  $("btn-reset").addEventListener("click", resetAll);

  // Re-check the date when the app is brought back to the foreground
  // (e.g. left open overnight on a phone).
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && !$("view-home").hidden) {
      renderHome();
    }
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  renderHome();
})();
