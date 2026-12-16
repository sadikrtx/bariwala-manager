// হিসাবের ইঞ্জিন — মাস্টার প্ল্যান ধারা ২-এর নিয়ম। সব pure function।
import type { Bill, BillLine, ChargeDef, Settings } from './types';

export const roundTaka = (n: number): number => Math.round(n);

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** ওই মাসে ভাড়াটিয়া কত দিন ছিল (ওঠা ও ছাড়ার দিন দুটোই ধরা হয়)। */
export function occupiedDays(month: string, startDate: string, endDate: string | null): number {
  const dim = daysInMonth(month);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(dim).padStart(2, '0')}`;
  if (startDate > monthEnd) return 0;
  if (endDate && endDate < monthStart) return 0;
  const from = startDate > monthStart ? Number(startDate.slice(8, 10)) : 1;
  const to = endDate && endDate < monthEnd ? Number(endDate.slice(8, 10)) : dim;
  return Math.max(0, to - from + 1);
}

/** মাসের মাঝখানে ওঠা/ছাড়া: দৈনিক = মাসের টাকা ÷ মাসের দিন, নিকটতম টাকায় round। */
export function prorate(monthlyAmount: number, month: string, startDate: string, endDate: string | null): number {
  const days = occupiedDays(month, startDate, endDate);
  if (days === 0) return 0;
  const dim = daysInMonth(month);
  if (days >= dim) return monthlyAmount;
  return roundTaka((monthlyAmount / dim) * days);
}

/** সাব-মিটার কারেন্ট বিল। রিডিং কম এলে থামবে (error) — নেগেটিভ বিল কখনো নয়। */
export function meterBill(prevReading: number, currReading: number, ratePerUnit: number): { units: number; amount: number } {
  if (currReading < prevReading) {
    throw new Error('বর্তমান রিডিং আগের রিডিংয়ের চেয়ে কম। মিটার বদল হয়েছে কিনা বা ভুল হয়েছে কিনা দেখুন।');
  }
  const units = currReading - prevReading;
  return { units, amount: roundTaka(units * ratePerUnit) };
}

/** মোট কারেন্ট বিল সবার ইউনিটের অনুপাতে ভাগ; যোগফল ঠিক মোটের সমান থাকবে। */
export function splitTotalBill(totalBill: number, unitsList: number[]): number[] {
  const totalUnits = unitsList.reduce((a, b) => a + b, 0);
  if (totalUnits === 0) return unitsList.map(() => 0);
  const shares = unitsList.map((u) => roundTaka((totalBill * u) / totalUnits));
  const diff = totalBill - shares.reduce((a, b) => a + b, 0);
  if (diff !== 0 && shares.length > 0) {
    let maxIdx = 0;
    shares.forEach((s, i) => { if (s > shares[maxIdx]) maxIdx = i; });
    shares[maxIdx] += diff;
  }
  return shares;
}

export interface BillComputation {
  lines: BillLine[];
  total: number;
  meterUnits: number | null;
}

/** এক ভাড়াটিয়ার এক মাসের বিলের লাইন হিসাব। */
export function computeBill(args: {
  month: string;
  rent: number;
  startDate: string;
  endDate: string | null;
  settings: Settings;
  meterPrev: number | null;
  meterCurr: number | null;
  includeLateFee: boolean;
}): BillComputation {
  const { month, rent, startDate, endDate, settings } = args;
  const lines: BillLine[] = [];
  const days = occupiedDays(month, startDate, endDate);
  const dim = daysInMonth(month);
  const rentAmount = prorate(rent, month, startDate, endDate);
  lines.push({
    label: days < dim ? `ভাড়া (${days} দিন)` : 'ভাড়া',
    amount: rentAmount,
    kind: 'rent',
  });

  let meterUnits: number | null = null;
  if (settings.electricityMode === 'meter') {
    if (args.meterPrev !== null && args.meterCurr !== null) {
      const mb = meterBill(args.meterPrev, args.meterCurr, settings.electricityRate);
      meterUnits = mb.units;
      lines.push({ label: `কারেন্ট বিল (${mb.units} ইউনিট × ৳${settings.electricityRate})`, amount: mb.amount, kind: 'electricity' });
    }
  } else if (settings.electricityFixed > 0) {
    lines.push({ label: 'কারেন্ট বিল (ফিক্সড)', amount: prorate(settings.electricityFixed, month, startDate, endDate), kind: 'electricity' });
  }

  for (const c of settings.charges) {
    if (!c.enabled || c.amount <= 0) continue;
    const amount = c.prorate ? prorate(c.amount, month, startDate, endDate) : c.amount;
    lines.push({ label: c.label, amount, kind: 'charge' });
  }

  if (args.includeLateFee && settings.lateFeeEnabled && settings.lateFeeAmount > 0) {
    lines.push({ label: 'লেট ফি', amount: settings.lateFeeAmount, kind: 'latefee' });
  }

  return { lines, total: lines.reduce((a, l) => a + l.amount, 0), meterUnits };
}

export const billDue = (bill: Bill): number => Math.max(0, bill.total - bill.paidAmount);

export type BillStatus = 'paid' | 'partial' | 'due';
export function billStatus(bill: Bill): BillStatus {
  if (billDue(bill) === 0) return 'paid';
  if (bill.paidAmount > 0) return 'partial';
  return 'due';
}

export interface AllocationResult {
  allocations: { billId: string; amount: number }[];
  /** জমার পর মোট অবশিষ্ট বাকি (কখনো নেগেটিভ নয়) */
  remainingDue: number;
  /** বেশি দিলে জমা ব্যালান্স (credit) */
  credit: number;
}

/**
 * টাকা জমা সবচেয়ে পুরনো বাকি আগে কাটবে।
 * bills: ভাড়াটিয়ার সব বিল (যেকোনো ক্রমে দিলেও মাস অনুযায়ী সাজিয়ে নেবে)।
 */
export function allocatePayment(bills: Bill[], amount: number): AllocationResult {
  const sorted = [...bills].sort((a, b) => a.month.localeCompare(b.month) || a.createdAt.localeCompare(b.createdAt));
  let left = amount;
  const allocations: { billId: string; amount: number }[] = [];
  for (const bill of sorted) {
    if (left <= 0) break;
    const due = billDue(bill);
    if (due === 0) continue;
    const take = Math.min(due, left);
    allocations.push({ billId: bill.id, amount: take });
    left -= take;
  }
  const totalDueBefore = sorted.reduce((a, b) => a + billDue(b), 0);
  const applied = allocations.reduce((a, x) => a + x.amount, 0);
  return {
    allocations,
    remainingDue: Math.max(0, totalDueBefore - applied),
    credit: Math.max(0, left),
  };
}

/** ভাড়াটিয়ার মোট বাকি ও জমা ব্যালান্স (credit)। দুটো একসাথে থাকতে পারে না। */
export function tenantBalance(bills: Bill[], payments: { amount: number; voided: boolean }[]): { due: number; credit: number } {
  const totalBilled = bills.reduce((a, b) => a + b.total, 0);
  const totalPaid = payments.filter((p) => !p.voided).reduce((a, p) => a + p.amount, 0);
  return {
    due: Math.max(0, totalBilled - totalPaid),
    credit: Math.max(0, totalPaid - totalBilled),
  };
}

/** ছাড়ার সময় অগ্রিম ফেরতের হিসাব। */
export function settlementCalc(advance: number, due: number, repair: number, other: number): { refund: number; stillOwed: number } {
  const deductions = due + repair + other;
  return {
    refund: Math.max(0, advance - deductions),
    stillOwed: Math.max(0, deductions - advance),
  };
}

/** ধারাবাহিক রসিদ নম্বর BM-YYYY-0001; নম্বর পুনরায় ব্যবহার হয় না। */
export function nextReceiptNo(seq: Record<string, number>, year: number): { receiptNo: string; seq: Record<string, number> } {
  const next = (seq[String(year)] ?? 0) + 1;
  return {
    receiptNo: `BM-${year}-${String(next).padStart(4, '0')}`,
    seq: { ...seq, [String(year)]: next },
  };
}

export const defaultCharges = (): ChargeDef[] => [
  { key: 'gas', label: 'গ্যাস বিল', amount: 0, enabled: false, prorate: true },
  { key: 'water', label: 'পানি বিল', amount: 0, enabled: false, prorate: true },
  { key: 'moyla', label: 'ময়লা বিল', amount: 0, enabled: false, prorate: true },
  { key: 'service', label: 'সার্ভিস চার্জ', amount: 0, enabled: false, prorate: true },
];
