"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { COOKIE_SESSAO, iguais, tokenSessao } from "@/lib/auth";
import { clienteAuth, destinoSeguro, emailPermitido, loginSupabase } from "@/lib/sessao";
import {
  arquivarItem,
  atualizarItem,
  concluirTarefa,
  criarItem,
  preencherVetores,
  restaurarVersao,
  revisarItem,
  salvarPerfil,
} from "@/lib/cerebro";
import { DECISOES_IDEIA, decidirIdeia, registrarCheckin, salvarRodaDaVida, type DecisaoIdeia } from "@/lib/coach";
import { RESPOSTAS, responderCard, type Resposta } from "@/lib/memorizacao";
import { AREAS_RODA, type AreaRoda } from "@/lib/tecnicas";
import { criarHabito, registrarHabito, resolverHabito } from "@/lib/vida";
import { PRIORIDADES, TIPOS, type Prioridade, type Tipo } from "@/lib/tipos";

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : "";
};
const tipoDe = (v: string): Tipo => ((TIPOS as readonly string[]).includes(v) ? (v as Tipo) : "inbox");
const tagsDe = (v: string) => v.split(/[,\s]+/).filter(Boolean);

// ---------------------------------------------------------------- login
async function poteDoServidor() {
  const jar = await cookies();
  return {
    getAll: () => jar.getAll(),
    setAll: (lista: { name: string; value: string; options?: object }[]) => lista.forEach(({ name, value, options }) => jar.set(name, value, options)),
  };
}

export type EstadoLogin = { erro?: string; aviso?: string };

