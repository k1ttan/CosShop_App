import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import dynamic from "next/dynamic";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam",
  display: "swap",
});

const FloatingChatWidget = dynamic(
  () => import("@/components/chat/FloatingChatWidget").then((mod) => mod.FloatingChatWidget),
  { ssr: false }
);

export const metadata: Metadata = {
  title: "CosRent | Thuê trang phục cosplay",
  description: "Đặt thuê trang phục cosplay chuẩn đẹp, lịch trống thời gian thực, hoàn cọc minh bạch.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var saved = localStorage.getItem('cosrent-theme');
                if (saved === 'dark') {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              } catch (_) {}
            `,
          }}
        />
      </head>
      <body className={`${beVietnamPro.variable} font-sans antialiased bg-ground text-ink transition-colors duration-200`}>
        <ThemeProvider>
          {children}
          <FloatingChatWidget />
        </ThemeProvider>
      </body>
    </html>
  );
}
