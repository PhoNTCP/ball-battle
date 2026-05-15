import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ball Status Battle Arena",
  description: "Physics simulation battle arena for status-powered balls."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
