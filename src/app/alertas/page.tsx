import type { Metadata } from 'next';
import { TablaAlertas } from '@/components/alertas/Alertas';

export const metadata: Metadata = { title: 'Alertas' };

export default function PaginaAlertas() {
  return <TablaAlertas />;
}
