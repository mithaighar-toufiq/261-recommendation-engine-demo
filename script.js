'use strict';

/* Sample data: invented films, users and ratings, embedded for the demo.
   0 in a ratings row means "not rated". */
var GENRES = ['Action', 'Comedy', 'Drama', 'Sci-Fi', 'Romance', 'Thriller'];
var ITEMS = [
  { title: 'Monsoon Heist', year: 2021, genres: ['Action', 'Thriller'] },
  { title: 'The Quiet Garden', year: 2019, genres: ['Drama', 'Romance'] },
  { title: 'Orbit Decay', year: 2022, genres: ['Sci-Fi', 'Thriller'] },
  { title: 'Cousins and Chaos', year: 2020, genres: ['Comedy', 'Drama'] },
  { title: 'Iron Harbor', year: 2018, genres: ['Action', 'Drama'] },
  { title: 'Laugh Track Love', year: 2021, genres: ['Comedy', 'Romance'] },
  { title: 'The Last Signal', year: 2023, genres: ['Sci-Fi', 'Drama'] },
  { title: 'Night Market', year: 2022, genres: ['Thriller', 'Drama'] },
  { title: 'Turbo Rickshaw', year: 2020, genres: ['Action', 'Comedy'] },
  { title: 'Paper Moons', year: 2017, genres: ['Romance', 'Drama'] },
  { title: 'Quantum Chai', year: 2023, genres: ['Sci-Fi', 'Comedy'] },
  { title: 'Crimson Court', year: 2019, genres: ['Thriller', 'Romance'] }
];
var USERS = [
  { name: 'Aarav (action fan)', ratings: [5, 1, 4, 2, 5, 1, 3, 4, 5, 1, 2, 3] },
  { name: 'Meera (romance fan)', ratings: [2, 5, 1, 4, 2, 5, 3, 2, 1, 5, 2, 4] },
  { name: 'Kabir (sci-fi fan)', ratings: [3, 2, 5, 2, 3, 1, 5, 3, 2, 1, 5, 2] },
  { name: 'Sana (comedy fan)', ratings: [3, 3, 2, 5, 2, 4, 2, 1, 5, 3, 5, 1] },
  { name: 'Rohan (thriller fan)', ratings: [5, 2, 4, 1, 4, 1, 3, 5, 3, 2, 1, 5] },
  { name: 'Priya (balanced)', ratings: [4, 4, 3, 4, 3, 3, 4, 3, 4, 4, 3, 3] }
];
var SEED_PROFILE = [0, 2, 5, 0, 0, 1, 5, 0, 0, 1, 5, 0];
var STORE_KEY = 'tousi261-ratings';

var state = { ratings: ITEMS.map(function () { return 0; }), blend: 60 };

function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function fmt(n, d) { return Number(n).toFixed(d === undefined ? 2 : d); }
function signed(n) { return (n >= 0 ? '+' : '') + fmt(n); }

/* Pearson correlation over items both sides rated. Needs at least 2 shared
   ratings and some spread in both rows, otherwise similarity is 0. */
function pearson(a, b) {
  var pairs = [];
  for (var i = 0; i < a.length; i++) {
    if (a[i] > 0 && b[i] > 0) pairs.push([a[i], b[i]]);
  }
  if (pairs.length < 2) return { similarity: 0, shared: pairs.length };
  var ma = 0, mb = 0;
  pairs.forEach(function (p) { ma += p[0]; mb += p[1]; });
  ma /= pairs.length; mb /= pairs.length;
  var num = 0, da = 0, db = 0;
  pairs.forEach(function (p) {
    num += (p[0] - ma) * (p[1] - mb);
    da += (p[0] - ma) * (p[0] - ma);
    db += (p[1] - mb) * (p[1] - mb);
  });
  if (da === 0 || db === 0) return { similarity: 0, shared: pairs.length };
  return { similarity: clamp(num / Math.sqrt(da * db), -1, 1), shared: pairs.length };
}

function similarities(ratings) {
  return USERS.map(function (u) {
    var r = pearson(ratings, u.ratings);
    return { name: u.name, similarity: r.similarity, shared: r.shared };
  }).sort(function (x, y) { return y.similarity - x.similarity; });
}

/* Genre preference: average (rating - 3) over rated films carrying the genre.
   Range -2 (strong dislike) to +2 (strong like). null = no evidence yet. */
function genreProfile(ratings) {
  var profile = {};
  GENRES.forEach(function (g) {
    var sum = 0, count = 0;
    ITEMS.forEach(function (item, i) {
      if (ratings[i] > 0 && item.genres.indexOf(g) !== -1) { sum += ratings[i] - 3; count++; }
    });
    profile[g] = count ? sum / count : null;
  });
  return profile;
}

