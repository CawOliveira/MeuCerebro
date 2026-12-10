# 🧠 Cérebro: a second brain your AIs can read and write

[![Built with Claude Code](https://img.shields.io/badge/Built%20with-Claude%20Code-D97757?logo=anthropic&logoColor=white)](https://claude.com/claude-code)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ECF8E?logo=supabase&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-OAuth%202.1-6E56CF)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow)

🇧🇷 [Leia em português](README.pt-BR.md)

A personal knowledge and life-management system. You use it through a web app, and **any AI assistant** (Claude, ChatGPT, WhatsApp agents…) can save and read for you through the **Model Context Protocol (MCP)**. Notes, studies, tasks, people, goals and habits live in one place. Every AI you use shares the same memory about you.

```
  You (web app / phone)          Your AIs (MCP + OAuth 2.1)
            │                              │
            └──────────────┬───────────────┘
                           ▼
              Next.js on Vercel  (/  and  /api/mcp)
                           ▼
              Supabase (Postgres + Auth + search + history)
```

## Features

**Organize**
- Quick capture, markdown editor, search and filters, full version history with restore
- **Agenda**: tasks (due date, priority, people) and events, with birthdays
- **People**: one profile per person, with likes, agreements, birthday and everything that mentions them
- **Where is it?**: "I left the key in the drawer" → "where's my key?"
- **Daily briefing** for a "good morning" message from any AI

**Learn**
- **Studies**: courses and books with notes. The AI generates summaries, slides and quizzes from them
- **Practice**: flashcards with spaced repetition (Leitner system)
- Reads web pages, YouTube transcripts and PDFs

**Coach**
- Goals with progress, a daily mood/energy check-in and a weekly review
- **Habits**: good ones with streaks, bad ones with triggers
- Guided techniques: wheel of life, Socratic questioning, CBT thought record, cognitive biases, WOOP, NLP and anti-procrastination
- **Insights**: the system cross-references your data. It finds patterns (habits × mood × weekday), tasks you keep postponing, goals at risk and contradictions

**Work and content**
- Templates of proposals and replies that worked
- Business lessons learned
- Content pipeline: idea → script → recorded → published
- **Neural map**: an animated graph of everything connected

**Security and privacy**
- Login with **Supabase Auth** (email + password or magic link) and an email allowlist
- AIs connect through **OAuth 2.1 + PKCE**, or a secret key for apps without OAuth
- **Refuses to store passwords, tokens and card numbers**, because everything here is readable by the connected AIs
- Private items stay hidden from the map in presentation mode

## How it was built

This project was built with **[Claude Code](https://claude.com/claude-code)**, Anthropic's AI coding agent.

- **My role:** product and design. I defined what the system should do, made the product decisions and tested every feature in real daily use. Examples of decisions: money stays in a separate finance app, AI-inferred facts need my approval, nothing is ever hard-deleted, the system refuses to store secrets, and insights are computed rather than guessed.
- **Claude Code's role:** writing the code, the database migrations and the documentation, under my direction.

The reasoning behind each technical choice is in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## Deploy your own

### 1. Supabase
1. Create a project at [supabase.com](https://supabase.com).
2. In the **SQL Editor**, run every file in `supabase/migrations/` **in order** (`0001` → last).
3. Go to **Authentication → Users → Add user** and create your user.
4. Go to **Authentication → Sign In / Providers** and turn off *Allow new users to sign up*.
5. Go to **Authentication → URL Configuration**:
   - *Site URL*: your app URL
   - *Redirect URLs*: add `https://your-app.vercel.app/auth/callback`
6. Go to **Project Settings → API Keys** and copy the *Project URL*, the **anon/publishable** key and the **service_role** key.

### 2. Vercel
1. Import this repository (fork it first).
2. Set the environment variables (see `.env.example`):

| Variable | Value |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key (secret) |
| `SUPABASE_ANON_KEY` | anon/publishable key (login) |
| `ALLOWED_EMAILS` | your email (comma-separated for more) |
| `MCP_SECRET` | long random key for AIs without OAuth |
| `NOME_DONO` | your name (used in the AI instructions) |
| `APP_FINANCAS` | *(optional)* name of your finance app |
| `OPENAI_API_KEY` | *(optional)* enables semantic search |

3. Deploy.

### 3. Connect your AIs
Open the app and go to **Conectar IA**. It shows the URL and the steps for Claude (connector), ChatGPT, Claude Code and JSON/stdio apps.

## Run locally

```powershell
copy .env.example .env.local   # then fill it in
npm install
npm run dev
```

## Project structure

```
supabase/migrations/   database schema (run in order)
src/lib/cerebro.ts     core business rules (shared by the app and MCP)
src/lib/coach.ts       goals, check-ins, idea incubator
src/lib/vida.ts        habits, people, "where is it", daily briefing
src/lib/insights.ts    inferences computed from your data
src/lib/memorizacao.ts spaced repetition
src/lib/tecnicas.ts    coaching technique scripts
src/lib/mcp/           MCP tools and instructions sent to the AIs
src/lib/oauth.ts       OAuth 2.1 server for the AIs
src/lib/sessao.ts      web login (Supabase Auth)
src/proxy.ts           page protection
src/app/               pages and server actions
```

> The UI and the AI instructions are in Portuguese 🇧🇷.

## License
[MIT](LICENSE)
