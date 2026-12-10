/** Utilitários de data no fuso de Brasília — seguros para servidor e navegador. */

const TZ = "America/Sao_Paulo";

function partes(iso: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const p = Object.fromEntries(f.map((x) => [x.type, x.value]));
  return { ano: p.year, mes: p.month, dia: p.day, hora: p.hour, min: p.minute };
}

/** Valor para <input type="date"> / "datetime-local". */
export function paraInput(iso: string | null, comHora: boolean): string {
  if (!iso) return "";
  const p = partes(iso);
  return comHora ? `${p.ano}-${p.mes}-${p.dia}T${p.hora}:${p.min}` : `${p.ano}-${p.mes}-${p.dia}`;
}

/** "AAAA-MM-DD" de hoje em Brasília. */
export function hojeBR(): string {
  return paraInput(new Date().toISOString(), false);
}

/** Texto amigável: "hoje", "amanhã", "sex, 20/12", "20/12/2027 · 15:00". */
export function dataAmigavel(iso: string, comHora = true): string {
  const p = partes(iso);
  const dia = `${p.ano}-${p.mes}-${p.dia}`;
  const hoje = hojeBR();
  const amanha = paraInput(new Date(Date.now() + 864e5).toISOString(), false);
  const ontem = paraInput(new Date(Date.now() - 864e5).toISOString(), false);
  const hora = comHora && !(p.hora === "12" && p.min === "00") ? ` · ${p.hora}:${p.min}` : "";
  if (dia === hoje) return `hoje${hora}`;
  if (dia === amanha) return `amanhã${hora}`;
  if (dia === ontem) return `ontem${hora}`;
  const semana = new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "short" }).replace(".", "");
  const anoAtual = hoje.slice(0, 4);
  return `${semana}, ${p.dia}/${p.mes}${p.ano !== anoAtual ? `/${p.ano}` : ""}${hora}`;
}
