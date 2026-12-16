import { describe, expect, it } from 'vitest';
import {
  balanceOfTenant, demoState, generateBills, isUnitVacant, leaveTenant,
  recordPayment, voidPayment,
} from './store';
import { currentMonth } from './format';

describe('ডেমো ডেটা', () => {
  it('১ বাসা, ৬ ইউনিট (১ খালি), ৫ ভাড়াটিয়া, বিল ও বাকি আছে', () => {
    const s = demoState();
    expect(s.properties).toHaveLength(1);
    expect(s.units).toHaveLength(6);
    expect(s.units.filter((u) => isUnitVacant(s, u.id))).toHaveLength(1);
    expect(s.tenants).toHaveLength(5);
    expect(s.bills.length).toBeGreaterThanOrEqual(10);
    const dues = s.tenants.map((t) => balanceOfTenant(s, t.id).due);
    expect(dues.some((d) => d === 0)).toBe(true); // কেউ পরিশোধ করেছে
    expect(dues.some((d) => d > 0)).toBe(true); // কারো বাকি আছে
    expect(s.payments.length).toBeGreaterThanOrEqual(4);
    expect(s.payments[0].receiptNo).toMatch(/^BM-\d{4}-0001$/);
  });

  it('একই মাসে আবার বিল তৈরি চাপলে ডুপ্লিকেট হবে না (acceptance 5)', () => {
    const s = demoState();
    const before = s.bills.length;
    const result = generateBills(s, currentMonth(), {});
    expect(result.created).toBe(0);
    expect(result.state.bills).toHaveLength(before);
  });

  it('রিডিং কম দিলে বিল তৈরি থামবে', () => {
    let s = demoState();
    // পরের মাসের বিল, একজনের রিডিং আগের চেয়ে কম
    const [y, m] = currentMonth().split('-').map(Number);
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    const readings: Record<string, number> = {};
    s.occupancies.forEach((o) => {
      const unit = s.units.find((u) => u.id === o.unitId);
      readings[o.id] = (unit?.lastMeterReading ?? 0) + 50;
    });
    readings[s.occupancies[0].id] = 1; // ভুল রিডিং
    const result = generateBills(s, next, readings);
    expect(result.error).toBeTruthy();
    expect(result.created).toBe(0);
    s = result.state;
    expect(s.bills.some((b) => b.month === next)).toBe(false);
  });
});

describe('জমা ও রসিদ বাতিল', () => {
  it('রসিদ বাতিল করলে বাকি ফিরে আসে (acceptance 10)', () => {
    const s = demoState();
    const tenant = s.tenants.find((t) => balanceOfTenant(s, t.id).due > 0)!;
    const dueBefore = balanceOfTenant(s, tenant.id).due;
    const { state: s2, payment } = recordPayment(s, {
      tenantId: tenant.id, amount: 1000, method: 'ক্যাশ', date: `${currentMonth()}-10`,
    });
    expect(payment).toBeTruthy();
    expect(balanceOfTenant(s2, tenant.id).due).toBe(dueBefore - 1000);
    const s3 = voidPayment(s2, payment!.id, 'টেস্ট');
    expect(balanceOfTenant(s3, tenant.id).due).toBe(dueBefore);
  });
});

describe('ছাড়ার settlement', () => {
  it('অগ্রিম থেকে বাকি কেটে ফেরত, বাকি শোধ হয়ে যায়', () => {
    let s = demoState();
    const occ = s.occupancies.find((o) => balanceOfTenant(s, o.tenantId).due > 1000)!;
    // আগে বেশিরভাগ বাকি শোধ করে বাকি 1,000 রাখি
    const dueBefore = balanceOfTenant(s, occ.tenantId).due;
    s = recordPayment(s, {
      tenantId: occ.tenantId, amount: dueBefore - 1000, method: 'ক্যাশ', date: `${currentMonth()}-10`,
    }).state;
    const due = balanceOfTenant(s, occ.tenantId).due;
    expect(due).toBe(1000);
    const { state: s2, refund, stillOwed } = leaveTenant(s, {
      occupancyId: occ.id, endDate: `${currentMonth()}-15`, repair: 500, other: 0,
    });
    expect(refund).toBe(occ.advance - due - 500);
    expect(stillOwed).toBe(0);
    expect(balanceOfTenant(s2, occ.tenantId).due).toBe(0);
    expect(isUnitVacant(s2, occ.unitId)).toBe(true);
    // settlement-এর টাকা আয়ে (kind=payment) গোনা হয়নি
    const settlementPayments = s2.payments.filter((p) => p.kind === 'settlement-advance');
    expect(settlementPayments).toHaveLength(1);
  });
});
