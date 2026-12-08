// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by the
// entry program) and renders the ranked board, a filterable table, a per-protocol
// detail view with the model's own breakdown and farm plan, and the live-token
// comparison table. No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var M = DATA.model || {};
  var GROWTH_WEIGHT = M.growth_weight !== undefined ? M.growth_weight : 0.5;
  var GROWTH_FLOOR = M.growth_floor !== undefined ? M.growth_floor : -60;
  var GROWTH_CAP = M.growth_cap !== undefined ? M.growth_cap : 120;
  var MAT_FLOOR = M.maturity_floor !== undefined ? M.maturity_floor : 0.6;
  var MAT_RANGE = M.maturity_range !== undefined ? M.maturity_range : 0.4;
  var MAT_DAYS = M.maturity_days !== undefined ? M.maturity_days : 1095;
  var UNKNOWN_AGE = M.unknown_age_days !== undefined ? M.unknown_age_days : 365;
  var CHAIN_STEP = M.chain_step !== undefined ? M.chain_step : 0.03;
  var CHAIN_MAX = M.chain_max_extra !== undefined ? M.chain_max_extra : 4;

  var state = { q: '', category: 'all', chain: 'all', tab: 'pre', sort: 'implied', dir: -1, selected: null };

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return (n === null || n === undefined || !isFinite(n)) ? 'n/a' : n.toFixed(4); }
  function esc(s) { return String(s === null || s === undefined ? '' : s); }

  // The model, in one place. The page recomputes every row from the snapshot
  // figures and checks the number the board carries, so the page's code and the
  // board's data are visibly the same arithmetic run twice. The benchmark
  // comes from the row; growth, maturity and chain are recomputed here from
  // the row's figures.
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function modelOf(row) {
    var growth = clamp(row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d, GROWTH_FLOOR, GROWTH_CAP);
    var growthMult = 1 + (growth / 100) * GROWTH_WEIGHT;
    var age = row.age_days === null || row.age_days === undefined ? UNKNOWN_AGE : row.age_days;
    var maturity = MAT_FLOOR + (clamp(age, 0, MAT_DAYS) / MAT_DAYS) * MAT_RANGE;
    var chains = row.chains || [];
    var chainMult = 1 + clamp(chains.length - 1, 0, CHAIN_MAX) * CHAIN_STEP;
    var benchmark = row.benchmark_multiple;
    var base = row.tvl_usd * benchmark;
    var implied = Math.max(1, Math.round(base * growthMult * maturity * chainMult));
    return { growth: growth, growthMult: growthMult, age: age, maturity: maturity, chainMult: chainMult, benchmark: benchmark, base: base, implied: implied };
  }

  // The farm plan is the same derivation the board writer uses: category, chains,
  // TVL and age decide the action, the capital, the hold and every cost and time.
  // No name is special-cased. Each step is "Action. Cost: .... Time: ...."
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function coreAction(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name;
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain;
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open';
  }
  function secondAction(p, capital, chain) {
    var chains = p.chains || [];
    if (chains.length >= 2) return 'Repeat the $' + capital + ' core action on ' + chains[1] + ' through ' + p.name + ' and keep a record of the transaction.';
    return 'Use a second feature of ' + p.name + ' on ' + chain + ' — borrow, swap, vote or a second pool — and keep a record of the transaction.';
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = capital >= 150 ? 8 : 4;
    var steps = [
      'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase stored offline. Cost: under $3 of gas for the first transaction. Time: 5 minutes.',
      coreAction(p, capital, chain) + '. Cost: $' + capital + ' of capital and about $' + gas + ' of gas. Time: 15 minutes to set up.',
      secondAction(p, capital, chain) + ' Cost: about $2 of gas. Time: 10 minutes.',
      'Do one qualifying action every week, such as a deposit, a borrow, a swap or a vote. Cost: about $2 of gas a week. Time: 10 minutes a week.',
      'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot. Cost: the $' + capital + ' stays in the position. Time: ' + hold + ' days.',
      "Before you withdraw, open " + p.name + "'s official points or rewards page and claim only from a link it publishes, then write the wallet, the date and every transaction in a farm log. Cost: no fee to check, and never pay to claim. Time: 10 minutes."
    ];
    return steps.map(function (s) {
      if (s.length > 600) s = s.slice(0, 597) + '...';
      if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
      return s;
    });
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // Hash views for screenshots, no manual interaction needed:
  // #board (default), #detail=<slug>, #filtered (Dexs + implied desc).
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    if (hash === 'board') return;
    if (hash === 'filtered') { state.category = 'Dexs'; state.sort = 'implied'; state.dir = -1; return; }
    var m = hash.match(/^detail=(.+)$/);
    if (m) { state.selected = decodeURIComponent(m[1]); return; }
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('sort')) state.sort = params.get('sort');
    if (params.get('dir')) state.dir = parseInt(params.get('dir'), 10) || -1;
  }
  function writeHash() {
    if (state.selected) { window.history.replaceState(null, '', '#detail=' + encodeURIComponent(state.selected)); return; }
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre') params.set('tab', state.tab);
    if (state.sort !== 'implied' || state.dir !== -1) { params.set('sort', state.sort); params.set('dir', String(state.dir)); }
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).some(function (c) { return c === state.chain; })) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortValue(r, key) {
    if (key === 'name') return r.name.toLowerCase();
    if (key === 'tvl') return r.tvl_usd;
    if (key === 'growth') return r.change_7d === null || r.change_7d === undefined ? -Infinity : r.change_7d;
    if (key === 'age') return r.age_days === null || r.age_days === undefined ? Infinity : r.age_days;
    return r.implied_value_usd;
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av = sortValue(a, key), bv = sortValue(b, key);
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function sortedLive(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = Infinity; bv = Infinity; }
      else { av = a.mcap_usd || 0; bv = b.mcap_usd || 0; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function renderMeta() {
    var meta = document.getElementById('top-meta');
    meta.textContent = '';
    meta.appendChild(el('span', { class: 'chip' }, 'Snapshot ', el('b', { text: esc(DATA.as_of) })));
    meta.appendChild(el('span', { class: 'chip' }, 'Model ', el('b', { text: esc(DATA.model_version || 'radar-2') })));
    meta.appendChild(el('span', { class: 'chip' }, 'Source ', el('b', { text: esc(DATA.source || 'DefiLlama snapshot') })));
    document.getElementById('as-of').textContent = DATA.as_of;

    var stats = document.getElementById('stats');
    stats.textContent = '';
    var items = [
      ['Board rows', String(DATA.board_size || DATA.rows.length), 'pre-token protocols ranked'],
      ['Watchlist', String(DATA.watchlist_size || 0), 'protocols at or above the $50M floor'],
      ['Early rows', String(DATA.early_size || 0), 'pre-token protocols below the floor'],
      ['Live tokens', String(DATA.live_size || (DATA.live || []).length), 'set aside, shown for comparison']
    ];
    items.forEach(function (it) {
      stats.appendChild(el('div', { class: 'stat' }, el('span', { text: it[0] }), el('b', { text: it[1] }), el('small', { text: it[2] })));
    });

    var benchBody = document.getElementById('bench-body');
    benchBody.textContent = '';
    (DATA.benchmarks || []).forEach(function (b) {
      benchBody.appendChild(el('tr', null,
        el('td', { text: esc(b.category) }),
        el('td', { class: 'num', text: fmtMult(b.median_multiple) + 'x' }),
        el('td', { class: 'num', text: String(b.live_count) })
      ));
    });
  }

  function renderControls() {
    var catSel = document.getElementById('category');
    // Clear the options built on a previous call, or switching tabs would
    // stack a second copy of every option onto the select.
    while (catSel.options.length > 1) catSel.remove(1);
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    cats.forEach(function (c) {
      catSel.appendChild(el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }));
    });
    var chainSel = document.getElementById('chain');
    while (chainSel.options.length > 1) chainSel.remove(1);
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    chains.forEach(function (c) {
      chainSel.appendChild(el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }));
    });
    document.getElementById('q').value = state.q;
    document.getElementById('sort').value = state.sort;
    document.getElementById('dir').value = String(state.dir);
    document.getElementById('tab-pre').setAttribute('aria-pressed', state.tab === 'pre' ? 'true' : 'false');
    document.getElementById('tab-live').setAttribute('aria-pressed', state.tab === 'live' ? 'true' : 'false');
  }

  function boardRow(r, maxImplied) {
    var growth = r.change_7d === null || r.change_7d === undefined ? 'n/a' : fmtPct(r.change_7d);
    var growthClass = r.change_7d === null || r.change_7d === undefined ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
    var chains = r.chains || [];
    var tr = el('tr', {
      'data-selected': state.selected === r.slug ? 'true' : 'false',
      tabindex: '0',
      onclick: function () { openDetail(r.slug); },
      onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
    },
      el('td', { class: 'num', text: String(r.rank) }),
      el('td', null, el('div', { class: 'name' },
        el('b', { text: esc(r.name) }),
        el('span', { class: 'sub', text: esc(r.slug) }),
        el('span', { class: 'cat', text: esc(r.category || 'Other') })
      )),
      el('td', { class: 'num', text: chains.length ? chains.slice(0, 3).join(', ') + (chains.length > 3 ? ' +' + (chains.length - 3) : '') : 'n/a' }),
      el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
      el('td', { class: 'num ' + growthClass, text: growth }),
      el('td', { class: 'num', text: fmtAge(r.age_days) }),
      el('td', null, el('div', { class: 'implied' },
        el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / maxImplied) * 100)) + '%' })),
        el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
      )),
      el('td', null, el('span', { class: 'sub', text: 'no token' }))
    );
    return tr;
  }

  function liveRow(r) {
    var chains = r.chains || [];
    return el('tr', null,
      el('td', { class: 'num', text: 'live' }),
      el('td', null, el('div', { class: 'name' },
        el('b', { text: esc(r.name) }),
        el('span', { class: 'sub', text: esc(r.slug) }),
        el('span', { class: 'cat', text: esc(r.category || 'Other') })
      )),
      el('td', { class: 'num', text: chains.length ? chains.slice(0, 3).join(', ') + (chains.length > 3 ? ' +' + (chains.length - 3) : '') : 'n/a' }),
      el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
      el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d !== undefined && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
      el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
      el('td', { class: 'num', text: r.mcap_tvl_ratio === null || r.mcap_tvl_ratio === undefined ? 'n/a' : r.mcap_tvl_ratio.toFixed(2) + 'x' }),
      el('td', null, el('span', { class: 'sub', text: 'trades' }))
    );
  }

  // Relabel a column header without destroying its sort button: setting
  // textContent on the th would replace the button with plain text.
  function setHeadLabel(tr, index, label) {
    var th = tr.children[index];
    if (!th) return;
    var btn = th.querySelector('button');
    if (btn) btn.textContent = label;
    else th.textContent = label;
  }

  function renderBoard() {
    var tbody = document.getElementById('board-body');
    var caption = document.getElementById('board-caption');
    var empty = document.getElementById('empty');
    var count = document.getElementById('count');
    var check = document.getElementById('model-check');
    tbody.textContent = '';
    var thead = document.querySelector('#board thead tr');
    if (state.tab === 'pre') {
      setHeadLabel(thead, 5, 'Age');
      setHeadLabel(thead, 6, 'Implied value');
      var list = sortedRows(visibleRows());
      var maxImplied = list.reduce(function (m, r) { return Math.max(m, r.implied_value_usd); }, 1);
      empty.hidden = list.length > 0;
      list.forEach(function (r) { tbody.appendChild(boardRow(r, maxImplied)); });
      caption.textContent = 'Pre-token protocols, strongest implied value first. Select a row for its model breakdown and farm plan.';
      count.textContent = list.length + ' of ' + DATA.rows.length + ' rows shown';
      // Model check: recompute every shown row and compare with the board's
      // number. The dashboard carries each benchmark at full precision, so
      // the recomputation must match the board exactly, on every row.
      var mismatches = list.filter(function (r) {
        return modelOf(r).implied !== r.implied_value_usd;
      });
      check.textContent = '';
      if (mismatches.length === 0) {
        check.appendChild(el('span', { class: 'ok', text: 'Model check: passed' }));
        check.appendChild(document.createTextNode(' — the page recomputed all ' + list.length + ' shown rows from TVL, growth, age and chains; every implied value matches the board exactly.'));
      } else {
        var first = mismatches[0];
        check.appendChild(el('span', { class: 'bad', text: 'Model check: ' + mismatches.length + ' mismatch' + (mismatches.length > 1 ? 'es' : '') }));
        check.appendChild(document.createTextNode(' — first mismatch: ' + first.slug + ' recomputed ' + fmtUsd(modelOf(first).implied) + ' vs board ' + fmtUsd(first.implied_value_usd) + '.'));
      }
    } else {
      // Live rows carry market cap in the Age column's slot and the
      // market-cap / TVL ratio in the Implied column's slot.
      setHeadLabel(thead, 5, 'Market cap');
      setHeadLabel(thead, 6, 'Mcap / TVL');
      var live = (DATA.live || []).slice();
      live = live.filter(function (r) {
        if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
        if (state.chain !== 'all' && !(r.chains || []).some(function (c) { return c === state.chain; })) return false;
        var q = state.q.trim().toLowerCase();
        if (!q) return true;
        return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
      });
      live = sortedLive(live);
      empty.hidden = live.length > 0;
      live.forEach(function (r) { tbody.appendChild(liveRow(r)); });
      caption.textContent = 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.';
      count.textContent = live.length + ' of ' + (DATA.live || []).length + ' live protocols shown';
      check.textContent = 'Live protocols are not scored by the model: their market cap is observed, and their median market-cap / TVL per category is the benchmark the pre-token rows are scored against.';
    }
    document.querySelectorAll('#board thead th button').forEach(function (btn) {
      var key = btn.getAttribute('data-sort');
      var arrow = btn.querySelector('.arrow');
      if (arrow) arrow.remove();
      if (state.sort === key) btn.appendChild(el('span', { class: 'arrow', text: state.dir < 0 ? ' ↓' : ' ↑' }));
    });
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    var m = modelOf(row);
    var detail = document.getElementById('detail');
    document.getElementById('detail-rank').textContent = 'Rank ' + row.rank + ' of ' + DATA.rows.length + ' — pre-token';
    document.getElementById('detail-title').textContent = row.name;
    document.getElementById('detail-sub').textContent = (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' · ' + row.slug;
    var body = document.getElementById('detail-body');
    body.textContent = '';

    var facts = el('div', { class: 'facts' },
      el('div', { class: 'fact' }, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
      el('div', { class: 'fact' }, el('span', { text: '7-day TVL change' }), el('b', { class: row.change_7d !== null && row.change_7d !== undefined && row.change_7d >= 0 ? 'pos' : 'neg', text: fmtPct(row.change_7d) })),
      el('div', { class: 'fact' }, el('span', { text: 'Age with no token' }), el('b', { text: fmtAge(row.age_days) })),
      el('div', { class: 'fact' }, el('span', { text: 'Chains' }), el('b', { text: String((row.chains || []).length) }))
    );
    var secFacts = el('section', { class: 'detail-section' }, el('h3', { text: 'Protocol facts' }), facts);
    body.appendChild(secFacts);

    var bench = (DATA.benchmarks || []).filter(function (b) { return b.category === row.category; })[0];
    var eq = el('div', { class: 'equation' },
      el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
      el('div', null, el('span', { text: '× benchmark (' + (row.category || 'Other') + ')' }), el('b', { text: fmtMult(m.benchmark) + 'x' })),
      el('div', null, el('span', { text: '= base value' }), el('b', { text: fmtUsd(m.base) })),
      el('div', null, el('span', { text: '× growth (' + fmtPct(row.change_7d) + ' clamped)' }), el('b', { text: fmtMult(m.growthMult) })),
      el('div', null, el('span', { text: '× maturity (' + fmtAge(row.age_days) + ')' }), el('b', { text: fmtMult(m.maturity) })),
      el('div', null, el('span', { text: '× chain (' + (row.chains || []).length + ' chain' + ((row.chains || []).length === 1 ? '' : 's') + ')' }), el('b', { text: fmtMult(m.chainMult) })),
      el('div', { class: 'total' }, el('span', { text: '= implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))
    );
    var secModel = el('section', { class: 'detail-section' }, el('h3', { text: 'Model breakdown' }), eq);
    var recomputed = m.implied;
    var close = recomputed === row.implied_value_usd;
    var checkLine = el('p', null,
      'Model ' + esc(DATA.model_version || 'radar-2') + ': the page recomputed this row as ' + fmtUsd(recomputed) +
      (close ? ' — exactly the board number ' + fmtUsd(row.implied_value_usd) + '.' : ' — which differs from the board number ' + fmtUsd(row.implied_value_usd) + '; treat the board as stale.') +
      ' This is an estimate, not a price.'
    );
    secModel.appendChild(checkLine);
    body.appendChild(secModel);

    var steps = farmSteps(row);
    var ol = el('ol', { class: 'steps' });
    steps.forEach(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      ol.appendChild(el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail })));
    });
    body.appendChild(el('section', { class: 'detail-section' }, el('h3', { text: 'Farm plan — 6 steps' }), ol,
      el('p', { text: 'Costs are gas and capital estimates for a small position, not a guarantee of any reward. Never pay anyone to claim.' })));

    var peers = (DATA.live || []).filter(function (r) { return r.category === row.category; });
    var secPeers = el('section', { class: 'detail-section' }, el('h3', { text: 'Live comparators — ' + (row.category || 'Other') }));
    if (bench) secPeers.appendChild(el('p', { text: 'Median market-cap / TVL for this category: ' + fmtMult(bench.median_multiple) + 'x across ' + bench.live_count + ' live protocols.' }));
    if (peers.length === 0) {
      secPeers.appendChild(el('p', { text: 'No live-token protocol in this category is in the snapshot, so the benchmark falls back to the overall median.' }));
    } else {
      peers.slice(0, 6).forEach(function (p) {
        secPeers.appendChild(el('div', { class: 'peer' },
          el('span', { text: esc(p.name) }),
          el('span', { class: 'num', text: fmtUsd(p.mcap_usd) + ' · ' + (p.mcap_tvl_ratio === null || p.mcap_tvl_ratio === undefined ? 'n/a' : p.mcap_tvl_ratio.toFixed(2) + 'x') })
        ));
      });
    }
    body.appendChild(secPeers);

    detail.hidden = false;
    renderBoard();
  }

  function closeDetail() {
    state.selected = null;
    document.getElementById('detail').hidden = true;
    writeHash();
    renderBoard();
  }

  function bind() {
    document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; writeHash(); renderBoard(); });
    document.getElementById('category').addEventListener('change', function (e) { state.category = e.target.value; writeHash(); renderBoard(); });
    document.getElementById('chain').addEventListener('change', function (e) { state.chain = e.target.value; writeHash(); renderBoard(); });
    document.getElementById('sort').addEventListener('change', function (e) { state.sort = e.target.value; writeHash(); renderBoard(); });
    document.getElementById('dir').addEventListener('change', function (e) { state.dir = parseInt(e.target.value, 10); writeHash(); renderBoard(); });
    document.getElementById('tab-pre').addEventListener('click', function () { state.tab = 'pre'; renderControls(); renderBoard(); writeHash(); });
    document.getElementById('tab-live').addEventListener('click', function () { state.tab = 'live'; renderControls(); renderBoard(); writeHash(); });
    document.getElementById('clear-filters').addEventListener('click', function () {
      state.q = ''; state.category = 'all'; state.chain = 'all';
      document.getElementById('q').value = '';
      renderControls(); renderBoard(); writeHash();
    });
    document.querySelectorAll('#board thead th button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-sort');
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
        document.getElementById('sort').value = state.sort;
        document.getElementById('dir').value = String(state.dir);
        writeHash(); renderBoard();
      });
    });
    document.getElementById('detail-close').addEventListener('click', closeDetail);
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !document.getElementById('detail').hidden) closeDetail();
    });
  }

  readHash();
  renderMeta();
  renderControls();
  bind();
  renderBoard();
  if (state.selected) openDetail(state.selected);
})();