function popularity(itemIndex) {
  var sum = 0, count = 0;
  USERS.forEach(function (u) { if (u.ratings[itemIndex] > 0) { sum += u.ratings[itemIndex]; count++; } });
  return count ? sum / count : 0;
}

function recommend(ratings, blendPercent) {
  var ratedCount = ratings.filter(function (r) { return r > 0; }).length;
  var sims = USERS.map(function (u) { return pearson(ratings, u.ratings).similarity; });
  var profile = genreProfile(ratings);
  var w = clamp(blendPercent, 0, 100) / 100;
  var results = [];

  ITEMS.forEach(function (item, idx) {
    if (ratings[idx] > 0) return;
    var why = [];
    var score, collab01 = null, content01 = null, predicted = null;

    if (ratedCount < 3) {
      var pop = popularity(idx);
      score = pop / 5;
      why.push('Popularity fallback: only ' + ratedCount + ' film(s) rated, so this is ranked by the sample average rating of ' + fmt(pop) + '/5. Rate 3 or more films for personalised results.');
    } else {
      /* Collaborative: similarity-weighted average of sample users' ratings. */
      var num = 0, den = 0, contributors = 0, closest = null;
      USERS.forEach(function (u, ui) {
        if (sims[ui] > 0 && u.ratings[idx] > 0) {
          num += sims[ui] * u.ratings[idx];
          den += sims[ui];
          contributors++;
          if (!closest || sims[ui] > closest.similarity) {
            closest = { name: u.name, similarity: sims[ui], rating: u.ratings[idx] };
          }
        }
      });
      if (den > 0) {
        predicted = num / den;
        collab01 = clamp((predicted - 1) / 4, 0, 1);
        why.push('Collaborative: predicted ' + fmt(predicted) + '/5 from ' + contributors +
          ' similar sample user(s). Closest match ' + closest.name + ' (similarity ' +
          fmt(closest.similarity) + ') rated it ' + closest.rating + '/5.');
      } else {
        why.push('Collaborative: no positively similar sample user has rated this, so only the genre score counts.');
      }
      /* Content-based: average genre preference for this film's genres. */
      var prefs = item.genres.map(function (g) { return profile[g]; })
        .filter(function (p) { return p !== null; });
      if (prefs.length) {
        var avgPref = prefs.reduce(function (s, p) { return s + p; }, 0) / prefs.length;
        content01 = clamp(0.5 + avgPref / 4, 0, 1);
        var liked = item.genres.filter(function (g) { return profile[g] !== null && profile[g] > 0.25; });
        if (liked.length) {
          why.push('Content: matches genre taste you rate highly - ' + liked.map(function (g) {
            return g + ' (' + signed(profile[g]) + ')';
          }).join(', ') + '.');
        } else {
          why.push('Content: its genres (' + item.genres.join(', ') + ') sit near or below your average taste, genre score ' + fmt(content01 * 100, 0) + '/100.');
        }
      } else {
        content01 = 0.5;
        why.push('Content: no rated film shares its genres yet, so a neutral genre score is used.');
      }
      if (collab01 === null) score = content01;
      else score = w * collab01 + (1 - w) * content01;
      why.push('Scores: collaborative ' + (collab01 === null ? 'n/a' : fmt(collab01 * 100, 0) + '/100') +
        ', content ' + fmt(content01 * 100, 0) + '/100, blended ' + fmt(score * 100, 0) + '/100.');
    }
    results.push({
      index: idx, title: item.title, year: item.year, genres: item.genres.slice(),
      score: score, predicted: predicted, collab: collab01, content: content01, why: why
    });
  });
  results.sort(function (a, b) { return b.score - a.score || a.index - b.index; });
  return results;
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* file:// or private mode: run without saving */ }
}
function load() {
  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    var data = JSON.parse(raw);
    if (Array.isArray(data.ratings) && data.ratings.length === ITEMS.length) {
      state.ratings = data.ratings.map(function (r) {
        r = Math.round(Number(r));
        return (r >= 1 && r <= 5) ? r : 0;
      });
    }
    if (typeof data.blend === 'number') state.blend = clamp(data.blend, 0, 100);
  } catch (e) { /* corrupted or unavailable storage: start fresh */ }
}

function setStatus(msg) { document.getElementById('status').textContent = msg; }

