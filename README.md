# 261 Recommendation Engine Demo

Level: AI

Built by MITHAIGHAR TOUFIQ

## What it is

A local, classical recommendation demo that runs entirely in the browser.
It is not a cloud LLM, not deep learning, and not connected to any streaming
service. All 12 films, 6 sample users and their ratings are invented sample
data embedded in `script.js` and shown in full in the ratings matrix table.

## How it works

- Rate sample films 1 to 5. Your ratings are saved in guarded localStorage
  (try/catch, so it still runs from file:// or private mode without saving).
- Collaborative filtering: Pearson correlation between your ratings and each
  sample user over films you both rated. The predicted rating for an unseen
  film is the similarity-weighted average of positively similar users.
- Content-based filtering: a genre profile built from your ratings
  (average of rating minus 3 per genre, range -2 to +2). A film's content
  score comes from the average preference of its genres.
- The two scores are blended with a slider (default 60% collaborative,
  40% content). Every recommendation shows its scores and a plain-language
  reason: predicted rating, closest matching user, and matching genres.
- With fewer than 3 ratings the engine honestly falls back to sample
  popularity and labels it as such instead of pretending to personalise.
- A one-click sample sci-fi taste profile is included so the similarity
  panel and recommendations can be seen working immediately.

## Files

- `index.html` - page structure
- `style.css` - styling, responsive, no external fonts or assets
- `script.js` - sample data and recommendation logic, no network calls
- `README.md` - this file

Open `index.html` directly in a browser (file:// works, fully offline).

## Honest limits

- Six invented users and twelve invented films: results demonstrate the
  method, not real taste prediction. Real systems use millions of users,
  matrix factorisation or neural models, and handle cold start far better.
- Pearson similarity needs at least 2 shared rated films and some spread in
  ratings; flat ratings (all 5s) give similarity 0, which the panel shows.
- Genre is the only content feature - no cast, director, year or plot.
- Ratings are stored only in this browser's localStorage; nothing is sent
  anywhere.
