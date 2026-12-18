import type { Metadata } from 'next';
import { ControlPanel } from '@/components/control/ControlPanel';

export const metadata: Metadata = { title: 'Simulación' };

export default function PaginaSimulacion() {
  return <ControlPanel />;
}
