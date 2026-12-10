# Architecture and decisions

🇧🇷 [Versão em português](ARQUITETURA.md)

This document explains **how Cérebro works and why each choice was made**. For each decision: what it is, why it was chosen, and what it costs (the trade-off).

---

## 1. Overview

```
Browser ──► proxy.ts (login) ──► pages (Server Components) ──┐
                                 server actions (forms) ──────┤
                                                              ├──► src/lib/* (business rules) ──► Supabase (Postgres)
AI (Claude, ChatGPT…) ──► /api/mcp (OAuth or key) ──► MCP tools ─┘
```

There are two "doors": the **web app** for the person and the **MCP endpoint** for the AIs. Both call **the same functions** in `src/lib/` (e.g. `criarItem`, `atualizarItem`).

**Why:** a rule written once applies everywhere. If the app refuses to store a password, so does the AI. If an edit creates a history entry in the app, it does when an AI edits too.

---

## 2. Next.js (App Router) on Vercel

- **Server Components** fetch data directly on the server, with no REST layer just for the app's own frontend.
- **Server Actions** handle forms (save item, mark habit, check-in) without hand-written routes.
- **Route Handlers** serve MCP, OAuth, backup and the login callback.

**Why:** one codebase ships the frontend, backend and MCP, with automatic deploys on every push.

**Trade-off:** it's coupled to the Next.js/Vercel model. The logic is already isolated in `src/lib/` in case it needs to move.

---

## 3. Database: Supabase (Postgres)

Postgres alone covers a lot:
- relational data;
- Portuguese full-text search (`to_tsvector('portuguese')`);
- fuzzy text similarity (`pg_trgm`);
- semantic search (`pgvector`);
- triggers.

Supabase adds authentication and a free tier.

### One `itens` table for almost everything
Memories, notes, tasks, events, goals, people and flashcards are all rows in `itens`, told apart by a `tipo` column (enforced with a `CHECK`).

**Why:** everything is searchable in one query, anything can link to anything (project, goal, people, tags), and history and archiving work the same for every type.

**Trade-off:** some columns only apply to some types (`progresso` for goals, `humor` for check-ins) and stay null elsewhere. Data with its own shape got **separate tables**:
- `habitos` + `habito_registros`: one row per habit per day, with `UNIQUE(habito_id, dia)`;
- `avaliacoes` (wheel of life);
- the OAuth tables.

### Database access
The server uses the **service_role** key, which only exists server-side and never reaches the browser. **RLS is enabled with no policies at all.** Even someone holding the public (anon) key can't read or write anything directly.

**Trade-off:** going multi-user (SaaS) needs a `user_id` column on every table and per-user RLS policies.

---

## 4. Web login (Supabase Auth)

- `@supabase/ssr` keeps the session in **httpOnly cookies**.
- `proxy.ts` (formerly middleware) runs before every page. It checks the session, **refreshes the token** when needed and sends anyone not signed in to `/login`.
- There are two ways to sign in:
  - email and password;
  - **magic link**, which doubles as "forgot password". It uses PKCE and returns through `/auth/callback`.
- `ALLOWED_EMAILS` restricts who can sign in, and public sign-ups are disabled in Supabase.
- The magic-link form answers the same thing for any email, so it **doesn't reveal who has an account**.
- After login, redirects only accept internal paths (`destinoSeguro`), which prevents *open redirects*.

**Transition:** until `SUPABASE_ANON_KEY` is set, the old single password (`APP_PASSWORD`) still works, so the migration can't lock anyone out.

---

## 5. MCP: how the AIs talk to Cérebro

The **Model Context Protocol** is an open standard that lets AI apps call external tools. The endpoint lives at `/api/mcp` and is built with `mcp-handler`.

- Every **tool** (`lembrar`, `buscar`, `pendencias`, `habitos`, `insights`…) validates its input with **zod**.
- Read-only tools are flagged with `readOnlyHint`, so the AI app can run them without asking for confirmation.
- The server sends **instructions** to the AI (`src/lib/mcp/instrucoes.ts`): when to save, how to classify, when to ask first, the coach's limits and crisis signals.

**Why:** Cérebro's "behavior" lives on the server. Every connected AI follows the same rules without configuring each one.

---

## 6. OAuth 2.1 for the AIs

Apps like Claude connect through **OAuth**, with an "Allow access" screen.

