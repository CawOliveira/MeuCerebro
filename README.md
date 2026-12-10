# 🧠 Cérebro: segundo cérebro conectado às suas IAs

Um lugar só para memórias, estudos, ideias, tarefas, pessoas, metas e hábitos. Você alimenta pelo app e **qualquer IA** (Claude, ChatGPT, agentes no WhatsApp…) lê e escreve por **MCP**.

```
  Você (app web / celular)        Suas IAs (MCP + OAuth)
            │                              │
            └──────────────┬───────────────┘
                           ▼
              Next.js na Vercel  (/  e  /api/mcp)
                           ▼
              Supabase (Postgres + Auth + busca + histórico)
```

## O que tem

**Organização**
- Captura rápida, editor markdown, busca e filtros, histórico de versões com restaurar
- **Agenda**: tarefas (prazo, prioridade, pessoas) e eventos, com aniversários
- **Pessoas**: ficha de cada um com gostos, combinados, aniversário e tudo que a cita
- **Onde está**: "guardei a chave na gaveta" → "cadê a chave?"
- **Resumo do dia** para o "bom dia" de qualquer IA

**Aprender**
- **Estudos**: cursos e livros com anotações, resumo, slides e prova gerados pela IA
- **Praticar**: flashcards com repetição espaçada
- Leitura de links, vídeos do YouTube e PDFs

**Coach**
- Metas com progresso, check-in diário de humor e energia, revisão semanal
- **Hábitos**: bons, com sequência, e ruins, com gatilhos
- Roda da vida, questionamento socrático, registro de pensamentos (TCC), vieses cognitivos, WOOP, PNL e anti-procrastinação
- **Insights**: o sistema cruza os dados e aponta padrões, tarefas que você vive adiando, metas em risco e contradições

**Trabalho e conteúdo**
- Modelos de propostas e respostas que funcionaram
- Lições de negócio
- Esteira de conteúdo: ideia → roteiro → gravado → publicado
- **Mapa neural**: visualização animada de tudo conectado

**Segurança**
- Login com **Supabase Auth** (e-mail e senha ou link mágico) e lista de e-mails permitidos
- As IAs conectam por **OAuth** (ou chave, para apps sem login)
- O sistema **recusa senhas, tokens e cartões**. Tudo que fica aqui é lido pelas IAs conectadas
- Itens privados ficam fora do mapa em modo apresentação

## Colocar no ar (do zero)

### 1. Supabase
1. Crie um projeto em [supabase.com](https://supabase.com).
2. **SQL Editor**: rode, **em ordem**, todos os arquivos de `supabase/migrations/` (`0001` até o último).
3. **Authentication → Users → Add user**: crie o seu usuário (e-mail e senha).
4. **Authentication → Sign In / Providers**: desligue *Allow new users to sign up*. Só entra quem você criar.
5. **Authentication → URL Configuration**: em *Site URL*, coloque a URL do app (ex.: `https://seu-app.vercel.app`) e adicione `https://seu-app.vercel.app/auth/callback` em *Redirect URLs*.
6. **Project Settings → API Keys**: copie a *Project URL*, a chave **anon/publishable** e a **service_role** (secreta).

### 2. Vercel
1. **Add New → Project** e importe este repositório (faça um fork antes).
2. Em **Environment Variables**, cadastre (veja `.env.example`):

| Variável | Valor |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role (secreta) |
| `SUPABASE_ANON_KEY` | chave anon/publishable (login) |
| `ALLOWED_EMAILS` | seu e-mail (vários: separe por vírgula) |
| `MCP_SECRET` | chave longa e aleatória para IAs sem OAuth |
| `NOME_DONO` | seu nome |
| `APP_FINANCAS` | *(opcional)* nome do seu app de finanças |
| `OPENAI_API_KEY` | *(opcional)* liga a busca por significado |

3. **Deploy**.

### 3. Conectar as IAs
Abra o app e vá em **Conectar IA**. Lá estão a URL e os passos para Claude (conector), ChatGPT, Claude Code e apps com JSON ou stdio.

## Rodar local

```powershell
copy .env.example .env.local   # e preencha
npm install
npm run dev
```

## Estrutura

```
supabase/migrations/   schema do banco (rode em ordem)
src/lib/cerebro.ts     regras de negócio (usadas pelo app e pelo MCP)
src/lib/coach.ts       metas, check-ins, incubadora de ideias
src/lib/vida.ts        hábitos, pessoas, onde está, resumo do dia
src/lib/insights.ts    inferências a partir dos dados
src/lib/tecnicas.ts    roteiros das técnicas de coach
src/lib/mcp/           ferramentas e instruções para as IAs
src/lib/sessao.ts      login (Supabase Auth)
src/proxy.ts           proteção das páginas
src/app/               páginas do app
```

## Stack
Next.js 16 · React 19 · Tailwind 4 · Supabase (Postgres, Auth, pg_trgm, pgvector) · MCP (`mcp-handler`) · Vercel
