/** Configurações pessoais vêm do ambiente — o código não carrega dados de ninguém. */

/** Nome de quem usa o cérebro (as IAs usam nas instruções). */
export const nomeDono = () => process.env.NOME_DONO?.trim() || "o dono";

/** App de finanças conectado às IAs (ex.: "Meu App de Finanças"). Vazio = genérico. */
export const appFinancas = () => process.env.APP_FINANCAS?.trim() || "";

/** "no <app>" ou "no app de finanças (se houver um conectado)". */
export const ondeFicaDinheiro = () => (appFinancas() ? `no ${appFinancas()}` : "no app de finanças (se houver um conectado)");
