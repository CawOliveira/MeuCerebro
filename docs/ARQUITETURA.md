# Arquitetura e decisões

🇺🇸 [English version](ARCHITECTURE.md)

Este documento explica **como o Cérebro funciona e por que cada escolha foi feita**. Para cada decisão: o que é, por que foi escolhida e o que se perde com ela (o trade-off).

---

## 1. Visão geral

```
Navegador ──► proxy.ts (login) ──► páginas (Server Components) ──┐
                                   server actions (formulários) ─┤
                                                                 ├──► src/lib/* (regras de negócio) ──► Supabase (Postgres)
IA (Claude, ChatGPT…) ──► /api/mcp (OAuth ou chave) ──► ferramentas MCP ─┘
```

Existem duas "portas": o **app web**, para a pessoa, e o **endpoint MCP**, para as IAs. As duas chamam **as mesmas funções** em `src/lib/` (ex.: `criarItem`, `atualizarItem`).

**Por quê:** uma regra escrita uma vez vale para todo mundo. Se o app recusa salvar uma senha, a IA também recusa. Se uma edição gera histórico no app, gera também quando é a IA que edita.

---

## 2. Next.js (App Router) na Vercel

- **Server Components** buscam os dados direto no servidor, sem uma API REST intermediária só para o próprio front.
- **Server Actions** tratam os formulários (salvar item, marcar hábito, check-in) sem criar rotas manualmente.
- **Route Handlers** cuidam do MCP, do OAuth, do backup e do callback de login.

**Por quê:** um único projeto entrega front, back e MCP, com deploy automático a cada push.

**Trade-off:** fica acoplado ao modelo do Next.js e da Vercel. Para separar no futuro, a lógica já está isolada em `src/lib/`.

---

## 3. Banco: Supabase (Postgres)

O Postgres sozinho resolve várias necessidades:
- dados relacionais;
- busca textual em português (`to_tsvector('portuguese')`);
- busca por semelhança de texto (`pg_trgm`);
- busca por significado (`pgvector`);
- triggers.

O Supabase soma login (Auth) e plano gratuito.

### Uma tabela `itens` para quase tudo
Memória, nota, tarefa, evento, meta, pessoa e flashcard são todos linhas da tabela `itens`, diferenciadas pela coluna `tipo` (com `CHECK` no banco).

**Por quê:** tudo fica pesquisável numa busca só, tudo pode se ligar a tudo (projeto, meta, pessoas, tags), e o histórico e o arquivamento funcionam igual para todos os tipos.

**Trade-off:** algumas colunas só fazem sentido para certos tipos (`progresso` para metas, `humor` para check-ins) e ficam nulas no resto. Para dados com estrutura muito própria, criei **tabelas separadas**:
- `habitos` e `habito_registros`: um registro por hábito por dia, com `UNIQUE(habito_id, dia)`;
- `avaliacoes` (roda da vida);
- as tabelas do OAuth.

### Acesso ao banco
O servidor usa a chave **service_role**, que só existe no servidor e nunca vai para o navegador. O **RLS está ligado e sem nenhuma policy**. Com isso, mesmo quem tiver a chave pública (anon) não consegue ler nem escrever nada direto no banco.

**Trade-off:** para virar multiusuário (SaaS), será preciso uma coluna `user_id` em cada tabela e policies de RLS por usuário.

---

## 4. Login do app (Supabase Auth)

- `@supabase/ssr` guarda a sessão em **cookies httpOnly**.
- O `proxy.ts` (o antigo middleware) roda antes de cada página: confere a sessão, **renova o token** quando precisa e manda para `/login` quem não está logado.
- Há duas formas de entrar:
  - e-mail e senha;
  - **link mágico** por e-mail, que também serve de "esqueci a senha". Esse fluxo usa PKCE e volta por `/auth/callback`.
- `ALLOWED_EMAILS` limita quem entra, e o cadastro público fica desligado no Supabase.
- O link mágico responde a mesma coisa para qualquer e-mail, para **não revelar quem tem conta**.
- Depois do login, o redirecionamento só aceita caminhos internos (`destinoSeguro`), o que evita *open redirect*.

