/* OMNI-KEY: Пульт управления (только чтение). Без ключей, без подписей, без отправки данных. */
(function () {
  "use strict";
  var C = window.OMNI, E = window.ethers;
  var $ = function (id) { return document.getElementById(id); };
  var RPCS = [C.RPC, "https://bsc-dataseed1.binance.org", "https://bsc-rpc.publicnode.com"];
  var ERC20 = ["function balanceOf(address) view returns (uint256)"];
  var CL = ["function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)"];
  var GP = ["function minted(uint256) view returns (uint256)", "function maxSupply(uint256) view returns (uint256)"];
  var PAIR = ["function getReserves() view returns (uint112,uint112,uint32)", "function token0() view returns (address)", "function totalSupply() view returns (uint256)", "function balanceOf(address) view returns (uint256)"];
  var VEST = ["function released() view returns (uint256)", "function releasable() view returns (uint256)"];
  var TIERS = [["Alpha", 9], ["Beta", 49], ["Gamma", 199], ["Omega", 999]];
  var DAY = 86400000;
  var KEY = "ok_ctl_v1";

  /* ---------- маленькие помощники ---------- */
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  var nf = function (n, d) { return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: d == null ? 0 : d }).format(n); };
  var fe = function (x) { return Number(E.formatUnits(x, 18)); };
  function row(label, value, state) {
    var r = el("div", "row"); var l = el("span"); if (state) { l.appendChild(el("i", "dot " + state)); }
    l.appendChild(document.createTextNode(label)); r.appendChild(l); var v = el("b", "mono", value); r.appendChild(v); return r;
  }
  function note(t) { return el("p", "note", t); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  var S = load();

  /* ---------- даты ---------- */
  function daysTo(iso) { return Math.ceil((new Date(iso + "T00:00:00Z").getTime() - Date.now()) / DAY); }
  function fmtDate(iso) { return new Date(iso + "T00:00:00Z").toLocaleDateString("ru-RU", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }); }
  function cliffEnd() { return new Date((C.VESTING_START + C.VESTING_CLIFF_S) * 1000).toISOString().slice(0, 10); }
  var DATES = [
    ["Ответ из кадров ГУНП (ждём)", "2026-12-12", "Если ответа нет, напомнить кадрам или подать обращение в НАЗК (шаблон B)."],
    ["Консультация адвоката (январь)", "2027-01-31", "Вопросы: кто принимает деньги за пропуска, ФЛП, налог на крипту."],
    ["Конец срока ожидания вестинга", cliffEnd(), "Команда сможет забирать токены. До этого: аппаратный кошелёк и Safe."],
    ["Декларация за 2026 (только если вы субъект Закона)", "2027-04-01", "Если кадры скажут, что вы не субъект, пункт можно удалить."],
    ["Закон о виртуальных активах вступает в силу", "2027-07-01", "Проверить подпись Президента и обновить правовые тексты."],
    ["Разблокировка LP (PinkLock)", C.LP_LOCK_UNTIL, "Решение о продлении публикуем не позднее чем за 30 дней."],
    ["Истекает security.txt", "2027-11-17", "Обновить дату в файле security.txt."],
    ["Продление домена omnikeykiix.com", "2027-11-20", "Автопродление включено: проверить карту в Cloudflare."]
  ];
  function dueClass(d) { return d < 0 ? "late" : d <= 14 ? "soon" : ""; }
  function dueText(d) { return d < 0 ? "просрочено на " + nf(-d) + " дн." : d === 0 ? "сегодня" : "через " + nf(d) + " дн."; }

  function renderDates() {
    var box = clear($("dates"));
    DATES.forEach(function (x) {
      var d = daysTo(x[1]); var r = el("div", "task"); var c = el("div");
      var t = el("span", "t", x[0]); t.style.display = "block"; c.appendChild(t);
      c.appendChild(el("span", "due " + dueClass(d), fmtDate(x[1]) + " · " + dueText(d)));
      c.appendChild(el("span", "due", x[2])); r.appendChild(c); box.appendChild(r);
    });
  }

  /* ---------- недельная проверка ---------- */
  function renderWeek() {
    var box = clear($("weekBox")); var last = S.lastCheck ? new Date(S.lastCheck) : null;
    var age = last ? Math.floor((Date.now() - last.getTime()) / DAY) : null;
    var due = age === null || age >= 7;
    var h = el("h2", null, due ? "Пора на недельную проверку" : "Недельная проверка пройдена"); box.appendChild(h);
    box.appendChild(note(last ? "Последняя отметка: " + last.toLocaleDateString("ru-RU") + " (" + age + " дн. назад)." : "Отметок пока нет."));
    box.appendChild(note("Раз в неделю: 1) посмотри светофор ниже, 2) сверь газ и баланс, 3) пролистай чек-лист, 4) отложи часть в копилку на кошелёк."));
    var b = el("button", "btn sm", "Я проверил(а) на этой неделе"); b.type = "button";
    b.addEventListener("click", function () { S.lastCheck = new Date().toISOString(); save(S); renderWeek(); });
    box.appendChild(b);
  }

  /* ---------- копилка ---------- */
  function renderHw() {
    var inp = $("hwSaved"); var goal = 100;
    if (S.hw != null && document.activeElement !== inp) inp.value = S.hw;
    var v = Math.max(0, Number(inp.value) || 0); var p = Math.min(100, Math.round(v / goal * 100));
    $("hwPct").textContent = "$" + nf(v) + " / $" + goal; $("hwBar").style.width = p + "%";
    $("hwNote").textContent = v >= goal ? "Сумма собрана. Пора заказывать кошелёк (только у официального поставщика) и настраивать Safe." : "Осталось отложить $" + nf(goal - v) + ". Срок: желательно до конца срока ожидания вестинга (" + fmtDate(cliffEnd()) + "), крайний срок: до разблокировки LP (" + fmtDate(C.LP_LOCK_UNTIL) + ").";
  }
  $("hwSaved").addEventListener("input", function () { S.hw = Math.max(0, Number($("hwSaved").value) || 0); save(S); renderHw(); });

  /* ---------- чек-лист ---------- */
  var DEFAULT_TASKS = [
    ["hr", "Ответ из кадров ГУНП о статусе должности (письмо отправлено)", "2026-12-12"],
    ["twofa", "2FA через приложение (без SMS): Gmail проекта, Cloudflare, GitHub, Telegram, X. Коды восстановления на бумаге", ""],
    ["alpha", "Тест-покупка Alpha $9 (ждём BNB) и вход в закрытый канал", ""],
    ["xposts", "Публикации в X по списку (28 постов, планировщик X)", ""],
    ["hw", "Аппаратный кошелёк (бюджет до $100)", ""],
    ["lawyer", "Консультация адвоката: кто принимает оплату, ФЛП, налог на крипту", "2027-01-31"],
    ["safe", "Safe 2-из-3, передача получателя вестинга и владения контрактами", "2027-02-06"],
    ["mailrt", "Cloudflare Email Routing: contact@omnikeykiix.com", ""],
    ["bscinfo", "Профиль токена на BscScan и GeckoTerminal (логотип, ссылки)", ""],
    ["watch", "Дозор: автоматические события в Telegram (следующий этап)", ""]
  ];
  function tasks() { if (!S.tasks) S.tasks = DEFAULT_TASKS.map(function (t) { return { id: t[0], t: t[1], due: t[2], done: false }; }); return S.tasks; }
  function renderTasks() {
    var box = clear($("tasks")); var list = tasks();
    var done = list.filter(function (x) { return x.done; }).length;
    box.appendChild(note("Выполнено " + done + " из " + list.length));
    var bar = el("div", "bar"); var i = el("i"); i.style.width = Math.round(done / Math.max(1, list.length) * 100) + "%"; bar.appendChild(i); box.appendChild(bar);
    list.forEach(function (x, idx) {
      var r = el("label", "task" + (x.done ? " done" : "")); var cb = el("input"); cb.type = "checkbox"; cb.checked = !!x.done;
      cb.addEventListener("change", function () { x.done = cb.checked; save(S); renderTasks(); });
      var c = el("div"); c.appendChild(el("span", "t", x.t));
      if (x.due) { var d = daysTo(x.due); c.appendChild(el("span", "due " + (x.done ? "" : dueClass(d)), "срок: " + fmtDate(x.due) + (x.done ? "" : " · " + dueText(d)))); }
      r.appendChild(cb); r.appendChild(c); box.appendChild(r);
    });
  }
  $("addTask").addEventListener("click", function () {
    var v = $("newTask").value.trim().slice(0, 140); if (!v) return;
    tasks().push({ id: "u" + Date.now(), t: v, due: "", done: false }); $("newTask").value = ""; save(S); renderTasks();
  });
  $("resetTasks").addEventListener("click", function () { if (confirm("Сбросить чек-лист к стандартному?")) { delete S.tasks; save(S); renderTasks(); } });

  /* ---------- блокчейн ---------- */
  var provider = null, pIdx = 0;
  function mk(i) { return new E.JsonRpcProvider(RPCS[i], undefined, { staticNetwork: E.Network.from(56), batchMaxCount: 1 }); }
  function withRpc(fn) {
    var tries = 0;
    function go() { provider = provider || mk(pIdx); return fn(provider).catch(function (e) { if (++tries >= RPCS.length) throw e; pIdx = (pIdx + 1) % RPCS.length; provider = mk(pIdx); return go(); }); }
    return go();
  }
  async function read(p) {
    var o = {}; var blk = await p.getBlock("latest"); o.blockTs = blk.timestamp; o.block = blk.number;
    var cl = new E.Contract(C.CHAINLINK_BNB, CL, p); o.bnbUsd = Number((await cl.latestRoundData())[1]) / 1e8;
    o.bnb = fe(await p.getBalance(C.TEAM_WALLET));
    var u = new E.Contract(C.PAY_TOKENS.USDT, ERC20, p), c = new E.Contract(C.PAY_TOKENS.USDC, ERC20, p), k = new E.Contract(C.KIIX_TOKEN, ERC20, p);
    o.usdt = fe(await u.balanceOf(C.TEAM_WALLET)); o.usdc = fe(await c.balanceOf(C.TEAM_WALLET)); o.kiix = fe(await k.balanceOf(C.TEAM_WALLET));
    var g = new E.Contract(C.GATEPASS, GP, p); o.passes = [];
    for (var i = 0; i < 4; i++) o.passes.push([Number(await g.minted(i)), Number(await g.maxSupply(i))]);
    var pair = new E.Contract(C.PAIR, PAIR, p); var res = await pair.getReserves(); var t0 = (await pair.token0()).toLowerCase();
    var k0 = t0 === C.KIIX_TOKEN.toLowerCase(); o.rB = fe(k0 ? res[1] : res[0]); o.rK = fe(k0 ? res[0] : res[1]);
    o.tvl = 2 * o.rB * o.bnbUsd; o.price = o.rB * o.bnbUsd / o.rK;
    var lpTot = await pair.totalSupply(), lpLock = await pair.balanceOf(C.PINKLOCK); o.lpPct = Number(lpLock * 10000n / lpTot) / 100;
    var v = new E.Contract(C.VESTING, VEST, p); o.vRel = fe(await v.released()); o.vAvail = fe(await v.releasable()); o.vBal = fe(await k.balanceOf(C.VESTING));
    return o;
  }

  function renderChain(o) {
    var age = Math.max(0, Math.floor(Date.now() / 1000) - o.blockTs);
    var m = clear($("money"));
    var gasTx = Math.floor(o.bnb / 0.0001);
    m.appendChild(row("BNB на газ (кошелёк команды)", nf(o.bnb, 5) + " BNB", o.bnb >= 0.005 ? "ok" : o.bnb >= 0.001 ? "warn" : "bad"));
    m.appendChild(row("≈ в долларах", "$" + nf(o.bnb * o.bnbUsd, 2)));
    m.appendChild(row("Хватит примерно на", nf(gasTx) + " простых транзакций"));
    m.appendChild(row("USDT", nf(o.usdt, 2)));
    m.appendChild(row("USDC", nf(o.usdc, 2)));
    m.appendChild(row("KIIX свободные", nf(o.kiix, 0)));
    m.appendChild(note("Порог газа: меньше 0.005 BNB жёлтый, меньше 0.001 BNB красный. Курс BNB: $" + nf(o.bnbUsd, 2) + " (Chainlink)."));

    var p = clear($("passes")); var total = 0, minted = 0;
    o.passes.forEach(function (x, i) { total += x[0] * TIERS[i][1]; minted += x[0]; p.appendChild(row(TIERS[i][0] + " ($" + TIERS[i][1] + ")", x[0] + " из " + nf(x[1]))); });
    p.appendChild(row("Всего продано", String(minted) + " шт."));
    p.appendChild(row("По прайсу уровней", "$" + nf(total)));
    p.appendChild(note("Это счёт по контракту, включая ваши тестовые покупки. Оплата идёт напрямую в кошелёк проекта, контракт денег не хранит."));

    var l = clear($("liq"));
    l.appendChild(row("Цена KIIX", "$" + o.price.toLocaleString("ru-RU", { maximumFractionDigits: Math.min(12, Math.max(2, -Math.floor(Math.log10(o.price)) + 2)) })));
    l.appendChild(row("Ликвидность пула", "$" + nf(o.tvl, 2), o.tvl >= 1000 ? "ok" : o.tvl >= 20 ? "warn" : "bad"));
    l.appendChild(row("LP в замке", nf(o.lpPct, 2) + " %", o.lpPct >= 99 ? "ok" : "bad"));
    l.appendChild(row("До разблокировки LP", nf(daysTo(C.LP_LOCK_UNTIL)) + " дн."));
    l.appendChild(row("Вестинг: в контракте", nf(o.vBal, 0) + " KIIX"));
    l.appendChild(row("Вестинг: выдано / можно забрать", nf(o.vRel, 0) + " / " + nf(o.vAvail, 0)));
    return age;
  }

  /* ---------- светофор систем ---------- */
  function sysRow(box, label, state, text) { box.appendChild(row(label, text, state)); }
  async function checkSystems(age, chainOk) {
    var box = clear($("sys"));
    sysRow(box, "Блокчейн (BSC)", chainOk ? (age < 60 ? "ok" : age < 600 ? "warn" : "bad") : "bad", chainOk ? "последний блок " + age + " с назад" : "нет данных");
    var t0 = Date.now();
    try { var r = await fetch("index.html?cb=" + Date.now(), { cache: "no-store" }); sysRow(box, "Сайт omnikeykiix.com", r.ok ? "ok" : "bad", r.ok ? "работает (" + (Date.now() - t0) + " мс)" : "ошибка " + r.status); }
    catch (e) { sysRow(box, "Сайт omnikeykiix.com", "bad", "не открывается"); }
    try {
      var g = await fetch(C.GATE_API + "/health", { cache: "no-store" }); var j = await g.json();
      sysRow(box, "Шлюз Alpha (Worker)", j && j.ok && j.configured ? "ok" : "warn", j && j.ok ? (j.configured ? "работает, настроен" : "работает, не настроен") : "ответ странный");
    } catch (e) { sysRow(box, "Шлюз Alpha (Worker)", "bad", "не отвечает"); }
    box.appendChild(note("Автопостинг Telegram проверяется глазами: открой t.me/OMNIKEYKIIX, посты выходят в 07:00 и 11:00 UTC. Автоматический «Дозор» добавим следующим этапом."));
  }

  async function refresh() {
    $("upd").textContent = "Обновляю…";
    try {
      var o = await withRpc(read); var age = renderChain(o); await checkSystems(age, true);
      $("upd").textContent = "Обновлено: " + new Date().toLocaleTimeString("ru-RU");
    } catch (e) {
      ["money", "passes", "liq"].forEach(function (id) { clear($(id)).appendChild(note("Не удалось прочитать блокчейн. Нажми «Обновить» через минуту.")); });
      await checkSystems(0, false); $("upd").textContent = "Ошибка чтения сети.";
    }
  }
  $("refresh").addEventListener("click", refresh);

  renderWeek(); renderHw(); renderTasks(); renderDates(); refresh();
  setInterval(refresh, 120000);
})();
