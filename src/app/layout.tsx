import type { ReactNode } from "react";

export const metadata = { title: "Modus Space · Room fit check" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