**Transição:** enquanto `SUPABASE_ANON_KEY` não estiver configurada, vale a senha única antiga (`APP_PASSWORD`). Assim, a migração não tranca ninguém do lado de fora.

---

## 5. MCP: como as IAs conversam com o Cérebro

O **Model Context Protocol** é um padrão aberto para IAs usarem ferramentas externas. O endpoint fica em `/api/mcp`, montado com a biblioteca `mcp-handler`.

- Cada **ferramenta** (`lembrar`, `buscar`, `pendencias`, `habitos`, `insights`…) tem a entrada validada com **zod**.
- Ferramentas que só leem são marcadas com `readOnlyHint`. Assim, o app de IA pode rodá-las sem pedir confirmação.
- O servidor envia **instruções** para a IA (`src/lib/mcp/instrucoes.ts`): quando salvar, como classificar, quando perguntar antes, os limites do coach e os sinais de crise.

**Por quê:** o "comportamento" do Cérebro fica no servidor. Qualquer IA conectada segue as mesmas regras, sem precisar configurar cada uma.

---

## 6. OAuth 2.1 para as IAs

Apps como o Claude conectam por **OAuth**, com uma tela de "Permitir acesso".

Como funciona:
- **Dynamic Client Registration** (`/oauth/register`) e Client ID Metadata Documents;
- **Authorization Code + PKCE (S256)**, obrigatório;
- **refresh token**;
- revogação (`/oauth/revoke`);
- descoberta automática (`/.well-known/oauth-authorization-server` e `oauth-protected-resource`).

Os tokens são **opacos**, e o banco guarda **só o hash SHA-256** deles. Se o banco vazar, os tokens não servem.

Para apps sem OAuth existe a chave `MCP_SECRET`. Ela é aceita no header `Authorization: Bearer` ou em `?key=`, e é comparada em **tempo constante** para não vazar informação pelo tempo de resposta.

---

## 7. Nada se perde: histórico e arquivamento

- Um **trigger** salva a versão anterior em `versoes` sempre que conteúdo, título, tags, tipo ou status mudam. Dá para restaurar qualquer versão.
- "Apagar" é **arquivar**. Nenhuma ferramenta faz `DELETE` de itens.
- `atualizado_em` só muda em **edição de verdade**. O trigger compara as linhas em `jsonb` ignorando campos técnicos, como o vetor da busca e o estado do flashcard. Assim, praticar um card não faz ele "subir" como editado.

**Por quê:** IAs erram. Com histórico e arquivamento, qualquer erro de uma IA tem volta.

---

## 8. "Dito" × "deduzido"

Cada item tem:
- `confianca`: `dito`, se a pessoa falou, ou `deduzido`, se a IA concluiu;
- `revisao`: `ok`, `pendente` ou `rejeitado`.

O que a IA deduziu entra numa **fila de revisão**, e a pessoa aprova, corrige ou rejeita.

**Por quê:** separa fato de suposição. A IA nunca "decide" sozinha algo sobre a pessoa.

---

## 9. Busca

A função `buscar_itens` (SQL) faz uma **busca híbrida**:
- texto completo em português, que entende variações como *estudar / estudando*;
- semelhança de letras (trigramas), que tolera erro de digitação;
- **opcionalmente**, significado (embeddings com `pgvector`).

Antes de salvar, `itens_parecidos` confere se já existe algo parecido, para **evitar duplicatas**.

**Trade-off:** sem embeddings, a busca não entende sinônimos ("carro" × "automóvel"). O provedor de embeddings é trocável, porque está isolado em `src/lib/embeddings.ts`.

---

## 10. Repetição espaçada

Os flashcards usam o **sistema Leitner**, com os níveis 0, 1, 3, 7, 14, 30, 60, 120 e 240 dias:

| Resposta | O que acontece |
|---|---|
| errei | volta ao nível 0 e reaparece em 10 minutos |
| difícil | o intervalo cai pela metade |
| acertei | sobe 1 nível |
| fácil | sobe 2 níveis |

