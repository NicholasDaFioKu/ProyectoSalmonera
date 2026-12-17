import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Claudio · Alertas calidad de agua RAS',
  description:
    'Prototipo de agente de alertas de calidad de agua para cultivo RAS de Salmo salar (datos simulados).',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-slate-100 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
