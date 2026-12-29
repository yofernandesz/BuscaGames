// Família da plataforma: define a cor e o ícone do card. O nome completo sempre aparece em texto.
export function platformFamily(platform) {
  if (/playstation/i.test(platform)) return 'playstation';
  if (/xbox/i.test(platform)) return 'xbox';
  if (/nintendo|wii|switch|game ?boy|famicom|game ?cube/i.test(platform)) return 'nintendo';
  if (/windows|linux|mac|steam|\bpc\b|\bdos\b/i.test(platform)) return 'computer';
  if (/android|\bios\b|mobile/i.test(platform)) return 'mobile';
  return 'other';
}
