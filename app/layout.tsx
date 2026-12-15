import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'IYPT 2027 #8 — Dotted Line Trick (Next.js + 3D + BOM + Physics)',
  description: 'รางเลื่อนกระดานดำมอเตอร์ + ชุดจับชอล์กไม้บรรทัดเหล็กปรับองศา 2 ทาง',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
