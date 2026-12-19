# Learn Japanese

Practice JLPT N5 vocabulary and grammar with quizzes and a vocabulary browser.

Built-in content is maintained in [`data/vocabulary.csv`](./data/vocabulary.csv)
and [`data/grammar.csv`](./data/grammar.csv). Vocabulary decks are grouped by
their category, and the **N5 Pilot** tab contains practice questions from
[`data/n5_intensive.csv`](./data/n5_intensive.csv). CSV upload and paste import
are disabled in the app.

Vocabulary practice includes Kanji → Kana, Kana → Kanji, EN → JP, and JP → EN
modes. Japanese questions and answer choices can play their pronunciation,
preferring the browser's Google Japanese voice when available; playback can be
toggled in the header.

## Run locally

```sh
npm ci
npm run dev
```

Create a production build with `npm run build`; preview it with `npm run preview`.

## Deploy to GitHub Pages

The GitHub Actions workflow builds and deploys the site when changes are pushed
to `main` (or when manually triggered). In the repository settings, set
**Pages → Build and deployment → Source** to **GitHub Actions**.
