import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DecisionVerse | Live Voice-Powered AI Executive Boardroom',
  description:
    'Join a live virtual boardroom with five autonomous AI executives (CFO, CTO, Marketing, Risk, Operations) who research, debate, challenge assumptions, and synthesize board-grade business decisions.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#070A11] text-slate-100 selection:bg-blue-500/30 selection:text-blue-200">
        {children}
      </body>
    </html>
  );
}
