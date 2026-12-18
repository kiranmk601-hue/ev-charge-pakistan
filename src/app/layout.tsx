import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { VehicleProvider } from "@/components/VehicleContext";
import { Navbar } from "@/components/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "EV Charge Pakistan — Intelligent EV Charging Point Allocator",
  description:
    "Discover EV charging stations across Pakistan, check real-time or verified static availability, compare connectors for your EV, and get intelligent charging recommendations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} dark h-full`}>
      <body className="min-h-full flex flex-col antialiased selection:bg-[#d4ff3a]/30 selection:text-[#d4ff3a]">
        <VehicleProvider>
          <Navbar />
          <main className="flex-1 flex flex-col">{children}</main>
        </VehicleProvider>
      </body>
    </html>
  );
}