export async function entrar(_: unknown, form: FormData): Promise<EstadoLogin> {
  const volta = destinoSeguro(str(form, "volta"));
  if (loginSupabase()) {
    const email = str(form, "email").trim().toLowerCase();
    const senha = str(form, "senha");
    if (!email || !senha) return { erro: "Preencha e-mail e senha." };
    if (!emailPermitido(email)) return { erro: "E-mail ou senha errados." };
    const { error } = await clienteAuth(await poteDoServidor()).auth.signInWithPassword({ email, password: senha });
    if (error) {
      if (/email not confirmed/i.test(error.message)) return { erro: "Confirme seu e-mail primeiro (veja a caixa de entrada)." };
      if (/rate limit|too many/i.test(error.message)) return { erro: "Muitas tentativas. Espere um pouco e tente de novo." };
      return { erro: "E-mail ou senha errados." };
    }
    redirect(volta);
  }

  // Transição: senha única antiga
  const senha = process.env.APP_PASSWORD;
  if (!senha) return { erro: "Login não configurado no servidor." };
  if (!iguais(str(form, "senha"), senha)) return { erro: "Senha errada." };
  const token = await tokenSessao();
  (await cookies()).set(COOKIE_SESSAO, token!, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  redirect(volta);
}

/** Link mágico por e-mail (serve também como "esqueci a senha"). Não cria contas. */
export async function entrarPorLink(_: unknown, form: FormData): Promise<EstadoLogin> {
  if (!loginSupabase()) return { erro: "Login por e-mail ainda não está ligado." };
  const email = str(form, "email").trim().toLowerCase();
  if (!email) return { erro: "Digite seu e-mail." };
  const pronto = { aviso: `Se ${email} tiver acesso, o link chega em instantes. Abra neste mesmo navegador.` };
  if (!emailPermitido(email)) return pronto; // mesma resposta: não revela quem tem conta
  const h = await headers();
  const origem = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const volta = destinoSeguro(str(form, "volta"));
  const { error } = await clienteAuth(await poteDoServidor()).auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origem}/auth/callback?volta=${encodeURIComponent(volta)}` },
  });
  if (error && /rate limit|too many|seconds/i.test(error.message)) return { erro: "Acabei de mandar um link. Espere um minuto para pedir outro." };
  return pronto;
}

export async function sair() {
  if (loginSupabase()) await clienteAuth(await poteDoServidor()).auth.signOut();
  (await cookies()).delete(COOKIE_SESSAO);
  redirect("/login");
}

// ---------------------------------------------------------------- itens
export async function capturar(_: unknown, form: FormData): Promise<{ ok?: boolean; erro?: string }> {
  const conteudo = str(form, "conteudo").trim();
  if (!conteudo) return { erro: "Escreva algo." };
  try {
    await criarItem({ conteudo, tipo: tipoDe(str(form, "tipo")), origem: "voce" });
  } catch (e) {
    return { erro: (e as Error).message };
  }
  revalidatePath("/");
  return { ok: true };
}

export async function salvarItem(form: FormData) {
  const id = str(form, "id");
  const prioridade = str(form, "prioridade");
  const dados = {
    // tarefas/eventos podem ter só título
    conteudo: str(form, "conteudo").trim() || str(form, "titulo"),
    titulo: str(form, "titulo") || null,
    tipo: tipoDe(str(form, "tipo")),
    tags: tagsDe(str(form, "tags")),
    status: str(form, "status") || null,
    fonte: str(form, "fonte") || null,
    fixado: str(form, "fixado") === "on",
    data: str(form, "data") || null,
    pessoas: str(form, "pessoas").split(",").map((p) => p.trim()).filter(Boolean),
    prioridade: (PRIORIDADES as readonly string[]).includes(prioridade) ? (prioridade as Prioridade) : null,
    projeto_id: str(form, "projeto_id") || null,
    meta_id: str(form, "meta_id") || null,
    progresso: str(form, "progresso") === "" ? null : Number(str(form, "progresso")),
    humor: str(form, "humor") === "" ? null : Number(str(form, "humor")),
    energia: str(form, "energia") === "" ? null : Number(str(form, "energia")),
    privado: str(form, "privado") === "on",
  };
  let destino = id;
  if (id) {
    await atualizarItem(id, { ...dados, modo: "substituir", origem: "voce" });
  } else {
    const r = await criarItem({ ...dados, origem: "voce" });
    if (r.criado) destino = r.item.id;
  }
  revalidatePath("/", "layout");
  redirect(destino ? `/itens/${destino}` : "/itens");
}

export async function responderCardAcao(id: string, resposta: Resposta) {
  if (!(RESPOSTAS as readonly string[]).includes(resposta)) throw new Error("Resposta inválida");
  const { dias } = await responderCard(id, resposta);
  return { dias };
}

export async function gerarVetores(): Promise<{ msg: string }> {
  let total = 0;
  let faltam = 0;
  try {
    for (let i = 0; i < 6; i++) {
      const r = await preencherVetores(40);
      total += r.feitos;
      faltam = r.faltam;
      if (!faltam || !r.feitos) break;
    }
  } catch (e) {
    return { msg: (e as Error).message };
  }
  revalidatePath("/ajustes");
  return { msg: faltam ? `${total} prontos, faltam ${faltam} — clique de novo.` : `Pronto! ${total} itens com busca por significado.` };
}

// ---------------------------------------------------------------- coach
export async function checkinAcao(form: FormData) {
  const humor = Number(str(form, "humor"));
  const energia = Number(str(form, "energia"));
  if (!(humor >= 1 && humor <= 5 && energia >= 1 && energia <= 5)) return;
  await registrarCheckin({ humor, energia, nota: str(form, "nota"), origem: "voce" });
  revalidatePath("/coach");
}

export async function decidirIdeiaAcao(form: FormData) {
  const decisao = str(form, "decisao") as DecisaoIdeia;
  if (!(DECISOES_IDEIA as readonly string[]).includes(decisao)) return;
  await decidirIdeia(str(form, "id"), decisao, "voce");
  revalidatePath("/coach");
}

export async function salvarRodaAcao(form: FormData) {
  const notas = Object.fromEntries(
    AREAS_RODA.filter((a) => str(form, a) !== "").map((a) => [a, Number(str(form, a))]),
  ) as Partial<Record<AreaRoda, number>>;
  await salvarRodaDaVida({ notas, foco: str(form, "foco") || undefined, reflexao: str(form, "reflexao"), origem: "voce" });
  revalidatePath("/coach");
  redirect("/coach");
}

export async function marcarHabitoAcao(form: FormData) {
  const h = await resolverHabito(str(form, "id"));
  if (!h) return;
  await registrarHabito(h, { desfazer: str(form, "desfazer") === "1", origem: "voce" });
  revalidatePath("/coach");
}

export async function criarHabitoAcao(form: FormData) {
  const nome = str(form, "nome").trim();
  if (!nome) return;
  await criarHabito({
    nome,
    tipo: str(form, "tipo") === "ruim" ? "ruim" : "bom",
    area: str(form, "area") || undefined,
    por_semana: Number(str(form, "por_semana")) || 7,
  });
  revalidatePath("/coach");
}

export async function avancarConteudoAcao(form: FormData) {
  const etapas = ["ideia", "roteiro", "gravado", "publicado"];
  const atual = str(form, "status");
  const prox = etapas[Math.min(etapas.length - 1, etapas.indexOf(atual) + 1)];
  await atualizarItem(str(form, "id"), { status: prox, origem: "voce" });
  revalidatePath("/conteudo");
}

export async function alternarTarefa(form: FormData) {
  await concluirTarefa(str(form, "id"), "voce", str(form, "feita") === "1");
  revalidatePath("/", "layout");
}

export async function arquivar(form: FormData) {
  const id = str(form, "id");
  await arquivarItem(id, str(form, "desfazer") !== "1");
  revalidatePath("/", "layout");
  redirect(str(form, "desfazer") === "1" ? `/itens/${id}` : "/itens");
}

export async function restaurar(form: FormData) {
  const i = await restaurarVersao(Number(str(form, "versao")));
  revalidatePath("/", "layout");
  redirect(`/itens/${i.id}`);
}

export async function revisar(form: FormData) {
  const decisao = str(form, "decisao");
  await revisarItem(str(form, "id"), decisao === "aprovar" ? "aprovar" : "rejeitar");
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- apps conectados
export async function desconectar(form: FormData) {
  const { desconectarApp } = await import("@/lib/oauth");
  await desconectarApp(str(form, "client_id"));
  revalidatePath("/conectar");
}

// ---------------------------------------------------------------- perfil
export async function salvarDocPerfil(form: FormData) {
  const slug = str(form, "slug");
  await salvarPerfil(slug, { conteudo: str(form, "conteudo"), origem: "voce" });
  revalidatePath("/perfil", "layout");
  redirect("/perfil");
}
