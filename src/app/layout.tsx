import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic, Instrument_Serif, Manrope } from "next/font/google";
import { LangProvider } from "@/components/LangProvider";
import "./globals.css";

const sans = Manrope({ subsets: ["latin"], variable: "--font-sans" });
const display = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--font-display" });
const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600", "700"], variable: "--font-arabic" });

export const metadata: Metadata = {
  title: "Nafah AI — AWG & Micro-Climate Forecaster for Al Dhafra",
  description:
    "Forecasts the best atmospheric-water harvesting windows, energy per liter and dust filter alerts across Al Dhafra, UAE.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning className={`${sans.variable} ${display.variable} ${arabic.variable}`}>
      <body className="min-h-screen font-sans">
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}
