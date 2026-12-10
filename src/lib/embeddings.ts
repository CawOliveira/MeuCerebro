import "server-only";

/**
 * Gera o vetor de significado de um texto (OpenAI text-embedding-3-small, 1536 dimensões).
 * Sem OPENAI_API_KEY devolve null e o sistema usa só busca por texto.
 */
export async function embed(texto: string): Promise<number[] | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key || !texto.trim()) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: "text-embedding-3-small", input: texto.slice(0, 8000) }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data: { embedding: number[] }[] };
    return json.data[0]?.embedding ?? null;
  } catch {
    return null;
  }
}

export const vetorParaPg = (v: number[] | null) => (v ? `[${v.join(",")}]` : null);
