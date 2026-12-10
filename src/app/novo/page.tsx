import { Editor } from "@/components/Editor";
import { listarProjetos } from "@/lib/cerebro";
import { listarMetas } from "@/lib/coach";
import { TIPOS, type Tipo } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export default async function Novo({ searchParams }: { searchParams: Promise<{ tipo?: string; projeto?: string; meta?: string }> }) {
  const sp = await searchParams;
  const tipo = (TIPOS as readonly string[]).includes(sp.tipo ?? "") ? (sp.tipo as Tipo) : undefined;
  const [projetos, metas] = await Promise.all([listarProjetos(), listarMetas()]);
  const op = (l: { id: string; titulo: string | null }[]) => l.map((p) => ({ id: p.id, titulo: p.titulo }));
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Escrever</h1>
      <Editor projetos={op(projetos)} metas={op(metas)} inicial={{ tipo, projeto_id: sp.projeto, meta_id: sp.meta }} />
    </div>
  );
}