**Por quê:** é simples de entender e de explicar, e já funciona bem. Algoritmos como o SM-2 e o FSRS são mais precisos, mas também mais complexos.

---

## 11. Insights: o servidor calcula, a IA interpreta

`src/lib/insights.ts` cruza os dados de forma **determinística**:
- média de humor e energia nos dias com e sem cada hábito;
- concentração de hábitos ruins por dia da semana;
- tarefas adiadas: um trigger conta quando o prazo é empurrado (`adiamentos`);
- metas com progresso abaixo do esperado para o tempo que passou;
- fatos novos sobre pessoas que ainda não estão na ficha;
- possíveis contradições, por similaridade de texto (função SQL `possiveis_conflitos`).

A IA recebe as observações prontas e **só conversa** sobre elas.

**Por quê:**
1. **Custo zero:** não precisa de chave de LLM no servidor.
2. **Números corretos:** a IA não inventa estatística.
3. **Explicável:** cada observação vem de uma conta que dá para conferir.

As observações vêm com o lembrete de que **correlação não é causa**.

---

## 12. Privacidade e segurança

- **Bloqueio de segredos:** antes de salvar, expressões regulares recusam senhas, chaves de API (`sk-…`, `ghp_…`, `AKIA…`) e cartão com CVV. Tudo no Cérebro é lido pelas IAs conectadas, então segredo não entra.
- **Itens privados** (`privado`): diário e check-ins nascem privados e não aparecem no mapa em modo apresentação.
- **Leitor de links** (`src/lib/leitor.ts`): bloqueia endereços internos (localhost, IPs privados) para evitar **SSRF**, ou seja, que o servidor seja usado para acessar a rede interna.
- **Dinheiro fica fora:** valores vão para o app de finanças. O Cérebro guarda só o contexto.
- **Datas:** tudo é calculado no fuso de **Brasília** (`America/Sao_Paulo`), para "hoje" e "atrasada" baterem com o dia da pessoa.

---

## 13. Limitações e próximos passos

- **Multiusuário (SaaS):** colocar `user_id` em todas as tabelas e policies de RLS, e passar o MCP a resolver o usuário a partir do token OAuth.
- **Testes automatizados:** hoje a validação é manual, no uso real. Os primeiros candidatos são as regras de `cerebro.ts`, `memorizacao.ts` e `insights.ts`.
- **Embeddings:** trocar de provedor (planejado: NVIDIA) e ajustar a dimensão do vetor.
- **Internacionalização:** a interface e as instruções estão em português.

---

## 14. Perguntas prováveis de entrevista

**O que é MCP e por que usar?**
É um protocolo aberto para IAs chamarem ferramentas externas. Com ele, o mesmo servidor funciona com Claude, ChatGPT e outros apps, sem integração específica para cada um.

**Por que uma tabela só para vários tipos?**
Para ter busca, histórico, arquivamento e ligações iguais para tudo. Dados com estrutura própria (hábitos, OAuth) ficaram em tabelas separadas.

**Como o banco fica protegido se a chave anon é pública?**
O RLS está ligado e sem nenhuma policy, então a chave anon não lê nem escreve nada. Só o servidor acessa o banco, com a service_role.

**Por que guardar o hash dos tokens em vez do token?**
Se o banco vazar, os hashes não servem para se autenticar. É o mesmo princípio de não guardar senha em texto puro.

**O que é PKCE?**
É uma proteção do OAuth. O app gera um segredo aleatório, manda só o hash dele no começo e prova que conhece o segredo na troca pelo token. Isso impede que alguém que intercepte o código de autorização consiga usá-lo.

**Por que os insights não são gerados pela IA?**
Para os números serem corretos, auditáveis e sem custo. A IA só interpreta e conversa.

**Como você evitaria que uma IA estragasse os dados?**
Com histórico de versões em toda edição, arquivamento em vez de exclusão, fila de revisão para o que foi deduzido e bloqueio de segredos.

**O que mudaria para virar SaaS?**
`user_id` em todas as tabelas, RLS por usuário, MCP resolvendo o usuário pelo token OAuth, cadastro aberto e limites de uso por conta.
