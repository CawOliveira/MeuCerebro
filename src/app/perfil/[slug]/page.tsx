import { notFound } from "next/navigation";
import { salvarDocPerfil } from "@/app/acoes";
import { obterPerfil } from "@/lib/cerebro";

export const dynamic = "force-dynamic";

export default async function EditarPerfil({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = await obterPerfil(slug);
  if (!doc) notFound();
  return (
    <form action={salvarDocPerfil} className="space-y-3">
      <input type="hidden" name="slug" value={doc.slug} />
      <h1 className="text-lg font-semibold">{doc.titulo}</h1>
      {doc.descricao && <p className="text-sm text-suave">{doc.descricao}</p>}
      <textarea
        name="conteudo"
        defaultValue={doc.conteudo}
        rows={24}
        className="campo font-mono text-sm leading-relaxed"
        placeholder="Escreva em markdown…"
      />
      <button className="botao">Salvar</button>
    </form>
  );
}
