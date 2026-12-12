# My School — Subject Question Intelligence

A simple, responsive question-bank app for **your school, your subjects**: find questions,
create questions from your selected subject bank, practice with flashcards, build exam
papers, and get board-question intelligence — all backed by **Supabase**.

> Question bank seeded from [Vocational-Intelligence](https://github.com/sisir-sinha/Vocational-Intelligence)
> (BTEB IoT Basics, 727 board questions across 3 subjects / 13 chapters).

## ✨ Features

| Area | What you can do |
|---|---|
| **Home** | Greeting, live stats, subject cards with mastery %, board-frequency chart, quick actions |
| **Question Bank** | Bangla + English search with highlighting, subject/chapter/type/importance/year filters, 7 sort modes (incl. **by question type**), board-only / extra / starred filters. Types: অতি সংক্ষিপ্ত · সংক্ষিপ্ত · রচনামূলক · ব্যবহারিক — each with its অতিরিক্ত variant, filterable separately |
| **Question detail** | A reading view: subject · chapter breadcrumb, the question, and the answer pulled live from Supabase and **rendered as HTML** (paragraphs, bold, lists, headings and tables — run through an allow-list so scripts, `on*` handlers and `javascript:` URLs can never execute). Board history and “অথবা” alternatives, quiet bookmark / paper / copy / practice actions, related questions from the same chapter |
| **Practice** | Flashcard sessions (mixed / board / top / weak / per-subject), Again–Good–Easy grading, mastery %, streaks |
| **Exam Paper Builder** | Pick from pool or auto-generate by type counts, reorder, per-question marks, school/exam header, print/PDF, save & reload papers |
| **Saved** | Bookmark suggestion list, print it, export JSON |
| **Insights** | Year-wise board trend, chapter coverage, importance split, popular topics, “revise this” recommendations |
| **Create** | Add questions (with alternatives, board years, tags), paste/file import, JSON/CSV export, add subjects & chapters |
| **Platform** | Dark/light mode, Bangla/English numerals, offline-first (PWA), top progress bar + skeleton screens |
| **Auth** | Supabase email/password sign-in, roles (admin / teacher / student), account page |
| **Dashboard** | Question + answer management with progress tracking, filters, inline answer writing, full editor |
| **Answer upload** | Bulk-fill answers from **CSV or JSON**: drop a file, preview the match, confirm — one round trip per 100 rows. When a question already has an answer, choose **শুধু খালি পূরণ / সব প্রতিস্থাপন / বেছে নেওয়া সারি প্রতিস্থাপন**; the preview shows old vs. new side by side before anything is written |
| **Lesson plans** | Objectives, materials, timed stages, bank questions per stage, status, print/PDF |
| **Class tools** | Weekly routine grid, attendance, marks sheets, notice board |

## 🔐 Accounts, roles and the teacher area

Sign-in is **Supabase Auth** (email + password). Guests can still browse the bank,
practise and build papers — signing in unlocks the teacher area in the sidebar.

| Role | Can do |
|---|---|
| **admin** | everything teachers can, **plus** the dashboard: edit/delete any question, write and publish answers, manage subjects & chapters, see who wrote what |
| **teacher** | lesson plans, class tools, exam papers — and author their **own** questions (drafts) |
| **student** | read the published bank, practise, build papers |

**The first account that signs up automatically becomes admin** (`handle_new_user`
trigger counts existing profiles). Everyone after that is a teacher; an admin can
change a role directly in the dashboard → *profiles* via SQL or the table editor.

> Sign-up currently uses **autoconfirm** because no SMTP provider is configured on
> the project, so no confirmation email is needed and nobody can get locked out.
> When you add SMTP (Auth → Emails), turn `mailer_autoconfirm` off again.

### Managing questions & answers

`প্রশ্ন তৈরি → ড্যাশবোর্ড` shows total / answered / missing / board / top counts,
a per-subject answer-progress bar, and the question manager:

- filter by subject, **answer missing / present**, status, or free text
- write an answer inline straight from the list (`Ctrl+Enter` saves) — it is stored
  in `questions.answer_bn` and the row is marked `published` with reviewer + timestamp
- the full editor handles question/answer in Bangla and English, alternatives,
  board years, importance, tags and status

### Bulk answer upload (CSV / JSON)

`শিক্ষক এরিয়া → উত্তর আপলোড` takes a spreadsheet and fills answers in one go.
**Download the template** (it includes the current questions, their type, and an `answer_bn` column), fill in the answers, and drag it back.

Accepted columns — names are matched case-insensitively, extra columns are ignored:

| Column | Aliases | Notes |
|---|---|---|
| `id` | `question_id`, `qid` | most reliable match |
| `answer_bn` | `answer`, `উত্তর`, `ans` | Bangla answer |
| `answer_en` | `english_answer` | English answer |
| `q_no` + `subject_id` | `subject`, `বিষয়` | fallback when there is no `id` |
| `question_bn` | `question`, `প্রশ্ন` | fallback: matches on question text |
| `question_type` | `base_type`, `type`, `প্রশ্নের ধরন`, `ধরন` | optional: validates the match and disambiguates fallback matches; does not edit the question type |

JSON accepts `[{...}]`, `{"answers":[...]}` or an id→answer map `{"t1-q-1":"…"}`.
CSV handles quotes, embedded commas and newlines, CRLF, a BOM, and detects
`,` / `;` / tab delimiters.

Nothing is written until you confirm the preview, which shows every row, whether
it matched a question, and why anything was rejected. Existing answers are
**protected by default** — tick *ওভাররাইট করুন* to replace them. Uploads go
through the `bulk_answers` RPC (100 rows per call) instead of one request per row.

RLS does the enforcement, not the UI: anonymous visitors can only `select`
published rows; teachers can fill **answers** on published questions but cannot
change question text, alternatives or structure (a trigger enforces the column
split, since a `WITH CHECK` does not apply to an `UPDATE`'s existing row); admins
can write anything.

### Teacher assistant tools

- **Lesson plans** — title, subject, chapter, class, duration, learning objectives,
  materials, timed stages with teacher/student activity, attach bank questions to a
  stage, homework, notes, draft/ready/taught, print to paper.
- **Class tools** — weekly routine grid (click a cell), attendance (names → present
  list), marks sheet (name, mark per line, averages), notice board.

## 🚀 Run it

Vanilla JS, no framework, no build step. Any static server works:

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

0. **All 727 questions are stored in Supabase** (`public.questions`) — verified
   server-side, with 0 orphaned chapter references. The app reads the bank from
   there and falls back to the bundled `data/questions.json` only when offline.
1. App loads the bundled bank (`data/questions.json`) instantly — works fully offline.
2. If Supabase is reachable, it loads the canonical bank + your bookmarks/papers/practice.
3. On first run with an empty `questions` table, the bundled bank is uploaded automatically.
   You can re-run this any time from **প্রশ্ন তৈরি → ক্লাউড সিঙ্ক → এখনই সিঙ্ক করুন**. The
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

## 🎨 Type & icons

- **Mekholi** (`SIL OFL 1.1`) is the only UI typeface, self-hosted from
  [sisir-sinha/Mekholi-Fonts](https://github.com/sisir-sinha/Mekholi-Fonts).
  It is Bangla-first with Latin, digits and punctuation built in, so the
  interface needs no second font. Weights 400–800 ship in `assets/fonts/`
  and are declared in `css/style.css`; there are no Google Fonts / CDN requests.
- **Font Awesome 7 (Free)** draws every icon. Instead of the 90 KB stylesheet and
  the full 119 KB font, the repo carries a generated subset — 50 glyphs, **5 KB**
  (`assets/fonts/fa-solid-900.woff2`) plus `css/icons.css`. Rebuild it with:

  ```bash
  python3 scripts/build_fa_subset.py /path/to/Font-Awesome-7.3.1
  ```

  Add a new icon name to `ICONS` in that script (and to `js/icons.js`) before using it.

> Why icons and not emoji: Mekholi covers 210 codepoints (Bangla, Latin, digits,
> basic punctuation) — it has **no** `★`, arrows or emoji, so those would render
> as tofu boxes. All meaning-bearing glyphs therefore come from the icon font.

## 📁 Project structure

```
index.html               app shell (sidebar + views + modal + print sheet)
css/style.css            design system, @font-face, responsive, dark mode, print
css/icons.css            generated Font Awesome subset (50 icons)
js/config.js             Supabase URL + publishable anon key
js/utils.js              helpers (Bangla numerals, search, toast, copy…)
js/icons.js              ic() helper + emoji→icon migration for stored data
js/db.js                 data layer: Supabase + offline mirror + sync queue + auto-seed
js/auth.js               Supabase auth session + profile/role
js/auth-ui.js            sign-in / sign-up dialog, account view, sidebar identity
js/loading.js            top progress bar + skeleton placeholders
js/teacher.js            dashboard, question manager/editor, lesson plans, class tools
js/answers.js            CSV/JSON answer importer: parse, match, preview, bulk upload
js/app.js                router, Home, Bank, question detail
js/studio.js             Practice, Builder, Saved, Insights, Create
data/questions.json      bundled bank (727 questions, offline copy)
assets/fonts/            Mekholi weights + subset icon font
assets/                  app icons
supabase/schema.sql      base schema (subjects, chapters, questions, papers…)
supabase/schema_teacher_tools.sql  auth roles, lessons, teacher_records, RLS, views
supabase/seed.sql        full bank seed (auto-generated)
scripts/gen_seed.py      regenerate seed.sql from data/questions.json
scripts/build_fa_subset.py  regenerate css/icons.css + icon font
manifest.json, sw.js     PWA install + offline support
_config.yml, .nojekyll   GitHub Pages config (publishes js/, css/, data/)
```

## 🌐 Deploy (GitHub Pages)

`.github/workflows/jekyll-gh-pages.yml` builds and deploys on every push to `main`.
Because the site is static with no front matter, `_config.yml` explicitly `include`s
`js/`, `css/`, `data/`, `assets/`, `manifest.json` and `sw.js` — otherwise Jekyll drops
them and the deployed page 404s on its own scripts. A `.nojekyll` file is committed too,
and the workflow's *Verify build contains app assets* step fails the deploy if anything
is missing.

## 🔗 Credits

- Question bank: [sisir-sinha/Vocational-Intelligence](https://github.com/sisir-sinha/Vocational-Intelligence)
  (BTEB IoT Basics board questions).
- Typeface: [Mekholi](https://github.com/sisir-sinha/Mekholi-Fonts) — SIL OFL 1.1.
- Icons: [Font Awesome 7 Free](https://fontawesome.com) — icons CC BY 4.0, fonts SIL OFL 1.1.
- Backend: Supabase. Vanilla JS, no framework, no build step.
