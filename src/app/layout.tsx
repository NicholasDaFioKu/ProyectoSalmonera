import type { Metadata } from 'next';
import { Shell } from '@/components/layout/Shell';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Claudio · Alertas calidad de agua RAS', template: '%s · Claudio' },
  description:
    'Prototipo de agente de alertas de calidad de agua para cultivo RAS de Salmo salar (datos simulados).',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-slate-100 text-slate-900 antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
