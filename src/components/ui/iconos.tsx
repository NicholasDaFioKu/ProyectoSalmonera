/** Iconos de línea (24×24) de la interfaz. Decorativos: el texto o aria-label va en quien los usa. */
const TRAZOS = {
  monitoreo: 'M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z',
  alertas: 'M6 9a6 6 0 1 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2.2 2.2 0 0 0 4 0',
  whatsapp: 'M4 20l1.3-4A8 8 0 1 1 8.2 18.9zM9 10h6M9 13.5h4',
  simulacion: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  gota: 'M12 3s6.5 6.8 6.5 11.2a6.5 6.5 0 0 1-13 0C5.5 9.8 12 3 12 3zM9 14.5a3 3 0 0 0 3 3',
  play: 'M7 5l12 7-12 7z',
  pausa: 'M8 5v14M16 5v14',
  paso: 'M6 5l9 7-9 7zM18.5 5v14',
  reiniciar: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5',
  enviar: 'M4 12l16-8-5 16-3.5-6.5zM11.5 13.5L20 4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  matraz: 'M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9',
  flecha: 'M9 6l6 6-6 6',
} as const;

export type NombreIcono = keyof typeof TRAZOS;

export function Icono({ n, className = 'h-4 w-4' }: { n: NombreIcono; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={TRAZOS[n]} />
    </svg>
  );
}
