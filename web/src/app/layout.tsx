import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Geist, Geist_Mono, Tajawal } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n/provider";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-mono", subsets: ["latin"], display: "swap" });
const tajawal = Tajawal({
  variable: "--font-tajawal",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700", "800"],
  display: "swap",
});

const TITLES: Record<"en" | "ar", string> = {
  en: "WhatsApp Bot — Dashboard",
  ar: "لوحة التحكم — بوت واتساب",
};
const DESCS: Record<"en" | "ar", string> = {
  en: "Manage broadcasts, migration, and refresh across multiple WhatsApp bots.",
  ar: "إدارة البث ونقل الأعضاء والتحديث لبوتات واتساب المتعددة.",
};

// Default to Arabic when no cookie is set. Only `lang=en` flips to English.
function resolveLang(value: string | undefined): "en" | "ar" {
  return value === "en" ? "en" : "ar";
}

export async function generateMetadata(): Promise<Metadata> {
  const lang = resolveLang((await cookies()).get("lang")?.value);
  return { title: TITLES[lang], description: DESCS[lang] };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // SSR cookie read so first paint has the right lang/dir — no flash.
  const lang = resolveLang((await cookies()).get("lang")?.value);
  const dir = lang === "ar" ? "rtl" : "ltr";

  return (
    <html
      lang={lang}
      dir={dir}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${tajawal.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <TooltipProvider delayDuration={200}>
            <I18nProvider initialLocale={lang}>
              {children}
              <Toaster richColors closeButton position="bottom-right" />
            </I18nProvider>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
