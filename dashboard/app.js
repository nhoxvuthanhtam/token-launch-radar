// Token Launch Radar page: renders window.RADAR (written by main.ts as ../data.js) with no
// network, no framework and no build step. Views: the ranked board with filters, sorting and a
// per-protocol detail panel; the already-tokened peer set; and an About view stating the model.

(function () {
  'use strict';
  var R = window.RADAR;
  var state = { q: '', cat: '', chain: '', wl: false, sort: 'rank', selected: null };

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(v) {
    if (v === null || v === undefined) return '—';
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
    return '$' + v;
  }
  function moneyFull(v) {
    return '$' + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function pct(v) {
    if (v === null || v === undefined) return '<span class="slug">n/a</span>';
    var cls = v > 0 ? 'pos' : v < 0 ? 'neg' : '';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }
  function ageText(days) {
    if (days === null || days === undefined) return 'not recorded';
    if (days < 60) return days + ' days';
    if (days < 730) return Math.round(days / 30.4) + ' months';
    return (days / 365.25).toFixed(1) + ' years';
  }

  // ---- header stats -------------------------------------------------------
  var totalImplied = R.rows.reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
  el('stats').innerHTML =
    '<div class="stat"><b>' + R.board_size + '</b><span>pre-token ranked</span></div>' +
    '<div class="stat"><b>' + R.watchlist_size + '</b><span>on the watchlist</span></div>' +
    '<div class="stat"><b>' + R.peer_count + '</b><span>tokened peers fitted</span></div>' +
    '<div class="stat"><b>' + money(totalImplied) + '</b><span>total implied value</span></div>' +
    '<div class="stat"><b>' + esc(R.as_of) + '</b><span>snapshot date</span></div>';
  el('boardfoot').textContent =
    'Snapshot: ' + R.source + '. The watchlist floor is ' + moneyFull(R.floor_usd) +
    ' of TVL; the board ranks every pre-token protocol in the snapshot, on the list or below it.';

  // ---- filters ------------------------------------------------------------
  var catSel = el('cat');
  catSel.innerHTML = '<option value="">All categories</option>' + R.categories.map(function (c) {
    return '<option>' + esc(c) + '</option>';
  }).join('');
  var chainSel = el('chain');
  chainSel.innerHTML = '<option value="">All chains</option>' + R.chains.map(function (c) {
    return '<option>' + esc(c) + '</option>';
  }).join('');

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var rows = R.rows.filter(function (r) {
      if (state.wl && !r.on_watchlist) return false;
      if (state.cat && (r.category || 'Uncategorised') !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) === -1) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var k = state.sort;
    rows.sort(function (a, b) {
      if (k === 'rank') return a.rank - b.rank;
      if (k === 'name') return a.name < b.name ? -1 : a.name > b.name ? 1 : a.rank - b.rank;
      if (k === 'category') return String(a.category || '') < String(b.category || '') ? -1 : String(a.category || '') > String(b.category || '') ? 1 : a.rank - b.rank;
      var av = k === 'implied' ? a.implied_value_usd : k === 'tvl' ? a.tvl_usd : k === 'multiple' ? a.multiple : a.change_7d;
      var bv = k === 'implied' ? b.implied_value_usd : k === 'tvl' ? b.tvl_usd : k === 'multiple' ? b.multiple : b.change_7d;
      if (av === null || av === undefined) av = -Infinity;
      if (bv === null || bv === undefined) bv = -Infinity;
      return bv - av || a.rank - b.rank;
    });
    return rows;
  }

  function renderBoard() {
    var rows = visibleRows();
    el('count').textContent = rows.length + ' of ' + R.board_size + ' protocols';
    el('rows').innerHTML = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' class="selected"' : '') + '>' +
        '<td class="num rank">' + r.rank + '</td>' +
        '<td><span class="pname">' + esc(r.name) + '</span>' + (r.on_watchlist ? '<span class="wl">WATCHLIST</span>' : '') +
        '<br><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || 'Uncategorised') + '<br><span class="chains">' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</span></td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + r.multiple.toFixed(2) + 'x</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td></tr>';
    }).join('');
    var tbody = el('rows');
    var trs = tbody.querySelectorAll('tr');
    for (var i = 0; i < trs.length; i++) {
      trs[i].addEventListener('click', function () { select(this.getAttribute('data-slug')); });
    }
  }

  // ---- detail -------------------------------------------------------------
  function select(slug) {
    state.selected = state.selected === slug ? null : slug;
    renderBoard();
    renderDetail();
  }
  function renderDetail() {
    var box = el('detail');
    var r = null;
    for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === state.selected) r = R.rows[i];
    if (!r) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML =
      '<button type="button" class="closebtn" id="dclose">Close</button>' +
      '<h2>#' + r.rank + ' ' + esc(r.name) + (r.on_watchlist ? '<span class="wl">WATCHLIST</span>' : '') + '</h2>' +
      '<p class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.join(', ') || 'no chains recorded') +
      ' · tracked by DefiLlama since ' + esc(r.listed_at || 'an unrecorded date') + ' (' + ageText(r.age_days) + ')</p>' +
      '<div class="grid">' +
      '<div class="kv"><b>' + moneyFull(r.implied_value_usd) + '</b><span>implied value</span></div>' +
      '<div class="kv"><b>' + moneyFull(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="kv"><b>' + r.multiple.toFixed(3) + 'x</b><span>fitted multiple</span></div>' +
      '<div class="kv"><b>' + (r.change_7d === null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + (r.change_7d === null ? '' : r.change_7d.toFixed(1) + '%')) + '</b><span>TVL change, 7d</span></div>' +
      '<div class="kv"><b>' + r.growth_multiplier.toFixed(2) + 'x</b><span>momentum factor</span></div>' +
      '<div class="kv"><b>' + r.maturity_multiplier.toFixed(2) + 'x</b><span>track-record factor</span></div>' +
      '</div>' +
      '<h3>How the price is made</h3>' +
      '<p class="how">Implied value = TVL x fitted multiple x momentum x track record = ' +
      moneyFull(r.tvl_usd) + ' x ' + r.multiple.toFixed(3) + ' x ' + r.growth_multiplier.toFixed(2) + ' x ' + r.maturity_multiplier.toFixed(2) +
      '. The multiple is fitted on the tokened protocols of the same category, blended with the whole-market fit; the chain factor applied is ' +
      r.chain_adjustment.toFixed(2) + 'x. No token is recorded for this protocol in the snapshot: the value is what its own figures imply if it launched at peer prices, not a prediction that it will.</p>' +
      '<h3>Farm plan</h3><ol>' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol>';
    box.hidden = false;
    el('dclose').addEventListener('click', function () { select(r.slug); });
    box.scrollIntoView({ block: 'start' });
  }

  // ---- live view ------------------------------------------------------------
  el('liverows').innerHTML = R.live.map(function (r) {
    return '<tr><td><span class="pname">' + esc(r.name) + '</span><br><span class="slug">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.symbol || '—') + '</td><td>' + esc(r.category || 'Uncategorised') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + pct(r.change_7d) + '</td>' +
      '<td class="num"><b>' + money(r.mcap_usd) + '</b></td></tr>';
  }).join('');

  // ---- about view -----------------------------------------------------------
  el('about').innerHTML =
    '<h2>What this board is</h2>' +
    '<p>The radar reads one sealed snapshot of DefiLlama protocol data (fetched ' + esc(R.as_of) + ') and asks, for every ' +
    'protocol that records no token yet: what would a token be worth if the protocol\'s record stayed as it is, priced the ' +
    'way the market prices its already-tokened peers? It does not predict whether or when a token is issued.</p>' +
    '<h2>The model (' + esc(R.model_version) + ')</h2>' +
    '<ul>' +
    '<li><b>Peer pricing.</b> On the ' + R.peer_count + ' tokened protocols with both market cap and TVL recorded, a log-log ' +
    'line of market cap on TVL is fitted for the whole market and again per category; each slope is damped halfway toward 1 ' +
    'and anchored at its peers\' centroid, so the fit\'s ordering survives without extrapolation crushing the largest ' +
    'protocols. A protocol\'s price blends its category line with the market line by peer count (weight n/(n+6)); a category ' +
    'with under 3 peers falls back to its median multiple. A chain factor (the shrunk median residual of the chain\'s own ' +
    'tokened peers, clipped to 0.5x-2x) prices the main chain\'s premium or discount. The multiple is clipped to 0.05x-30x.</li>' +
    '<li><b>Momentum.</b> The protocol\'s own 7-day TVL change, clamped to -60%..+120%, scales the price by 1 + change/100 x 0.5.</li>' +
    '<li><b>Track record.</b> Longer under DefiLlama\'s tracking prices higher: a factor from 0.6 at listing to 1.0 at three ' +
    'years; an unrecorded listing date counts as one year.</li>' +
    '</ul>' +
    '<p>Every input a price used is printed on the protocol\'s detail view. Protocols whose token already trades are never ' +
    'ranked: they are the peer set, shown apart on the Already tokened view at the market\'s own values. Farm plans are ' +
    'generated from each protocol\'s category, chains, TVL band and age, and state what each step costs and how long it takes.</p>';

  // ---- wiring ---------------------------------------------------------------
  el('q').addEventListener('input', function () { state.q = this.value; renderBoard(); });
  catSel.addEventListener('change', function () { state.cat = this.value; renderBoard(); });
  chainSel.addEventListener('change', function () { state.chain = this.value; renderBoard(); });
  el('sort').addEventListener('change', function () { state.sort = this.value; renderBoard(); });
  el('wl').addEventListener('change', function () { state.wl = this.checked; renderBoard(); });
  var heads = document.querySelectorAll('#board thead th');
  for (var h = 0; h < heads.length; h++) {
    heads[h].addEventListener('click', function () {
      var k = this.getAttribute('data-k');
      if (k) { state.sort = k; el('sort').value = k === 'name' || k === 'category' ? 'rank' : k; renderBoard(); }
    });
  }
  var tabs = document.querySelectorAll('.tab');
  for (var t = 0; t < tabs.length; t++) {
    tabs[t].addEventListener('click', function () {
      for (var u = 0; u < tabs.length; u++) tabs[u].classList.toggle('active', tabs[u] === this);
      var v = this.getAttribute('data-tab');
      el('view-board').hidden = v !== 'board';
      el('view-live').hidden = v !== 'live';
      el('view-about').hidden = v !== 'about';
    });
  }

  renderBoard();
})();
