# 🎓 My School — Subject Question Intelligence

A simple, responsive question-bank app for **your school, your subjects**: find questions,
create questions from your selected subject bank, practice with flashcards, build exam
papers, and get board-question intelligence — all backed by **Supabase**.

> Question bank seeded from [Vocational-Intelligence](https://github.com/sisir-sinha/Vocational-Intelligence)
> (BTEB IoT Basics, 727 board questions across 3 subjects / 13 chapters).

## ✨ Features

| Area | What you can do |
|---|---|
| 🏠 **Home** | Greeting, live stats, subject cards with mastery %, board-frequency chart, quick actions |
| 📚 **Question Bank** | Bangla + English search with highlighting, subject/chapter/type/importance/year filters, 7 sort modes, board-only / extra / starred filters |
| 🔍 **Question detail** | Full board history, “অথবা” alternatives, importance stars, answer & notes editor, similar questions |
| 🧠 **Practice** | Flashcard sessions (mixed / board / top / weak / per-subject), Again–Good–Easy grading, mastery %, streaks |
| 📝 **Exam Paper Builder** | Pick from pool or auto-generate by type counts, reorder, per-question marks, school/exam header, print/PDF, save & reload papers |
| ⭐ **Saved** | Bookmark suggestion list, print it, export JSON |
| 📊 **Insights** | Year-wise board trend, chapter coverage, importance split, popular topics, “revise this” recommendations |
| ➕ **Create** | Add questions (with alternatives, board years, tags), paste/file import, JSON/CSV export, add subjects & chapters |
| ⚙️ **Platform** | Dark/light mode, Bangla/English numerals, offline-first (PWA), device-based sync — no login needed |

## 🚀 Run it

No build step. Any static server works:

```bash
# from this folder
python3 -m http.server 8000
# open http://localhost:8000
```

Or deploy to GitHub Pages / Netlify / Vercel as-is (it's a static site).

## 🗄 Supabase backend

- **Project:** `School Project` (`vdvhpphutinmmmcwxvau`, ap-northeast-1)
- **URL / anon key:** already set in [`js/config.js`](js/config.js) (publishable key — safe for browsers)
- **Schema:** [`supabase/schema.sql`](supabase/schema.sql) — `subjects`, `chapters`, `questions`,
  `bookmarks`, `exam_papers`, `practice_log` (+ stats views, indexes, RLS)
- **Seed:** [`supabase/seed.sql`](supabase/seed.sql) — all 727 bank questions (regenerate with
  `python3 scripts/gen_seed.py`). The schema + subjects/chapters are already applied to the
  project; the app also **auto-seeds the bank into Supabase on first run**, so you can skip
  the SQL Editor entirely. To seed manually: Dashboard → SQL Editor → paste `supabase/seed.sql` → Run.

### How data flows

1. App loads the bundled bank (`data/questions.json`) instantly — works fully offline.
2. If Supabase is reachable, it loads the canonical bank + your bookmarks/papers/practice.
3. On first run with an empty `questions` table, the bundled bank is uploaded automatically.
   You can re-run this any time from **প্রশ্ন তৈরি → ☁️ ক্লাউড সিঙ্ক → এখনই সিঙ্ক করুন**. The
   upload is an `ignoreDuplicates` upsert, so repeated runs never duplicate or overwrite rows.
4. Every write (bookmark, paper, practice grade, new question) is saved locally first,
   then synced; failures queue and replay when you're back online. Sync status shows in the sidebar.

### Hardening (when you add login)

RLS currently uses permissive MVP policies (`mvp_all`) with device-scoped rows. To lock it
down with Supabase Auth, replace them with e.g.:

```sql
create policy "own rows" on public.bookmarks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

and add a `user_id uuid references auth.users` column to the user tables.

## 📁 Project structure

```
index.html            app shell (sidebar + views + modal + print sheet)
css/style.css         design system (responsive, dark mode, print styles)
js/config.js          Supabase URL + publishable anon key
js/utils.js           helpers (Bangla numerals, search, toast, copy…)
js/db.js              data layer: Supabase + offline mirror + sync queue + auto-seed
js/app.js             router, Home, Bank, question detail
js/studio.js          Practice, Builder, Saved, Insights, Create
data/questions.json   bundled bank (727 questions, offline copy)
supabase/schema.sql   database schema (run in SQL Editor)
supabase/seed.sql     full bank seed (auto-generated)
scripts/gen_seed.py   regenerate seed.sql from data/questions.json
manifest.json, sw.js  PWA install + offline support
assets/               app icons
```

## 🔗 Credits

Question bank: [sisir-sinha/Vocational-Intelligence](https://github.com/sisir-sinha/Vocational-Intelligence)
(BTEB IoT Basics board questions). Fonts: Kalpurush (Bangla) + Plus Jakarta Sans.
Backend: Supabase. No framework, no build step — vanilla JS.
