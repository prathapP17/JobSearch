import type { Metadata } from "next";
import { Suspense } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Career Intelligence", template: "%s · Career Intelligence" },
  description: "Local, private job search and career intelligence workspace.",
  robots: { index: false, follow: false },
};

const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <Suspense fallback={<div className="h-14 border-b border-border lg:fixed lg:inset-y-0 lg:w-60 lg:border-r" />}>
          <Sidebar />
        </Suspense>
        <main className="lg:pl-60">
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
        </main>
      </body>
    </html>
  );
}
