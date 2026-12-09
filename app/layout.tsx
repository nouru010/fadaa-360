import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { QueryProvider } from "@/components/query-provider";
import "./globals.css";

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-plex-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  title: "فضاء 360 | احجز مساحتك للعمل والتعلّم في بنغازي",
  description: "احجز مكتبًا أو مقعدًا مشتركًا أو غرفة اجتماعات في فضاء 360 — تنمية 360، بنغازي. تأكيد فوري ورمز QR لتسجيل الحضور.",
  openGraph: { locale: "ar_LY", type: "website", siteName: "فضاء 360" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body className={`${plexArabic.variable} font-sans`}>
        <div className="bg-brand h-1.5" aria-hidden />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <QueryProvider>{children}</QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
