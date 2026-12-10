import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cérebro",
  description: "Meu segundo cérebro",
  appleWebApp: { capable: true, title: "Cérebro", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0e0e10", width: "device-width", initialScale: 1 };

const NAV = [
  { href: "/", rotulo: "Início" },
  { href: "/agenda", rotulo: "Agenda" },
  { href: "/estudos", rotulo: "Estudos" },
  { href: "/praticar", rotulo: "Praticar" },
  { href: "/coach", rotulo: "Coach" },
  { href: "/conteudo", rotulo: "Conteúdo" },
  { href: "/mapa", rotulo: "Mapa" },
  { href: "/itens", rotulo: "Tudo" },
  { href: "/revisao", rotulo: "Revisão" },
  { href: "/perfil", rotulo: "Perfil" },
  { href: "/conectar", rotulo: "Conectar IA" },
  { href: "/ajustes", rotulo: "Ajustes" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh antialiased">
        <header className="sticky top-0 z-10 border-b border-borda bg-fundo/90 backdrop-blur">
          <nav className="mx-auto flex max-w-4xl items-center gap-1 overflow-x-auto px-4 py-3 text-sm">
            <Link href="/" className="mr-3 font-semibold text-destaque">
              🧠 Cérebro
            </Link>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-md px-2.5 py-1.5 text-suave hover:bg-painel hover:text-texto">
                {n.rotulo}
              </Link>
            ))}
            <Link href="/novo" className="botao ml-auto px-3 py-1.5 text-sm">
              + Escrever
            </Link>
          </nav>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
