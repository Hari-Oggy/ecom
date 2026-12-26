import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans, Red_Hat_Mono } from "next/font/google";
import "./globals.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-playfair",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const redHatMono = Red_Hat_Mono({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-redhat-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lunara Fashion — Handwoven Silks & Boutique Fabrics",
  description:
    "Woven elegance, cut for you. Shop handloom Banarasi silk, Chanderi, organza, and bespoke cut-length fabrics.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${plusJakarta.variable} ${redHatMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        {children}
      </body>
    </html>
  );
}