function render() {
  document.getElementById('blend').value = state.blend;
  document.getElementById('blendLabel').textContent =
    state.blend + '% collaborative / ' + (100 - state.blend) + '% content';

  var list = document.getElementById('itemList');
  list.innerHTML = ITEMS.map(function (item, i) {
    var buttons = '';
    for (var r = 1; r <= 5; r++) {
      buttons += '<button type="button" data-item="' + i + '" data-rating="' + r + '"' +
        (state.ratings[i] === r ? ' class="on"' : '') +
        ' aria-label="Rate ' + esc(item.title) + ' ' + r + ' of 5">' + r + '</button>';
    }
    if (state.ratings[i] > 0) {
      buttons += '<button type="button" class="clearBtn" data-item="' + i + '" data-rating="0">Clear</button>';
    }
    return '<div class="item"><div><div class="title">' + esc(item.title) + '</div>' +
      '<div class="meta">' + item.year + ' - ' + esc(item.genres.join(', ')) + ' - sample average ' +
      fmt(popularity(i)) + '/5</div></div><div class="rate">' + buttons + '</div></div>';
  }).join('');

  var recs = recommend(state.ratings, state.blend);
  document.getElementById('recList').innerHTML = recs.length ? recs.slice(0, 5).map(function (rec, rank) {
    return '<div class="rec"><div class="head"><span class="title">' + (rank + 1) + '. ' +
      esc(rec.title) + ' (' + rec.year + ')</span><span class="score">' +
      fmt(rec.score * 100, 0) + '/100</span></div>' +
      '<div class="meta">' + esc(rec.genres.join(', ')) + '</div><ul class="why">' +
      rec.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>';
  }).join('') : '<p class="empty">You have rated every sample film, so there is nothing left to recommend. Clear a rating to see suggestions again.</p>';

  document.getElementById('simList').innerHTML = similarities(state.ratings).map(function (s) {
    var width = Math.round(clamp(s.similarity, 0, 1) * 100);
    return '<div class="barRow"><span>' + esc(s.name.split(' (')[0]) + '</span>' +
      '<span class="bar"><i style="width:' + width + '%"></i></span>' +
      '<span>' + fmt(s.similarity) + '</span></div>' +
      '<div class="hint">' + s.shared + ' shared rated film(s)</div>';
  }).join('');

  var profile = genreProfile(state.ratings);
  document.getElementById('genreList').innerHTML = GENRES.map(function (g) {
    var p = profile[g];
    if (p === null) {
      return '<div class="barRow"><span>' + g + '</span><span class="bar genre"><i style="width:50%"></i></span><span>no data</span></div>';
    }
    var width = Math.round(((p + 2) / 4) * 100);
    return '<div class="barRow"><span>' + g + '</span><span class="bar genre"><i class="' +
      (p < 0 ? 'neg' : '') + '" style="width:' + width + '%"></i></span><span>' + signed(p) + '</span></div>';
  }).join('');

  var head = '<tr><th>User</th>' + ITEMS.map(function (item) {
    return '<th>' + esc(item.title) + '</th>';
  }).join('') + '</tr>';
  var rows = USERS.map(function (u) {
    return '<tr><td>' + esc(u.name) + '</td>' + u.ratings.map(function (r) {
      return '<td>' + (r > 0 ? r : '-') + '</td>';
    }).join('') + '</tr>';
  }).join('');
  rows += '<tr class="you"><td>You</td>' + state.ratings.map(function (r) {
    return '<td>' + (r > 0 ? r : '-') + '</td>';
  }).join('') + '</tr>';
  document.getElementById('matrix').innerHTML = head + rows;
}

function init() {
  load();
  render();
  document.getElementById('itemList').addEventListener('click', function (ev) {
    var btn = ev.target.closest ? ev.target.closest('button[data-item]') : null;
    if (!btn) return;
    var i = Number(btn.getAttribute('data-item'));
    var r = Number(btn.getAttribute('data-rating'));
    if (!(i >= 0 && i < ITEMS.length) || !(r >= 0 && r <= 5)) return;
    state.ratings[i] = r;
    save();
    render();
    var count = state.ratings.filter(function (x) { return x > 0; }).length;
    setStatus(r > 0
      ? 'Rated "' + ITEMS[i].title + '" ' + r + '/5. ' + count + ' film(s) rated - recommendations updated.'
      : 'Cleared your rating for "' + ITEMS[i].title + '".');
  });
  document.getElementById('blend').addEventListener('input', function (ev) {
    state.blend = clamp(Number(ev.target.value) || 0, 0, 100);
    save();
    render();
  });
  document.getElementById('seedBtn').addEventListener('click', function () {
    state.ratings = SEED_PROFILE.slice();
    save();
    render();
    setStatus('Sample sci-fi taste profile loaded. Check the similarity panel - Kabir should now be your closest match.');
  });
  document.getElementById('clearBtn').addEventListener('click', function () {
    state.ratings = ITEMS.map(function () { return 0; });
    save();
    render();
    setStatus('Your ratings are cleared. Recommendations now use the popularity fallback.');
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

/* Exposed for the automated double-check tests. */
window.RecEngine = {
  ITEMS: ITEMS, USERS: USERS, GENRES: GENRES, SEED_PROFILE: SEED_PROFILE,
  pearson: pearson, similarities: similarities, genreProfile: genreProfile,
  popularity: popularity, recommend: recommend,
  getState: function () { return state; }
};
