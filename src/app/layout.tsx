import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { RenewStoreProvider } from "@/lib/storage/store";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RenewPilot | B2B SaaS Renewal Risk & SLA Governance",
  description:
    "B2B SaaS retention and renewal cockpit combining seat utilization health scoring, contractual SLA credit math, AI QBR rescue briefs, and VP discount approval gates.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <RenewStoreProvider>
          <AppShell>{children}</AppShell>
        </RenewStoreProvider>
      </body>
    </html>
  );
}
