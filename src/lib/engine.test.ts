import { describe, expect, it } from 'vitest';
import {
  allocatePayment, computeBill, defaultCharges, meterBill, nextReceiptNo,
  occupiedDays, prorate, settlementCalc, splitTotalBill, tenantBalance,
} from './engine';
import type { Bill, Settings } from './types';

const settings = (over: Partial<Settings> = {}): Settings => ({
  dueDay: 10, lateFeeEnabled: false, lateFeeAmount: 0,
  charges: defaultCharges(), electricityMode: 'meter',
  electricityRate: 12, electricityFixed: 0, ...over,
});

const bill = (id: string, month: string, total: number, paidAmount = 0): Bill => ({
  id, occupancyId: 'o1', tenantId: 't1', unitId: 'u1', propertyId: 'p1',
  month, lines: [{ label: 'ভাড়া', amount: total, kind: 'rent' }],
  total, paidAmount, meterPrev: null, meterCurr: null, meterUnits: null,
  createdAt: `${month}-01T00:00:00.000Z`,
});

describe('acceptance 1-2: pro-rata', () => {
  it('মাঝমাসে উঠলে: ভাড়া 6000, ওঠা 16 ডিসেম্বর → 3,097', () => {
    expect(occupiedDays('2026-12', '2026-12-16', null)).toBe(16);
    expect(prorate(6000, '2026-12', '2026-12-16', null)).toBe(3097);
  });
  it('মাঝমাসে ছাড়লে: শেষ দিন 10 ডিসেম্বর → 1,935', () => {
    expect(occupiedDays('2026-12', '2026-06-01', '2026-12-10')).toBe(10);
    expect(prorate(6000, '2026-12', '2026-06-01', '2026-12-10')).toBe(1935);
  });
  it('পুরো মাস থাকলে পুরো ভাড়া', () => {
    expect(prorate(6000, '2026-12', '2026-06-01', null)).toBe(6000);
  });
  it('ওই মাসে না থাকলে 0', () => {
    expect(prorate(6000, '2026-12', '2027-01-05', null)).toBe(0);
  });
});

describe('acceptance 3-4: কারেন্ট বিল', () => {
  it('মিটার: 1,200 → 1,320, দর 12 → 120 ইউনিট, 1,440', () => {
    expect(meterBill(1200, 1320, 12)).toEqual({ units: 120, amount: 1440 });
  });
  it('রিডিং কম এলে থামবে', () => {
    expect(() => meterBill(1320, 1200, 12)).toThrow();
  });
  it('মোট বিল ভাগ: 9,000; ইউনিট 120/180/300 → 1,800/2,700/4,500', () => {
    const shares = splitTotalBill(9000, [120, 180, 300]);
    expect(shares).toEqual([1800, 2700, 4500]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(9000);
  });
  it('ভাগের যোগফল সবসময় মোটের সমান (round পার্থক্যসহ)', () => {
    const shares = splitTotalBill(1000, [1, 1, 1]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1000);
  });
});

describe('acceptance 6: আংশিক জমা + বাকি carry', () => {
  it('বিল 8,500, জমা 5,000 → বাকি 3,500; পরের মাসে মোট 12,000; 10,000 দিলে বাকি 2,000', () => {
    const dec = bill('b1', '2026-12', 8500);
    const r1 = allocatePayment([dec], 5000);
    expect(r1.remainingDue).toBe(3500);
    expect(r1.credit).toBe(0);

    const decAfter = { ...dec, paidAmount: 5000 };
    const jan = bill('b2', '2027-01', 8500);
    // মোট দিতে হবে = জানুয়ারির বিল 8,500 + আগের বাকি 3,500 = 12,000
    expect(8500 + (decAfter.total - decAfter.paidAmount)).toBe(12000);

    const r2 = allocatePayment([jan, decAfter], 10000);
    // সবচেয়ে পুরনো বাকি আগে: ডিসেম্বরের 3,500, তারপর জানুয়ারির 6,500
    expect(r2.allocations).toEqual([
      { billId: 'b1', amount: 3500 },
      { billId: 'b2', amount: 6500 },
    ]);
    expect(r2.remainingDue).toBe(2000);
  });
});

describe('acceptance 7: বেশি জমা → জমা ব্যালান্স', () => {
  it('বিল 8,500, জমা 9,000 → বাকি 0, credit 500; পরের বিলে দিতে হবে 8,000', () => {
    const dec = bill('b1', '2026-12', 8500);
    const r = allocatePayment([dec], 9000);
    expect(r.remainingDue).toBe(0);
    expect(r.credit).toBe(500);
    const bal = tenantBalance([dec, bill('b2', '2027-01', 8500)], [{ amount: 9000, voided: false }]);
    expect(bal.due).toBe(8000);
    expect(bal.credit).toBe(0);
  });
  it('বাকি কখনো নেগেটিভ নয়', () => {
    const bal = tenantBalance([bill('b1', '2026-12', 1000)], [{ amount: 5000, voided: false }]);
    expect(bal.due).toBe(0);
    expect(bal.credit).toBe(4000);
  });
});

describe('acceptance 8: অগ্রিম settlement', () => {
  it('অগ্রিম 10,000, বাকি 6,500, মেরামত 1,000 → ফেরত 2,500', () => {
    expect(settlementCalc(10000, 6500, 1000, 0)).toEqual({ refund: 2500, stillOwed: 0 });
  });
  it('বাকি+ক্ষতি অগ্রিমের বেশি হলে ফেরত 0, পাওনা থাকে', () => {
    expect(settlementCalc(10000, 11000, 1000, 0)).toEqual({ refund: 0, stillOwed: 2000 });
  });
});

describe('বিল হিসাব (computeBill)', () => {
  it('ভাড়া + মিটার + ফিক্সড চার্জ মিলিয়ে মোট', () => {
    const s = settings({
      charges: defaultCharges().map((c) =>
        c.key === 'gas' ? { ...c, enabled: true, amount: 500 } :
        c.key === 'moyla' ? { ...c, enabled: true, amount: 100, prorate: false } : c),
    });
    const r = computeBill({
      month: '2026-12', rent: 6000, startDate: '2026-06-01', endDate: null,
      settings: s, meterPrev: 1200, meterCurr: 1320, includeLateFee: false,
    });
    expect(r.total).toBe(6000 + 1440 + 500 + 100);
    expect(r.meterUnits).toBe(120);
  });
  it('লেট ফি ডিফল্ট বন্ধ — চালু না করলে লাইনে আসবে না', () => {
    const r = computeBill({
      month: '2026-12', rent: 6000, startDate: '2026-06-01', endDate: null,
      settings: settings({ lateFeeAmount: 200 }), meterPrev: null, meterCurr: null,
      includeLateFee: true,
    });
    expect(r.lines.some((l) => l.kind === 'latefee')).toBe(false);
  });
});

describe('রসিদ নম্বর', () => {
  it('BM-YYYY-0001 থেকে ধারাবাহিক, পুনরায় ব্যবহার নয়', () => {
    const a = nextReceiptNo({}, 2026);
    expect(a.receiptNo).toBe('BM-2026-0001');
    const b = nextReceiptNo(a.seq, 2026);
    expect(b.receiptNo).toBe('BM-2026-0002');
    const c = nextReceiptNo(b.seq, 2027);
    expect(c.receiptNo).toBe('BM-2027-0001');
  });
});
