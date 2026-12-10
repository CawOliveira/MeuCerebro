import { MapaNeural } from "@/components/MapaNeural";
import { dadosMapa, ligacoesSemanticas } from "@/lib/cerebro";

export const dynamic = "force-dynamic";

export default async function Mapa() {
  const [nos, ligacoes] = await Promise.all([dadosMapa(), ligacoesSemanticas()]);
  return <MapaNeural nos={nos} ligacoes={ligacoes} />;
}
