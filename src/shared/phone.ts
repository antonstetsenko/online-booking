/**
 * Приводит телефон к виду +79991234567: «8 999 …», «+7 (999) …» и «999 …» — один и тот же номер.
 * Без этого один человек мог бы записаться на слот дважды, просто набрав номер по-другому.
 */
export function normalizePhone(input: string): string | null {
  const value = input.trim();
  if (!/^\+?[\d\s()-]+$/.test(value)) return null;

  let digits = value.replace(/\D/g, '');
  // Кодов страны, которые начинаются на 89, нет: «+8 999 …» — это «8 999 …» с лишним плюсом.
  if (!value.startsWith('+') || digits.startsWith('89')) {
    // Кодов 899 и 7xx внутри страны тоже нет: «8 999 123-45-6» — это номер без последней цифры.
    if (digits.length === 10 && /^(7|89)/.test(digits)) return null;
    if (digits.length === 10) digits = `7${digits}`;
    else if (digits.length === 11 && digits.startsWith('8')) digits = `7${digits.slice(1)}`;
  }

  const isValid = digits.startsWith('7')
    ? digits.length === 11
    : digits.length >= 10 && digits.length <= 15;
  return isValid ? `+${digits}` : null;
}

export function formatPhone(phone: string): string {
  return phone.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 $1 $2-$3-$4');
}
