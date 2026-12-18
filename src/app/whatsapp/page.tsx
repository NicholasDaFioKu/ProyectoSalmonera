import type { Metadata } from 'next';
import { WhatsAppPanel } from '@/components/chat/WhatsAppPanel';

export const metadata: Metadata = { title: 'WhatsApp' };

export default function PaginaWhatsApp() {
  return <WhatsAppPanel />;
}
