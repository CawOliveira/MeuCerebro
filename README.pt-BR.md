# 🧠 Cérebro: segundo cérebro conectado às suas IAs

[![Feito com Claude Code](https://img.shields.io/badge/Feito%20com-Claude%20Code-D97757?logo=anthropic&logoColor=white)](https://claude.com/claude-code)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ECF8E?logo=supabase&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-OAuth%202.1-6E56CF)
![Licença: MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-yellow)

🇺🇸 [Read in English](README.md)

Um sistema pessoal de conhecimento e organização da vida. Você usa pelo app web, e **qualquer IA** (Claude, ChatGPT, agentes no WhatsApp…) salva e lê por você via **MCP (Model Context Protocol)**. Notas, estudos, tarefas, pessoas, metas e hábitos ficam num lugar só. Todas as suas IAs compartilham a mesma memória sobre você.

```
  Você (app web / celular)        Suas IAs (MCP + OAuth 2.1)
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
- **Estudos**: cursos e livros com anotações. A IA gera resumo, slides e prova a partir delas
- **Praticar**: flashcards com repetição espaçada (sistema Leitner)
- Leitura de páginas, transcrições do YouTube e PDFs

**Coach**
- Metas com progresso, check-in diário de humor e energia, revisão semanal
- **Hábitos**: bons, com sequência, e ruins, com gatilhos
- Técnicas guiadas: roda da vida, questionamento socrático, registro de pensamentos (TCC), vieses cognitivos, WOOP, PNL e anti-procrastinação
- **Insights**: o sistema cruza os dados. Encontra padrões (hábitos × humor × dia da semana), tarefas que você vive adiando, metas em risco e contradições

**Trabalho e conteúdo**
- Modelos de propostas e respostas que funcionaram
- Lições de negócio
- Esteira de conteúdo: ideia → roteiro → gravado → publicado
- **Mapa neural**: visualização animada de tudo conectado

**Segurança e privacidade**
- Login com **Supabase Auth** (e-mail e senha ou link mágico) e lista de e-mails permitidos
- As IAs conectam por **OAuth 2.1 + PKCE**, ou por chave secreta nos apps sem OAuth
- **Recusa salvar senhas, tokens e cartões**, porque tudo aqui é lido pelas IAs conectadas
- Itens privados ficam fora do mapa em modo apresentação

## Como foi feito

Este projeto foi construído com o **[Claude Code](https://claude.com/claude-code)**, o agente de programação com IA da Anthropic.

- **Meu papel:** produto e design. Defini o que o sistema deveria fazer, tomei as decisões de produto e testei cada funcionalidade no uso real do dia a dia. Exemplos de decisões: dinheiro fica num app de finanças separado, fatos deduzidos pela IA precisam da minha aprovação, nada é apagado de verdade, o sistema recusa segredos e os insights são calculados em vez de adivinhados.
- **Papel do Claude Code:** escrever o código, as migrations do banco e a documentação, sob minha direção.

O porquê de cada escolha técnica está em **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

## Colocar no ar

### 1. Supabase
1. Crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, rode **em ordem** todos os arquivos de `supabase/migrations/` (`0001` até o último).
3. Em **Authentication → Users → Add user**, crie o seu usuário.
4. Em **Authentication → Sign In / Providers**, desligue *Allow new users to sign up*.
5. Em **Authentication → URL Configuration**:
   - *Site URL*: a URL do app
   - *Redirect URLs*: adicione `https://seu-app.vercel.app/auth/callback`
6. Em **Project Settings → API Keys**, copie a *Project URL*, a chave **anon/publishable** e a **service_role**.

### 2. Vercel
1. Importe este repositório (faça um fork antes).
2. Cadastre as variáveis de ambiente (veja `.env.example`):

| Variável | Valor |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role (secreta) |
| `SUPABASE_ANON_KEY` | chave anon/publishable (login) |
| `ALLOWED_EMAILS` | seu e-mail (vários: separe por vírgula) |
| `MCP_SECRET` | chave longa e aleatória para IAs sem OAuth |
| `NOME_DONO` | seu nome (usado nas instruções das IAs) |
| `APP_FINANCAS` | *(opcional)* nome do seu app de finanças |
| `OPENAI_API_KEY` | *(opcional)* liga a busca por significado |

3. Faça o deploy.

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
src/lib/memorizacao.ts repetição espaçada
src/lib/tecnicas.ts    roteiros das técnicas de coach
src/lib/mcp/           ferramentas e instruções para as IAs
src/lib/oauth.ts       servidor OAuth 2.1 para as IAs
src/lib/sessao.ts      login do app (Supabase Auth)
src/proxy.ts           proteção das páginas
src/app/               páginas e server actions
```

## Licença
[MIT](LICENSE)
