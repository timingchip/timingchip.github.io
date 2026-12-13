/* スタートリストPB — 依存ライブラリなしの静的サイト。
   画面: #/ = 大会一覧, #/e/<大会id>/<部門id> = 選手リスト
   データ: data/events.json と data/<大会id>/<部門id>.json */
(function () {
  "use strict";

  var app = document.getElementById("app");
  var cache = {};
  // build.js が1ファイル版を作るとき、ここにデータを埋め込む
  var EMBED = window.__DATA__ || null;

  var ICON_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var ICON_SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';

  // 国コード（大会の表記）→ 国旗ファイル名
  var ISO = { SLO: "si", USA: "us", ESP: "es", FRA: "fr", MAS: "my", AUS: "au", GBR: "gb", NZL: "nz", JPN: "jp", UKR: "ua", GER: "de", INA: "id", KOR: "kr", BRU: "bn", CHN: "cn", HKG: "hk", MGL: "mn", BRA: "br", SUI: "ch", COK: "ck", ITA: "it", EGY: "eg", THA: "th", SIN: "sg", IRL: "ie", PHI: "ph", CZE: "cz", VIE: "vn", MAR: "ma", SRI: "lk", POL: "pl", COL: "co", SWE: "se", AUT: "at", CAM: "kh", NGR: "ng", POR: "pt", CAN: "ca", ENG: "gb-eng", TUR: "tr", PER: "pe", TPE: "tw" };
  var FLAGS = window.__FLAGS__ || null; // build.js が1ファイル版に埋め込む
  function flagSrc(iso) { return (FLAGS && FLAGS[iso]) || "flags/" + iso + ".svg"; }
  function flagImg(code) {
    var iso = ISO[code];
    return iso ? '<img class="flag" src="' + flagSrc(iso) + '" alt="' + esc(code) + '">' : '<span class="flag none"></span>';
  }
  var WD = ["日", "月", "火", "水", "木", "金", "土"];
  // 出走は「金 8:00」の形。同じ曜日が2回ある長い大会のときだけ、日付を頭に付ける
  var needDate = false;
  function startLabel(st) {
    if (!st.date) return "";
    var p = st.date.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return (needDate ? +p[1] + "/" + +p[2] + " " : "") + WD[d.getDay()] + (st.time ? " " + st.time.replace(/^0/, "") : "");
  }

  function load(path) {
    if (EMBED && EMBED[path]) return Promise.resolve(EMBED[path]);
    if (cache[path]) return Promise.resolve(cache[path]);
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error(path + " を読めませんでした（" + r.status + "）");
      return r.json();
    }).then(function (j) { cache[path] = j; return j; });
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function toSec(t) { var p = t.split(":").map(Number); return p[0] * 3600 + p[1] * 60 + p[2]; }
  function fmt(sec) {
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = String(m).padStart(2, "0"), ss = String(s).padStart(2, "0");
    return h > 0 ? h + ":" + mm + ":" + ss : m + ":" + ss;
  }
  // 「2026 Kuala Lumpur」→「KUL 26」。略称の表にない開催地は頭3文字
  function place(eventName, abbr) {
    var m = eventName.match(/^(\d{4}) (.+)$/);
    if (!m) return eventName;
    return ((abbr && abbr[m[2]]) || m[2].replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase()) + " " + m[1].slice(2);
  }
  function digits(t) {
    return t.split("").map(function (ch) { return ch === ":" ? '<i class="c">:</i>' : '<i>' + ch + "</i>"; }).join("");
  }
  // 公式は「姓, 名」。ラテン文字は「名 姓」、漢字などは「姓 名」で表示する
  function displayName(reg) {
    var p = reg.split(", ");
    if (p.length < 2) return reg;
    return /[぀-ヿ㐀-鿿가-힯]/.test(reg) ? p[0] + " " + p[1] : p[1] + " " + p[0];
  }
  function buildAthletes(d) {
    return d.athletes.map(function (a) {
      var races = a[3] ? [{ event: d.event, time: a[3], rank: a[4] }] : [];
      (d.otherRaces[a[0]] || []).forEach(function (r) { races.push({ event: r[0], time: r[1], rank: r[2] }); });
      races.forEach(function (r) { r.sec = toSec(r.time); });
      var best = races.length ? races.reduce(function (x, y) { return y.sec < x.sec ? y : x; }) : null;
      var st = { date: (d.startDates && d.startDates[a[0]]) || d.startDate || "", time: (d.startTimes && d.startTimes[a[0]]) || "" };
      return { reg: a[0], name: displayName(a[0]), country: a[1], ag: a[2], races: races, pb: best ? best.sec : null, start: st, startKey: st.date + "|" + st.time };
    });
  }

  /* ---------- 画面1: 大会一覧 ---------- */
  function viewEvents() {
    load("data/events.json").then(function (ev) {
      var items = ev.events.map(function (e) {
        var ready = e.divisions.length > 0;
        var inner = '<span><span class="title">' + esc(e.name) + '</span><div class="meta">' + esc(e.dates) + (ready ? "" : "　準備中") + "</div></span>" +
          '<img src="' + flagSrc(e.flag) + '" alt="">';
        return ready
          ? '<li><a class="event" href="#/e/' + e.id + "/" + e.divisions[0] + '">' + inner + "</a></li>"
          : '<li><div class="event off">' + inner + "</div></li>";
      }).join("");
      app.innerHTML =
        '<header class="bar"><span></span><h1>大会</h1><span></span></header>' +
        '<ul class="list">' + items + "</ul>";
      window.scrollTo(0, 0);
    }).catch(fail);
  }

  /* ---------- 画面2: 選手リスト ---------- */
  function viewList(eventId, divId) {
    load("data/events.json").then(function (ev) {
      var event = ev.events.filter(function (e) { return e.id === eventId; })[0];
      if (!event) throw new Error("大会が見つかりません");
      var has = event.divisions.indexOf(divId) >= 0;
      var empty = { event: "", athletes: [], otherRaces: {}, notice: "", source: "" };
      return (has ? load("data/" + eventId + "/" + divId + ".json") : Promise.resolve(empty)).then(function (d) { return [ev, d, event, has]; });
    }).then(function (res) {
      var ev = res[0], d = res[1], event = res[2], has = res[3];
      var athletes = buildAthletes(d);
      var ags = Array.from(new Set(athletes.map(function (a) { return a.ag; }))).sort();
      var waves = Array.from(new Set(athletes.map(function (a) { return a.startKey; }))).filter(function (k) { return k !== "|"; }).sort();
      var days = Array.from(new Set(athletes.map(function (a) { return a.start.date; }))).filter(Boolean);
      var wds = days.map(function (x) { var p = x.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).getDay(); });
      needDate = new Set(wds).size < wds.length;
      var state = { q: "", ag: "", wave: "", open: null };

      var tabs = ev.divisions.map(function (dv) {
        return '<a class="tab"' + (dv.id === divId ? ' aria-current="true"' : "") + ' href="#/e/' + eventId + "/" + dv.id + '">' + esc(dv.label) + "</a>";
      }).join("");

      app.innerHTML =
        '<header class="bar"><a class="round" href="#/" aria-label="大会一覧へ">' + ICON_BACK + "</a>" +
        "<h1>" + esc(event.name) + "</h1>" +
        '<button type="button" class="round" id="sbtn" aria-label="探す" aria-expanded="false">' + ICON_SEARCH + "</button></header>" +
        '<nav class="tabs" aria-label="部門">' + tabs + "</nav>" +
        '<div class="search" id="sbox" hidden><input id="q" type="search" placeholder="名前・国" autocomplete="off" aria-label="名前・国で探す"></div>' +
        '<div class="strip"><span id="count"></span><span class="grow"></span>' +
        '<button type="button" class="pick" id="waveBtn">全出走</button>' +
        '<button type="button" class="pick" id="agBtn">全年齢</button></div>' +
        '<div class="opts" id="opts" hidden></div>' +
        '<ol class="list" id="list"></ol>' +
        (has ? '<p class="note">' + esc(d.notice || "") + " 出典：" + esc(d.source) + "　HYROX公式とは関係のない個人ツールです。</p>" : "");
      var cur = app.querySelector('.tab[aria-current="true"]');
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest", inline: "center" });

      // PB順での順位は絞り込んでも変えない（全体の中の位置が分かるように）
      var byPb = athletes.slice().sort(function (a, b) { return (a.pb === null) - (b.pb === null) || a.pb - b.pb; });
      byPb.forEach(function (a, i) { a.pos = a.pb === null ? "" : i + 1; });

      // 行は最初に1回だけ作る。絞り込みは表示・非表示の切り替えだけ（作り直さない）
      var listEl = document.getElementById("list"), countEl = document.getElementById("count");
      listEl.innerHTML = byPb.length ? byPb.map(function (a, i) {
        return '<li><button type="button" class="row" data-i="' + i + '">' +
          '<span class="pos">' + a.pos + "</span>" + flagImg(a.country) +
          '<span class="title">' + esc(a.name) + "</span>" +
          '<span class="start">' + startLabel(a.start) + "</span>" +
          (a.pb === null ? '<span class="time none">記録なし</span>' : '<span class="time">' + digits(fmt(a.pb)) + "</span>") +
          "</button></li>";
      }).join("") + '<li class="empty" id="none" hidden>当てはまる選手がいません。</li>' : '<li class="empty">' + (has ? "当てはまる選手がいません。" : "準備中") + "</li>";
      var lis = listEl.children;
      byPb.forEach(function (a) { a.key = (a.name + " " + a.reg + " " + a.country).toLowerCase(); });
      var none = document.getElementById("none");

      function render() {
        var q = state.q.trim().toLowerCase(), n = 0;
        for (var i = 0; i < byPb.length; i++) {
          var a = byPb[i];
          var show = !(state.ag && a.ag !== state.ag) && !(state.wave && a.startKey !== state.wave) && (!q || a.key.indexOf(q) >= 0);
          if (lis[i].hidden === show) lis[i].hidden = !show;
          if (show) n++;
        }
        countEl.textContent = n + "人";
        if (none) none.hidden = n > 0;
      }
      function histHtml(a) {
        return '<div class="history"><table>' + a.races.slice().sort(function (x, y) { return x.sec - y.sec; }).map(function (r) {
          return '<tr class="' + (r.sec === a.pb ? "best" : "") + '"><td>' + fmt(r.sec) + "</td><td>" + (r.rank ? r.rank + "位" : "—") + "</td><td>" + esc(place(r.event, ev.abbr)) + "</td></tr>";
        }).join("") + "</table></div>";
      }

      // 出走・年齢の選択肢は、押したらその場ですぐ下に並べる（OSの選択画面を使わない）
      var opts = document.getElementById("opts"), waveBtn = document.getElementById("waveBtn"), agBtn = document.getElementById("agBtn");
      var sets = {
        wave: [["", "全出走"]].concat(waves.map(function (k) { var p = k.split("|"); return [k, startLabel({ date: p[0], time: p[1] })]; })),
        ag: [["", "全年齢"]].concat(ags.map(function (g) { return [g, g]; }))
      };
      if (!waves.length) waveBtn.hidden = true;
      var openKey = null;
      function showOpts(key) {
        if (openKey === key) { openKey = null; opts.hidden = true; return; }
        openKey = key;
        opts.innerHTML = sets[key].map(function (o, i) {
          return '<button type="button" class="opt' + (state[key] === o[0] ? " on" : "") + '" data-i="' + i + '">' + esc(o[1]) + "</button>";
        }).join("");
        opts.hidden = false;
      }
      waveBtn.addEventListener("click", function () { showOpts("wave"); });
      agBtn.addEventListener("click", function () { showOpts("ag"); });
      opts.addEventListener("click", function (e) {
        var b = e.target.closest(".opt");
        if (!b) return;
        var o = sets[openKey][+b.dataset.i];
        state[openKey] = o[0];
        (openKey === "wave" ? waveBtn : agBtn).textContent = o[1];
        openKey = null; opts.hidden = true;
        render();
      });

      document.getElementById("sbtn").addEventListener("click", function () {
        var box = document.getElementById("sbox");
        box.hidden = !box.hidden;
        this.setAttribute("aria-expanded", String(!box.hidden));
        if (!box.hidden) document.getElementById("q").focus();
        else { state.q = ""; document.getElementById("q").value = ""; render(); }
      });
      document.getElementById("q").addEventListener("input", function (e) { state.q = e.target.value; render(); });
      listEl.addEventListener("click", function (e) {
        var btn = e.target.closest(".row");
        if (!btn) return;
        var li = btn.parentNode, h = li.querySelector(".history");
        if (h) { li.removeChild(h); btn.setAttribute("aria-expanded", "false"); return; }
        li.insertAdjacentHTML("beforeend", histHtml(byPb[+btn.dataset.i]));
        btn.setAttribute("aria-expanded", "true");
      });
      render();
      window.scrollTo(0, 0);
    }).catch(fail);
  }

  function fail(err) {
    app.innerHTML = '<p class="empty">表示できませんでした。' + esc(err.message) + '</p><p class="empty"><a href="#/">大会一覧に戻る</a></p>';
  }
  function route() {
    var m = location.hash.match(/^#\/e\/([\w-]+)\/([\w-]+)$/);
    if (m) viewList(m[1], m[2]); else viewEvents();
  }
  window.addEventListener("hashchange", route);
  route();
})();
