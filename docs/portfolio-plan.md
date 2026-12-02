# Portfolio plan: one UI kit, four different products

Eidetic is left as it is. This covers Everwell, StudyMate, FlowPilot (web apps) and ShieldScope (browser extension). Lumen was dropped: Eidetic is its successor.

## 1. What is shared (the "common UI")

Everwell's interface is the reference. Its reusable part lives in `frontend/src/ui` and is copied into each project:

| Shared piece | What it gives every app |
|---|---|
| App shell | Numbered sidebar (collapses to icons at 1180px), top bar, phone tab bar, skip link |
| Page header | Eyebrow, serif title, intro, main action |
| Panel + Dialog | Side panel for forms, confirm dialog, focus trap, Escape to close |
| Forms | Field with label/hint/error wiring, switches, segmented choice, error summary, "Saving…" |
| Feedback | Toasts with Undo, empty states, skeleton loading, notification center pattern |
| Icons | One 24px line-icon set |
| Rules | WCAG 2.2 AA, keyboard first, reduced motion, larger-text mode |

**What changes per app:** only `tokens.css` (colours, fonts, radius) and the app's own components. The structure stays the same, but each app has its own look.

| App | Feel | Accent | Display font |
|---|---|---|---|
| Everwell | Calm, warm paper | Sage `#526B52` + terracotta | DM Serif Display |
| StudyMate | Focused, bright | Blue `#2F4BC7` | Fraunces |
| FlowPilot | Crisp, productive | Olive `#3D6600` | Space Grotesk |
| ShieldScope | Technical, trustworthy | Olive `#56701A` with slate neutrals | IBM Plex Sans |

The kit's variables are neutral (`--accent`, `--accent-wash`, `--warm`…), so each app only swaps `tokens.css`.

All mid-tone (not very dark, not very light), as preferred.

## 2. What makes each one different

Each app solves a different problem for a different user, so no two share a headline feature.

### Everwell: family care for an elderly parent (web)
Built, including these standout features:
- **Doctor visit summary:** one printable page with current medicines, 30-day adherence, recent notes, allergies.
- **Refill tracker:** pills left and a "refill by" date, with a reminder before they run out.
- **Missed-dose escalation:** if a dose is still overdue after 30 minutes, alert the next person in the circle.
- **Care rota:** who is responsible for each morning, evening or visit this week.

### StudyMate: study planner that learns from your own notes (web)
- **Upload a lecture PDF:** AI makes flashcards and a quiz from it (Gemini free tier, works without a key using manual cards).
- **Spaced repetition:** cards come back on the right day; a daily "due today" queue.
- **Exam countdown planner:** enter exam dates and free hours, and get study sessions scheduled automatically.
- **Weak-topic radar:** quiz results show which topics need more time.

### FlowPilot: tasks and workflows for small teams and freelancers (web)
- **Natural-language entry:** "Call Kamal Friday 3pm #client" becomes a task with date, time and tag.
- **Automation rules:** "When a card moves to Done, notify the client and log time."
- **Time tracking to invoice:** timers on tasks, weekly timesheet, export an invoice PDF.
- **Workload heatmap:** who is overloaded this week, before deadlines slip.

### ShieldScope: privacy and security check for every site (extension)
- **Site grade A–F:** trackers, third-party cookies, HTTPS, security headers, mixed content.
- **Lookalike-domain warning:** flags `paypa1.com`-style phishing domains before you type.
- **Unsafe form warning:** password or card fields on HTTP or posting to another domain.
- **Password breach check:** k-anonymity lookup (Have I Been Pwned) so the password itself is never sent.

## 3. Order of work

1. Everwell backend (FastAPI + PostgreSQL + Docker, sessions, role checks).
2. Move the UI kit into StudyMate and FlowPilot with their tokens, then build their headline features.
3. Extension version of the kit (popup + side panel sizes) for ShieldScope.
4. Each repo: README with screenshots, CI (lint, test, build), live demo link.
