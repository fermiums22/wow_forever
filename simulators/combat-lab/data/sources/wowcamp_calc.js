/* WowCamp talent calculator (WoW Forever): renders WOWBASE.talents[<class>] (data/talents-<class>.js) into #tcalc.
 * Rules: talents from level 10 (51 points at 60), a talent needs `reqPoints` spent in its tree in rows above it,
 * prerequisites must have the listed ranks, ranks are capped. The build is the ORDER of points (one per level).
 * Share link = location hash in Wowhead's calculator format "v2<points>_t<N>/<order>" (see tools/build-talents.js),
 * N = rank 0-5 of the Legacy perk «Талантливый герой» (Talented): the first talent point comes at level 10 - N,
 * still 51 points at most (so all 51 at level 60 - N).
 * so the same string opens the build on Wowhead. Saved builds: localStorage "wowbase:builds:<class>" (this browser only). */
(function () {
  "use strict";
  var root = document.getElementById("tcalc");
  if (!root) return;
  var uk = document.documentElement.lang === "uk";
  var en = document.documentElement.lang !== "ru";
  var prefix = uk ? "/uk" : en ? "/en" : "";
  function tr(ru, english) {
    return uk ? ((window.WOWCAMP_TOOL_UK || {})[english] ?? english) : en ? english : ru;
  }
  function treeName(t) {
    return en ? META[CLS].trees[t.id] : t.ru;
  }
  var ABC = "abcdefghjkmnpqrstvwxyz"; // Wowhead talent letters: no i, l, o, u
  var migrationNotice = "";
  // links carry the tree version (tools/build-talents.js VERSION): wc20261103 = trees after the November 2 notes,
  // wc20261015 = the beta trees of October 15 (links saved before November 3)
  var VERSION_PREFIX = "wc20261103:",
    PREV_PREFIX = "wc20261015:";
  var MAX_POINTS = 51,
    talented = 0; // talented: Legacy perk rank 0-5, kept in the link and in saved builds
  function firstLevel() {
    return 10 - talented;
  }
  // class switching happens in place (no reload): the page carries the header data of every class
  var page = document.querySelector(".tc-page");
  var META = {};
  try {
    META = JSON.parse(page.getAttribute("data-classes")) || {};
  } catch (e) {}
  var CLS,
    T,
    idx,
    KEY,
    order = [],
    removeMode = false;
  function setData(cls) {
    CLS = cls;
    T = WOWBASE.talents[cls];
    idx = {};
    KEY = "wowbase:builds:" + cls; // idx: talent id -> { ti, xi, x }
    T.trees.forEach(function (t, ti) {
      t.talents.forEach(function (x, xi) {
        idx[x.id] = { ti: ti, xi: xi, x: x };
      });
    });
  }
  if (!(
    window.WOWBASE &&
    WOWBASE.talents &&
    WOWBASE.talents[root.getAttribute("data-cls")]
  )) {
    root.textContent = tr(
      "Нет данных талантов для этого класса.",
      "No talent data available for this class.",
    );
    return;
  }
  setData(root.getAttribute("data-cls"));

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function ranksOf(list) {
    var r = {};
    list.forEach(function (id) {
      r[id] = (r[id] || 0) + 1;
    });
    return r;
  }
  function treePoints(list) {
    var s = T.trees.map(function () {
      return 0;
    });
    list.forEach(function (id) {
      s[idx[id].ti]++;
    });
    return s;
  }
  // points spent in tree ti in rows above `row`
  function pointsAbove(ranks, ti, row) {
    var n = 0;
    T.trees[ti].talents.forEach(function (x) {
      if (x.row < row) n += ranks[x.id] || 0;
    });
    return n;
  }
  // can talent id get one more point given the current ranks?
  function canAdd(ranks, id, total) {
    var p = idx[id];
    if (!p) return false;
    var x = p.x;
    if (total >= MAX_POINTS) return false;
    if ((ranks[id] || 0) >= x.max) return false;
    if (pointsAbove(ranks, p.ti, x.row) < x.reqPoints) return false;
    for (var i = 0; i < x.req.length; i++)
      if ((ranks[x.req[i].id] || 0) < x.req[i].qty) return false;
    return true;
  }
  // is the final set of ranks valid (used to allow a removal)?
  function validSet(ranks) {
    for (var id in ranks) {
      if (!ranks[id]) continue;
      var p = idx[id],
        x = p.x;
      if (pointsAbove(ranks, p.ti, x.row) < x.reqPoints) return false;
      for (var i = 0; i < x.req.length; i++)
        if ((ranks[x.req[i].id] || 0) < x.req[i].qty) return false;
    }
    return true;
  }
  // keep the order learnable level by level: postpone points that are not allowed yet
  function normalize(list) {
    var out = [],
      pending = list.slice(),
      ranks = {},
      guard = 0;
    while (pending.length && guard++ < 200) {
      var next = [],
        moved = false;
      pending.forEach(function (id) {
        if (canAdd(ranks, id, out.length)) {
          out.push(id);
          ranks[id] = (ranks[id] || 0) + 1;
          moved = true;
        } else next.push(id);
      });
      pending = next;
      if (!moved) break;
    }
    return out;
  }

  function add(id) {
    var ranks = ranksOf(order);
    if (!canAdd(ranks, id, order.length)) return false;
    order.push(id);
    return true;
  }
  function remove(id) {
    var ranks = ranksOf(order);
    if (!ranks[id]) return false;
    ranks[id]--;
    if (!validSet(ranks)) return false;
    var at = order.lastIndexOf(id);
    order.splice(at, 1);
    order = normalize(order);
    return true;
  }

  /* ---- Wowhead string ---- */
  function encode() {
    var pts = T.trees.map(function (t) {
      return t.talents.map(function () {
        return 0;
      });
    });
    order.forEach(function (id) {
      var p = idx[id];
      pts[p.ti][p.xi]++;
    });
    var parts = pts.map(function (a) {
      return a.join("").replace(/0+$/, "");
    });
    while (parts.length && parts[parts.length - 1] === "") parts.pop();
    var seq = "",
      tree = -1,
      seen = {};
    for (var i = 0; i < order.length;) {
      var p = idx[order[i]],
        j = i;
      while (j < order.length && order[j] === order[i]) j++;
      if (p.ti !== tree) {
        seq += p.ti;
        tree = p.ti;
      }
      var letter = ABC.charAt(p.xi),
        run = j - i;
      seq +=
        !seen[order[i]] && run === p.x.max && p.x.max > 1
          ? letter.toUpperCase()
          : new Array(run + 1).join(letter);
      seen[order[i]] = (seen[order[i]] || 0) + run;
      i = j;
    }
    return "v2" + parts.join("-") + "_t" + talented + (seq ? "/" + seq : "");
  }
  function decode(str) {
    migrationNotice = "";
    // the trees the link was made with: current, before the November 2 changes (T.prevTrees, only for classes whose
    // trees changed) or an older beta link without a prefix (T.legacyTrees); old talents map to current ids by name
    str = str || "";
    var from = "legacy";
    if (str.indexOf(VERSION_PREFIX) === 0) {
      from = "current";
      str = str.slice(VERSION_PREFIX.length);
    } else if (str.indexOf(PREV_PREFIX) === 0) {
      from = T.prevTrees ? "prev" : "current";
      str = str.slice(PREV_PREFIX.length);
    }
    var modern = from === "current";
    var decodeTrees =
      from === "prev" ? T.prevTrees : from === "legacy" && T.legacyTrees ? T.legacyTrees : T.trees;
    var idMap = from === "prev" ? T.prevIds : from === "legacy" ? T.legacyIds : null;
    var m = /^v2([0-9-]*)(?:_t([0-5]))?(?:\/([0-9a-zA-Z]+))?$/.exec(str || "");
    if (!m) return null;
    talented = m[2] ? +m[2] : 0;
    var list = [];
    if (m[3]) {
      var tree = 0;
      for (var i = 0; i < m[3].length; i++) {
        var ch = m[3].charAt(i);
        if (/\d/.test(ch)) {
          tree = +ch;
          continue;
        }
        var xi = ABC.indexOf(ch.toLowerCase()),
          t = decodeTrees[tree],
          x = t && t.talents[xi];
        if (!x) continue;
        var n = ch === ch.toUpperCase() ? x.max : 1;
        for (var k = 0; k < n; k++) list.push(x.id);
      }
    } else {
      m[1].split("-").forEach(function (part, ti) {
        var t = decodeTrees[ti];
        if (!t) return;
        // no order in the link: take talents row by row
        var byRow = t.talents
          .map(function (x, xi) {
            return { x: x, n: +(part.charAt(xi) || 0) };
          })
          .sort(function (a, b) {
            return a.x.row - b.x.row || a.x.col - b.x.col;
          });
        byRow.forEach(function (o) {
          for (var k = 0; k < o.n; k++) list.push(o.x.id);
        });
      });
    }
    var originalCount = list.length;
    if (!modern && idMap)
      list = list
        .map(function (id) {
          return idMap[id];
        })
        .filter(function (id) {
          return id != null && idx[id];
        });
    var result = normalize(list).slice(0, MAX_POINTS);
    if (!modern && originalCount)
      migrationNotice =
        (from === "prev"
          ? tr(
              "Билд собран до правок талантов 2 ноября и перенесён на новые деревья по названиям талантов. Удалённые таланты и лишние ранги убраны, проверьте распределение.",
              "This build was made before the November 2 talent changes and was moved to the new trees by talent name. Removed talents and extra ranks were dropped, so review your choices.",
            )
          : tr(
              "Старый билд беты перенесён на текущие деревья по названиям талантов. Проверьте распределение.",
              "This older beta build was moved to the current trees by talent name. Review your choices.",
            )) +
        (result.length < originalCount
          ? tr(" Не перенесено очков: ", " Points not carried over: ") +
            (originalCount - result.length) +
            "."
          : "");
    return result;
  }

  /* ---- render ---- */
  function tip(x, rank) {
    return (
      "https://www.wowhead.com/forever/" +
      // tipEn or no Russian name: Wowhead's Russian text of this talent is missing or outdated (tools/build-talents.js)
      (en || x.tipEn || x.ru === x.en ? "" : "ru/") +
      "spell=" +
      x.spell +
      "?def=" +
      x.def +
      "&rank=" +
      Math.max(1, rank)
    );
  }
  function draw() {
    var ranks = ranksOf(order),
      spent = treePoints(order),
      total = order.length;
    var html =
      '<div class="tc__bar">' +
      '<div class="tc__sum"><b>' +
      total +
      tr("</b> из ", "</b> of ") +
      MAX_POINTS +
      tr(" очков · нужен уровень <b>", " points · required level <b>") +
      (total ? firstLevel() - 1 + total : "-") +
      "</b>" +
      '<span class="tc__split">' +
      T.trees
        .map(function (t, ti) {
          return esc(treeName(t)) + " " + spent[ti];
        })
        .join(" / ") +
      "</span></div>" +
      '<div class="tc__actions">' +
      tr(
        '<label class="tc__tal" title="Перк наследия: очки талантов начинают приходить с уровня 10 минус ранг. Нужен для ссылки в калькулятор Wowhead и порядка по уровням.">',
        '<label class="tc__tal" title="Legacy perk: your first talent point is at level 10 minus the perk rank. Used for Wowhead export and the level-by-level order.">',
      ) +
      tr(
        '<a href="/tools/legacy/">Талантливый герой</a> <select data-tal aria-label="Ранг перка «Талантливый герой»">',
        '<a href="/en/tools/legacy/">Talented</a> <select data-tal aria-label="Talented perk rank">',
      ) +
      [0, 1, 2, 3, 4, 5]
        .map(function (n) {
          return (
            '<option value="' +
            n +
            '"' +
            (n === talented ? " selected" : "") +
            ">" +
            n +
            "/5" +
            (n
              ? tr(" · с ", " · from level ") + (10 - n) + tr(" ур.", "")
              : "") +
            "</option>"
          );
        })
        .join("") +
      "</select></label>" +
      '<button type="button" class="tc__btn tc__mode' +
      (removeMode ? " is-on" : "") +
      '" data-act="mode">' +
      (removeMode
        ? tr("− Режим: убрать", "− Mode: remove")
        : tr("+ Режим: добавить", "+ Mode: add")) +
      "</button>" +
      tr(
        '<button type="button" class="tc__btn" data-act="share">Скопировать ссылку</button>',
        '<button type="button" class="tc__btn" data-act="share">Copy link</button>',
      ) +
      '<a class="tc__btn" target="_blank" rel="noopener" href="' +
      T.calc +
      "/" +
      encode() +
      tr('">Открыть в Wowhead ↗</a>', '">Open in Wowhead ↗</a>') +
      tr(
        '<button type="button" class="tc__btn tc__btn--ghost" data-act="reset">Сбросить</button></div></div>',
        '<button type="button" class="tc__btn tc__btn--ghost" data-act="reset">Reset</button></div></div>',
      );
    if (migrationNotice)
      html +=
        '<p class="tc__migration" role="status">' +
        esc(migrationNotice) +
        "</p>";
    html +=
      '<div class="tc__trees">' +
      T.trees
        .map(function (t, ti) {
          var rows =
            Math.max.apply(
              null,
              t.talents.map(function (x) {
                return x.row;
              }),
            ) + 1;
          var cells = t.talents
            .map(function (x) {
              var r = ranks[x.id] || 0,
                can = canAdd(ranks, x.id, total);
              var st =
                r >= x.max
                  ? "is-max"
                  : r > 0
                    ? "is-some"
                    : can
                      ? "is-open"
                      : "is-locked";
              return (
                '<a class="tc__t ' +
                st +
                '" style="grid-row:' +
                (x.row + 1) +
                ";grid-column:" +
                (x.col + 1) +
                '" href="' +
                tip(x, r || 1) +
                '" data-id="' +
                x.id +
                '" aria-label="' +
                esc(tr(x.ru, x.en)) +
                " " +
                r +
                "/" +
                x.max +
                '">' +
                '<img src="/assets/img/icons/56/' +
                esc(x.icon) +
                '.webp" alt="" width="36" height="36" loading="lazy">' +
                '<span class="tc__rank">' +
                r +
                "/" +
                x.max +
                "</span></a>"
              );
            })
            .join("");
          var arrows = t.talents
            .map(function (x) {
              return x.req
                .map(function (q) {
                  var from = idx[q.id] && idx[q.id].x;
                  if (!from) return "";
                  var on = (ranks[q.id] || 0) >= q.qty ? " is-on" : "";
                  if (from.col === x.col)
                    return (
                      '<span class="tc__arrow tc__arrow--v' +
                      on +
                      '" style="grid-column:' +
                      (x.col + 1) +
                      ";grid-row:" +
                      (from.row + 1) +
                      " / " +
                      (x.row + 2) +
                      '"></span>'
                    );
                  if (from.row === x.row)
                    return (
                      '<span class="tc__arrow tc__arrow--h' +
                      on +
                      '" style="grid-row:' +
                      (x.row + 1) +
                      ";grid-column:" +
                      (Math.min(from.col, x.col) + 1) +
                      " / " +
                      (Math.max(from.col, x.col) + 2) +
                      '"></span>'
                    );
                  return "";
                })
                .join("");
            })
            .join("");
          return (
            '<section class="tc__tree">' +
            '<header class="tc__head"><img src="/assets/img/icons/56/' +
            esc(t.icon) +
            '.webp" alt="" width="28" height="28"><b>' +
            esc(treeName(t)) +
            "</b><span>" +
            spent[ti] +
            "</span>" +
            (spent[ti]
              ? '<button type="button" class="tc__clear" data-tree="' +
                ti +
                tr(
                  '" title="Сбросить ветку">×</button>',
                  '" title="Reset tree">×</button>',
                )
              : "") +
            "</header>" +
            '<div class="tc__grid" style="grid-template-rows:repeat(' +
            rows +
            ',auto)">' +
            arrows +
            cells +
            "</div></section>"
          );
        })
        .join("") +
      "</div>";
    // order by level
    var seen = {};
    html +=
      '<details class="tc__order"' +
      (order.length ? " open" : "") +
      tr(
        "><summary>Порядок изучения по уровням</summary>",
        "><summary>Level-by-level order</summary>",
      ) +
      (order.length
        ? "<ol>" +
          order
            .map(function (id, i) {
              seen[id] = (seen[id] || 0) + 1;
              var x = idx[id].x;
              return (
                "<li><span>" +
                (firstLevel() + i) +
                "</span>" +
                esc(tr(x.ru, x.en)) +
                " <small>" +
                seen[id] +
                "/" +
                x.max +
                "</small></li>"
              );
            })
            .join("") +
          "</ol>"
        : tr(
            "<p>Пока пусто: кликайте по талантам, и порядок запишется сам.</p>",
            "<p>No points yet. Click talents to record your leveling order.</p>",
          )) +
      "</details>";
    root.innerHTML = html;
    var hash = order.length || talented ? "#" + VERSION_PREFIX + encode() : "";
    if (location.hash !== hash)
      history.replaceState(
        null,
        "",
        location.pathname + location.search + hash,
      );
    syncPresets(hash.slice(1));
    if (window.$WowheadPower && $WowheadPower.refreshLinks)
      try {
        $WowheadPower.refreshLinks();
      } catch (e) {}
    else if (window.WH && WH.Tooltips && WH.Tooltips.refreshLinks)
      try {
        WH.Tooltips.refreshLinks();
      } catch (e) {}
    drawSaved();
  }

  root.addEventListener("click", function (e) {
    var t = e.target.closest(".tc__t");
    if (t) {
      e.preventDefault();
      var id = +t.getAttribute("data-id");
      if (removeMode || e.shiftKey ? remove(id) : add(id)) draw();
      return;
    }
    var b = e.target.closest("[data-act],[data-tree]");
    if (!b) return;
    var act = b.getAttribute("data-act");
    if (act === "reset") {
      order = [];
      draw();
    } else if (act === "mode") {
      removeMode = !removeMode;
      draw();
    } else if (act === "share") {
      var url = location.href;
      (navigator.clipboard
        ? navigator.clipboard.writeText(url)
        : Promise.reject()
      ).then(
        function () {
          flash(b, tr("Скопировано", "Copied"));
        },
        function () {
          prompt(tr("Ссылка на билд:", "Build link:"), url);
        },
      );
    } else if (b.hasAttribute("data-tree")) {
      var ti = +b.getAttribute("data-tree");
      order = normalize(
        order.filter(function (id) {
          return idx[id].ti !== ti;
        }),
      );
      draw();
    }
  });
  root.addEventListener("change", function (e) {
    var sel = e.target.closest("[data-tal]");
    if (!sel) return;
    talented = Math.max(0, Math.min(5, +sel.value || 0));
    draw();
  });
  root.addEventListener("contextmenu", function (e) {
    var t = e.target.closest(".tc__t");
    if (!t) return;
    e.preventDefault();
    if (remove(+t.getAttribute("data-id"))) draw();
  });
  function flash(el, text) {
    var old = el.textContent;
    el.textContent = text;
    setTimeout(function () {
      el.textContent = old;
    }, 1400);
  }

  /* ---- saved builds (this browser only) ---- */
  var box = document.getElementById("tcalc-saved");
  function loadSaved() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || [];
    } catch (e) {
      return [];
    }
  }
  function storeSaved(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch (e) {}
  }
  function drawSaved() {
    if (!box) return;
    var list = loadSaved();
    box.innerHTML =
      tr(
        '<form class="tc-save"><input name="n" maxlength="40" placeholder="Название билда, например «Мечи 30»" aria-label="Название билда"><button class="tc__btn" ',
        '<form class="tc-save"><input name="n" maxlength="40" placeholder="Build name, e.g. Swords 30" aria-label="Build name"><button class="tc__btn" ',
      ) +
      (order.length ? "" : "disabled") +
      tr(">Сохранить</button></form>", ">Save</button></form>") +
      (list.length
        ? '<ul class="tc-saved">' +
          list
            .map(function (b, i) {
              return (
                '<li><a href="#' +
                esc(b.code) +
                '" data-load="' +
                i +
                '">' +
                esc(b.name) +
                "</a><small>" +
                esc(b.split) +
                '</small><button type="button" data-del="' +
                i +
                tr(
                  '" aria-label="Удалить">×</button></li>',
                  '" aria-label="Delete">×</button></li>',
                )
              );
            })
            .join("") +
          "</ul>"
        : tr(
            '<p class="tc-saved__empty">Сохранённые билды хранятся только в этом браузере.</p>',
            '<p class="tc-saved__empty">Saved builds are stored only in this browser.</p>',
          ));
  }
  if (box) {
    box.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!order.length) return;
      var name =
        (e.target.elements.namedItem("n").value || "").trim() ||
        tr("Билд ", "Build ") + (loadSaved().length + 1);
      var spent = treePoints(order),
        list = loadSaved();
      list.unshift({
        name: name,
        code: VERSION_PREFIX + encode(),
        split: spent.join("/"),
      });
      storeSaved(list.slice(0, 30));
      drawSaved();
    });
    box.addEventListener("click", function (e) {
      var l = e.target.closest("[data-load]"),
        d = e.target.closest("[data-del]"),
        list = loadSaved();
      if (l) {
        e.preventDefault();
        order = decode(list[+l.getAttribute("data-load")].code) || [];
        draw();
        window.scrollTo({ top: root.offsetTop - 90, behavior: "smooth" });
      }
      if (d) {
        list.splice(+d.getAttribute("data-del"), 1);
        storeSaved(list);
        drawSaved();
      }
    });
  }

  /* ---- ready builds (#tc-presets, PvP builds from the guides): a card links to its hash, the chosen build's
     explanation is shown under the cards until the trees are changed by hand ---- */
  var presetPending = null,
    presetActive = null,
    presetCanon = "";
  function presetsBox() {
    return document.getElementById("tc-presets");
  }
  function presetFor(code) {
    var box = presetsBox();
    if (!box || !code) return null;
    var a = box.querySelector('[data-hash="' + code.replace(/"/g, "") + '"]');
    return a ? a.getAttribute("data-preset") : null;
  }
  function syncPresets(current) {
    var box = presetsBox();
    if (!box) return;
    if (presetPending) {
      presetActive = presetPending;
      presetCanon = current;
      presetPending = null;
    } else if (presetActive && current !== presetCanon) presetActive = null;
    box.querySelectorAll("[data-preset]").forEach(function (a) {
      var on = a.getAttribute("data-preset") === presetActive;
      a.classList.toggle("is-on", on);
      if (on) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
    box.querySelectorAll("[data-preset-info]").forEach(function (d) {
      d.hidden = d.getAttribute("data-preset-info") !== presetActive;
    });
    // a build opened from a link sits in the other tab: show that tab
    var card =
      presetActive && box.querySelector('[data-preset="' + presetActive + '"]');
    var panel = card && card.closest("[data-tc-panel]");
    if (panel && panel.hidden) presetTab(panel.getAttribute("data-tc-panel"));
  }
  // tabs of the ready builds: PvP / PvE
  function presetTab(name) {
    var box = presetsBox();
    if (!box) return;
    box.querySelectorAll("[data-tc-tab]").forEach(function (b) {
      var on = b.getAttribute("data-tc-tab") === name;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", String(on));
    });
    box.querySelectorAll("[data-tc-panel]").forEach(function (p) {
      p.hidden = p.getAttribute("data-tc-panel") !== name;
    });
  }
  document.addEventListener("click", function (e) {
    var tab = e.target.closest("#tc-presets [data-tc-tab]");
    if (tab) presetTab(tab.getAttribute("data-tc-tab"));
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest("#tc-presets [data-preset]");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    presetPending = a.getAttribute("data-preset");
    // the same hash again fires no hashchange: redraw by hand
    if (location.hash === "#" + a.getAttribute("data-hash")) {
      e.preventDefault();
      order = decode(a.getAttribute("data-hash")) || [];
      draw();
    }
  });
  // other class: take its cards from its own page (same language)
  function loadPresets(cls, cb) {
    var box = presetsBox();
    if (!box || box.getAttribute("data-cls") === cls || !window.fetch)
      return cb();
    fetch(prefix + "/tools/talents/" + cls + "/")
      .then(function (r) {
        return r.text();
      })
      .then(function (html) {
        var next = new DOMParser()
          .parseFromString(html, "text/html")
          .getElementById("tc-presets");
        box.innerHTML = next ? next.innerHTML : "";
      })
      .catch(function () {
        box.innerHTML = "";
      })
      .then(function () {
        box.setAttribute("data-cls", cls);
        presetActive = null;
        cb();
      });
  }

  /* ---- switch class in place ---- */
  function loadClass(cls, cb) {
    if (WOWBASE.talents[cls]) return cb();
    var sc = document.createElement("script");
    sc.src = "/data/talents-" + cls + ".js";
    sc.onload = cb;
    document.head.appendChild(sc);
  }
  function header(cls) {
    var m = META[cls];
    if (!m) return;
    page.style.setProperty("--cc", m.color);
    var h = document.getElementById("tc-h1");
    if (h)
      h.textContent = uk ? "Калькулятор талантів: " + tr(m.ru,m.en) : en
        ? m.en + " talent calculator"
        : "Калькулятор талантов " + m.gen;
    var ic = document.getElementById("tc-icon");
    if (ic) ic.src = m.icon;
    var card = document.getElementById("tc-cls");
    if (card) {
      card.hidden = !m.page;
      card.href = m.page;
      card.querySelector("img").src = m.icon;
      card.querySelector("b").textContent = uk ? tr(m.ru,m.en) + " у WoW Forever" : en
        ? m.en + " in WoW Forever"
        : m.ru + " в WoW Forever";
    }
    var ln = document.getElementById("tc-links");
    if (ln)
      ln.innerHTML =
        (m.page
          ? '<a href="' +
            m.page +
            tr('">Знакомство с классом →</a>', '">Class overview →</a>')
          : "") +
        (m.guide
          ? '<a href="' +
            m.guide +
            tr(
              '">Готовые билды для прокачки →</a>',
              m.guideEn
                ? '">Leveling builds →</a>'
                : '">Leveling builds (Russian) →</a>',
            )
          : "");
    document.title = uk ? "Калькулятор талантів " + tr(m.ru,m.en) + " у WoW Forever - WowCamp" : en
      ? m.en + " talent calculator for WoW Forever - WowCamp"
      : "Калькулятор талантов " + m.gen + " WoW Forever - WowCamp";
    var classPath = "/tools/talents/" + cls + "/";
    document.querySelectorAll("[data-lang]").forEach(function (a) {
      a.href =
        (a.dataset.lang === "uk" ? "/uk" : a.dataset.lang === "en" ? "/en" : "") + classPath + location.search;
    });
    var canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      var url = new URL(prefix + classPath, canonical.href).href;
      canonical.href = url;
      document
        .querySelectorAll('meta[property="og:url"]')
        .forEach(function (el) {
          el.content = url;
        });
      document
        .querySelectorAll('link[rel="alternate"][hreflang]')
        .forEach(function (el) {
          el.href = new URL(
            (el.hreflang === "uk" ? "/uk" : el.hreflang === "en" ? "/en" : "") + classPath,
            url,
          ).href;
        });
    }
    var description = uk ? "Таланти " + tr(m.ru,m.en) + " у WoW Forever: готові білди, порядок вивчення за рівнями й експорт у Wowhead." : en
      ? "Plan your " +
        m.en +
        " talents in WoW Forever: Forever talent trees, level-by-level point order, saved builds, shareable links and Wowhead export."
      : "Калькулятор талантов " +
        m.gen +
        " для WoW Forever на русском: деревья Forever, порядок очков по уровням 10-60, ссылка на билд и экспорт в Wowhead.";
    document
      .querySelectorAll(
        'meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]',
      )
      .forEach(function (el) {
        el.content = description;
      });
    document
      .querySelectorAll('meta[property="og:title"], meta[name="twitter:title"]')
      .forEach(function (el) {
        el.content = document.title.replace(/ - WowCamp$/, "");
      });
    document.querySelectorAll(".tc-classes [data-cls]").forEach(function (a) {
      a.classList.toggle("is-on", a.getAttribute("data-cls") === cls);
    });
    root.setAttribute("data-cls", cls);
  }
  function switchClass(cls, push, hash) {
    loadClass(cls, function () {
      loadPresets(cls, function () {
        setData(cls);
        header(cls);
        if (push)
          history.pushState(
            { cls: cls },
            "",
            prefix + "/tools/talents/" + cls + "/" + location.search,
          );
        presetPending = presetFor(hash);
        order = decode(hash || "") || [];
        draw();
      });
    });
  }
  var nav = document.querySelector(".tc-classes");
  if (nav)
    nav.addEventListener("click", function (e) {
      var a = e.target.closest("[data-cls]");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      var cls = a.getAttribute("data-cls");
      if (cls !== CLS) switchClass(cls, true);
    });
  window.addEventListener("popstate", function () {
    var m = /\/tools\/talents\/([a-z]+)\//.exec(location.pathname);
    if (m && m[1] !== CLS && META[m[1]])
      switchClass(m[1], false, location.hash.slice(1));
  });

  window.addEventListener("hashchange", function () {
    var o = decode(location.hash.slice(1));
    if (o) {
      order = o;
      draw();
    }
  }); // decode also sets the Talented rank
  presetPending = presetFor(location.hash.slice(1));
  order = decode(location.hash.slice(1)) || [];
  draw();
})();
