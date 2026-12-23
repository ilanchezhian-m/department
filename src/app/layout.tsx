import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shop Billing",
  description: "Fast desktop billing app for Indian petty and departmental shops",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-100 text-slate-900">{children}</body>
    </html>
  );
}
