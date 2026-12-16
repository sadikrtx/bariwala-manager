export const taka = (n: number): string =>
  '৳' + Math.round(n).toLocaleString('en-US');

export const uid = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

export const todayISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const currentMonth = (): string => todayISO().slice(0, 7);

export const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];

export const monthLabel = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return `${BN_MONTHS[m - 1]} ${y}`;
};

export const dateLabel = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${BN_MONTHS[m - 1]} ${y}`;
};

export async function shareOrCopy(text: string): Promise<'shared' | 'copied'> {
  if (navigator.share) {
    try { await navigator.share({ text }); return 'shared'; } catch { /* fall through */ }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
