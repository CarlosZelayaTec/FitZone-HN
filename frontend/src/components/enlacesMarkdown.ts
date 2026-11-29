const ENLACE_WHATSAPP = 'https://wa.me/50495653890';
const ENLACE_GMAIL = 'https://mail.google.com/mail/?view=cm&fs=1&to=czelayabaca@gmail.com';

export function obtenerAtributosEnlaceMarkdown(href: string | undefined): { target?: '_blank'; rel?: 'noopener noreferrer' } {
  return href === ENLACE_WHATSAPP || href === ENLACE_GMAIL
    ? { target: '_blank', rel: 'noopener noreferrer' }
    : {};
}