How it works:
- **Dynamic Client Registration** (`/oauth/register`) and Client ID Metadata Documents;
- **Authorization Code + PKCE (S256)**, mandatory;
- **refresh tokens**;
- revocation (`/oauth/revoke`);
- discovery (`/.well-known/oauth-authorization-server` and `oauth-protected-resource`).

Tokens are **opaque**, and the database stores **only their SHA-256 hash**. A database leak doesn't expose usable tokens.

Apps without OAuth can use the `MCP_SECRET` key. It's accepted in an `Authorization: Bearer` header or as `?key=`, and compared in **constant time** so response timing doesn't leak information.

---

## 7. Nothing gets lost: history and archiving

- A **trigger** saves the previous version into `versoes` whenever content, title, tags, type or status change. Any version can be restored.
- "Delete" means **archive**. No tool runs `DELETE` on items.
- `atualizado_em` only changes on **real edits**. The trigger diffs the rows as `jsonb`, ignoring technical fields such as the search vector and flashcard state. Practicing a card doesn't make it look "edited".

**Why:** AIs make mistakes. With history and archiving, any mistake an AI makes can be undone.

---

## 8. "Said" vs "inferred"

Every item has:
- `confianca`: `dito` (the person said it) or `deduzido` (the AI concluded it);
- `revisao`: `ok`, `pendente` or `rejeitado`.

Whatever the AI inferred goes into a **review queue**, where the person approves, corrects or rejects it.

**Why:** it separates fact from assumption. The AI never "decides" something about the person on its own.

---

## 9. Search

The `buscar_itens` SQL function runs a **hybrid search**:
- Portuguese full-text, which understands variations like *estudar / estudando*;
- trigram similarity, which tolerates typos;
- **optionally**, semantic similarity (embeddings with `pgvector`).

Before saving, `itens_parecidos` checks whether something similar already exists, to **avoid duplicates**.

**Trade-off:** without embeddings, search doesn't understand synonyms. The embeddings provider is swappable, because it's isolated in `src/lib/embeddings.ts`.

---

## 10. Spaced repetition

Flashcards use the **Leitner system**, with levels at 0, 1, 3, 7, 14, 30, 60, 120 and 240 days:

| Answer | What happens |
|---|---|
| wrong | back to level 0, shown again in 10 minutes |
| hard | the interval is halved |
| right | up 1 level |
| easy | up 2 levels |

**Why:** it's simple to understand and explain, and it works well. SM-2 and FSRS are more precise but more complex.

---

## 11. Insights: the server computes, the AI interprets

`src/lib/insights.ts` cross-references data **deterministically**:
- average mood and energy on days with vs without each habit;
- bad habits concentrated on a weekday;
- postponed tasks: a trigger counts every time a due date is pushed later (`adiamentos`);
- goals behind the progress expected for the time elapsed;
- new facts about people that aren't on their profile yet;
- possible contradictions, by text similarity (SQL function `possiveis_conflitos`).

The AI receives ready-made observations and **only talks** about them.

**Why:**
1. **Zero cost:** no LLM key needed on the server.
2. **Correct numbers:** the AI doesn't invent statistics.
3. **Explainable:** every observation comes from a calculation that can be checked.

Observations carry the reminder that **correlation isn't causation**.

---

## 12. Privacy and security

- **Secret blocking:** before saving, regular expressions reject passwords, API keys (`sk-…`, `ghp_…`, `AKIA…`) and card numbers with CVV. Everything in Cérebro is readable by the connected AIs, so secrets stay out.
- **Private items** (`privado`): journal entries and check-ins are private by default and hidden from the map in presentation mode.
- **Link reader** (`src/lib/leitor.ts`): blocks internal addresses (localhost, private IPs) to prevent **SSRF**, i.e. using the server to reach the internal network.
- **Money stays out:** amounts go to a separate finance app. Cérebro keeps only the context.
- **Dates:** everything is computed in the **Brasília** timezone (`America/Sao_Paulo`), so "today" and "overdue" match the person's day.

---

## 13. Limitations and next steps

- **Multi-user (SaaS):** add `user_id` and RLS policies everywhere, and have MCP resolve the user from the OAuth token.
- **Automated tests:** validation is currently manual, through real daily use. The first candidates are the rules in `cerebro.ts`, `memorizacao.ts` and `insights.ts`.
- **Embeddings:** switch providers and adjust the vector dimension.
- **Internationalization:** the UI and AI instructions are in Portuguese.
