import type {
  AppState, Bill, Occupancy, PayMethod, Payment, Settings, Tenant, Unit, UnitType,
} from './types';
import { allocatePayment, computeBill, defaultCharges, nextReceiptNo, occupiedDays, settlementCalc, tenantBalance } from './engine';
import { currentMonth, todayISO, uid } from './format';

const STORAGE_KEY = 'bariwala-manager-v1';

export const defaultSettings = (): Settings => ({
  dueDay: 10,
  lateFeeEnabled: false,
  lateFeeAmount: 200,
  charges: defaultCharges(),
  electricityMode: 'meter',
  electricityRate: 12,
  electricityFixed: 800,
});

export const emptyState = (): AppState => ({
  owner: null, properties: [], units: [], tenants: [], occupancies: [],
  bills: [], payments: [], expenses: [], notices: [],
  settings: defaultSettings(), receiptSeq: {}, audit: [],
});

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as AppState;
    return { ...emptyState(), ...parsed, settings: { ...defaultSettings(), ...parsed.settings } };
  } catch {
    return emptyState();
  }
}

export function saveState(state: AppState): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full */ }
}

const audit = (state: AppState, text: string): AppState['audit'] =>
  [{ id: uid(), date: todayISO(), text }, ...state.audit].slice(0, 200);

// ---------- selectors ----------
export const activeOccupancyOfUnit = (s: AppState, unitId: string): Occupancy | undefined =>
  s.occupancies.find((o) => o.unitId === unitId && !o.endDate);

export const tenantOf = (s: AppState, tenantId: string): Tenant | undefined =>
  s.tenants.find((t) => t.id === tenantId);

export const unitOf = (s: AppState, unitId: string): Unit | undefined =>
  s.units.find((u) => u.id === unitId);

export const billsOfTenant = (s: AppState, tenantId: string): Bill[] =>
  s.bills.filter((b) => b.tenantId === tenantId).sort((a, b) => a.month.localeCompare(b.month));

export const balanceOfTenant = (s: AppState, tenantId: string) =>
  tenantBalance(billsOfTenant(s, tenantId), s.payments.filter((p) => p.tenantId === tenantId));

export const isUnitVacant = (s: AppState, unitId: string): boolean => !activeOccupancyOfUnit(s, unitId);

// ---------- actions ----------
export function addProperty(s: AppState, name: string, address: string): AppState {
  return { ...s, properties: [...s.properties, { id: uid(), name, address }], audit: audit(s, `বাসা যোগ: ${name}`) };
}

export function addUnitsBulk(s: AppState, args: {
  propertyId: string; floors: number; perFloor: number; type: UnitType; rent: number; startFloor: number;
}): AppState {
  const newUnits: Unit[] = [];
  for (let f = 0; f < args.floors; f++) {
    const floor = args.startFloor + f;
    for (let r = 1; r <= args.perFloor; r++) {
      const name = String(floor * 100 + r);
      if (s.units.some((u) => u.propertyId === args.propertyId && u.name === name)) continue;
      newUnits.push({
        id: uid() + f + '-' + r, propertyId: args.propertyId, name,
        type: args.type, rent: args.rent, floor, lastMeterReading: 0,
      });
    }
  }
  return { ...s, units: [...s.units, ...newUnits], audit: audit(s, `${newUnits.length}টি ইউনিট যোগ`) };
}

export function updateUnit(s: AppState, unitId: string, patch: Partial<Unit>): AppState {
  return { ...s, units: s.units.map((u) => (u.id === unitId ? { ...u, ...patch } : u)) };
}

export function addTenant(s: AppState, args: {
  name: string; phone: string; nid: string; emergency: string;
  unitId: string; startDate: string; advance: number; meterStart: number;
}): AppState {
  const unit = unitOf(s, args.unitId);
  if (!unit) return s;
  const tenant: Tenant = { id: uid(), name: args.name, phone: args.phone, nid: args.nid, emergency: args.emergency };
  const occupancy: Occupancy = {
    id: uid() + 'o', tenantId: tenant.id, unitId: unit.id, propertyId: unit.propertyId,
    startDate: args.startDate, endDate: null, rentSnapshot: unit.rent,
    advance: args.advance, settlement: null,
  };
  return {
    ...s,
    tenants: [...s.tenants, tenant],
    occupancies: [...s.occupancies, occupancy],
    units: s.units.map((u) => (u.id === unit.id ? { ...u, lastMeterReading: args.meterStart } : u)),
    audit: audit(s, `ভাড়াটিয়া যোগ: ${args.name} (${unit.name})`),
  };
}

export interface GenerateResult { state: AppState; created: number; skipped: number; error: string | null }

export function generateBills(s: AppState, month: string, readings: Record<string, number>): GenerateResult {
  const occupancies = s.occupancies.filter((o) => occupiedDays(month, o.startDate, o.endDate) > 0);
  // আগে সব রিডিং যাচাই — একটা ভুল থাকলে পুরোটা থামবে
  if (s.settings.electricityMode === 'meter') {
    for (const o of occupancies) {
      if (s.bills.some((b) => b.occupancyId === o.id && b.month === month)) continue;
      const unit = unitOf(s, o.unitId);
      const curr = readings[o.id];
      if (unit && curr !== undefined && curr < unit.lastMeterReading) {
        const t = tenantOf(s, o.tenantId);
        return {
          state: s, created: 0, skipped: 0,
          error: `${unit.name} নম্বর ইউনিটে (${t?.name ?? ''}) বর্তমান রিডিং ${curr} আগের রিডিং ${unit.lastMeterReading}-এর চেয়ে কম। ঠিক করে আবার চেষ্টা করুন।`,
        };
      }
    }
  }

  const today = todayISO();
  const dueDate = `${month}-${String(s.settings.dueDay).padStart(2, '0')}`;
  const includeLateFee = today > dueDate;

  let bills = [...s.bills];
  let units = [...s.units];
  let payments = [...s.payments];
  let created = 0;
  let skipped = 0;

  for (const o of occupancies) {
    if (bills.some((b) => b.occupancyId === o.id && b.month === month)) { skipped++; continue; }
    const unit = units.find((u) => u.id === o.unitId);
    if (!unit) continue;
    const meterCurr = s.settings.electricityMode === 'meter' ? (readings[o.id] ?? null) : null;
    const computed = computeBill({
      month, rent: o.rentSnapshot, startDate: o.startDate, endDate: o.endDate,
      settings: s.settings,
      meterPrev: meterCurr !== null ? unit.lastMeterReading : null,
      meterCurr, includeLateFee,
    });
    const bill: Bill = {
      id: uid() + created, occupancyId: o.id, tenantId: o.tenantId, unitId: o.unitId,
      propertyId: o.propertyId, month, lines: computed.lines, total: computed.total,
      paidAmount: 0,
      meterPrev: meterCurr !== null ? unit.lastMeterReading : null,
      meterCurr, meterUnits: computed.meterUnits,
      createdAt: new Date().toISOString(),
    };
    bills.push(bill);
    created++;
    if (meterCurr !== null) {
      units = units.map((u) => (u.id === unit.id ? { ...u, lastMeterReading: meterCurr } : u));
    }
    // আগের জমা ব্যালান্স (credit) থাকলে নতুন বিলে অটো কাটবে
    const tenantPayments = payments.filter((p) => p.tenantId === o.tenantId && !p.voided);
    const allocatedTotal = tenantPayments.reduce((a, p) => a + p.allocations.reduce((x, y) => x + y.amount, 0), 0);
    let creditLeft = tenantPayments.reduce((a, p) => a + p.amount, 0) - allocatedTotal;
    if (creditLeft > 0) {
      const apply = Math.min(creditLeft, bill.total);
      let toApply = apply;
      payments = payments.map((p) => {
        if (p.tenantId !== o.tenantId || p.voided || toApply <= 0) return p;
        const pAllocated = p.allocations.reduce((x, y) => x + y.amount, 0);
        const pFree = p.amount - pAllocated;
        if (pFree <= 0) return p;
        const take = Math.min(pFree, toApply);
        toApply -= take;
        return { ...p, allocations: [...p.allocations, { billId: bill.id, amount: take }] };
      });
      bills = bills.map((b) => (b.id === bill.id ? { ...b, paidAmount: apply } : b));
      creditLeft -= apply;
    }
  }

  const next: AppState = {
    ...s, bills, units, payments,
    audit: created > 0 ? audit(s, `${month} মাসের ${created}টি বিল তৈরি`) : s.audit,
  };
  return { state: next, created, skipped, error: null };
}

export interface PaymentResult { state: AppState; payment: Payment | null; error: string | null }

export function recordPayment(s: AppState, args: {
  tenantId: string; amount: number; method: PayMethod; date: string;
}): PaymentResult {
  if (args.amount <= 0) return { state: s, payment: null, error: 'টাকার পরিমাণ ঠিক করে লিখুন।' };
  const bills = billsOfTenant(s, args.tenantId);
  const result = allocatePayment(bills, args.amount);
  const year = Number(args.date.slice(0, 4));
  const { receiptNo, seq } = nextReceiptNo(s.receiptSeq, year);
  const payment: Payment = {
    id: uid(), tenantId: args.tenantId, amount: args.amount, method: args.method,
    date: args.date, receiptNo, allocations: result.allocations,
    remainingDueAfter: result.remainingDue, creditAfter: result.credit,
    kind: 'payment', voided: false, voidReason: '',
  };
  const allocMap = new Map(result.allocations.map((a) => [a.billId, a.amount]));
  const next: AppState = {
    ...s,
    payments: [...s.payments, payment],
    bills: s.bills.map((b) => (allocMap.has(b.id) ? { ...b, paidAmount: b.paidAmount + (allocMap.get(b.id) ?? 0) } : b)),
    receiptSeq: seq,
    audit: audit(s, `জমা ${args.amount} টাকা, রসিদ ${receiptNo}`),
  };
  return { state: next, payment, error: null };
}

export function voidPayment(s: AppState, paymentId: string, reason: string): AppState {
  const payment = s.payments.find((p) => p.id === paymentId);
  if (!payment || payment.voided) return s;
  const allocMap = new Map(payment.allocations.map((a) => [a.billId, a.amount]));
  return {
    ...s,
    payments: s.payments.map((p) => (p.id === paymentId ? { ...p, voided: true, voidReason: reason } : p)),
    bills: s.bills.map((b) => (allocMap.has(b.id)
      ? { ...b, paidAmount: Math.max(0, b.paidAmount - (allocMap.get(b.id) ?? 0)) } : b)),
    audit: audit(s, `রসিদ ${payment.receiptNo} বাতিল: ${reason}`),
  };
}

export function leaveTenant(s: AppState, args: {
  occupancyId: string; endDate: string; repair: number; other: number;
}): { state: AppState; refund: number; stillOwed: number } {
  const occ = s.occupancies.find((o) => o.id === args.occupancyId);
  if (!occ) return { state: s, refund: 0, stillOwed: 0 };
  const due = balanceOfTenant(s, occ.tenantId).due;
  const { refund, stillOwed } = settlementCalc(occ.advance, due, args.repair, args.other);
  // অগ্রিম থেকে বাকি শোধের অংশ — আয়ে গোনা হবে না (kind: settlement-advance)
  const appliedToDue = Math.min(due, Math.max(0, occ.advance - args.repair - args.other));
  let next = s;
  if (appliedToDue > 0) {
    const bills = billsOfTenant(s, occ.tenantId);
    const result = allocatePayment(bills, appliedToDue);
    const year = Number(args.endDate.slice(0, 4));
    const { receiptNo, seq } = nextReceiptNo(s.receiptSeq, year);
    const payment: Payment = {
      id: uid(), tenantId: occ.tenantId, amount: appliedToDue, method: 'অগ্রিম থেকে',
      date: args.endDate, receiptNo, allocations: result.allocations,
      remainingDueAfter: result.remainingDue, creditAfter: 0,
      kind: 'settlement-advance', voided: false, voidReason: '',
    };
    const allocMap = new Map(result.allocations.map((a) => [a.billId, a.amount]));
    next = {
      ...s,
      payments: [...s.payments, payment],
      bills: s.bills.map((b) => (allocMap.has(b.id) ? { ...b, paidAmount: b.paidAmount + (allocMap.get(b.id) ?? 0) } : b)),
      receiptSeq: seq,
    };
  }
  const tenant = tenantOf(s, occ.tenantId);
  next = {
    ...next,
    occupancies: next.occupancies.map((o) => (o.id === occ.id
      ? { ...o, endDate: args.endDate, settlement: { date: args.endDate, advance: occ.advance, due, repair: args.repair, other: args.other, refund, stillOwed } }
      : o)),
    audit: audit(next, `${tenant?.name ?? ''} ছেড়েছেন, ফেরত ${refund} টাকা`),
  };
  return { state: next, refund, stillOwed };
}

export function addExpense(s: AppState, label: string, amount: number, date: string, propertyId: string): AppState {
  return { ...s, expenses: [{ id: uid(), label, amount, date, propertyId }, ...s.expenses] };
}

export function deleteExpense(s: AppState, id: string): AppState {
  return { ...s, expenses: s.expenses.filter((e) => e.id !== id) };
}

export function addNotice(s: AppState, title: string, body: string): AppState {
  return { ...s, notices: [{ id: uid(), title, body, date: todayISO() }, ...s.notices] };
}

export function updateSettings(s: AppState, settings: Settings): AppState {
  return { ...s, settings };
}

// ---------- demo data ----------
function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function demoState(): AppState {
  const month = currentMonth();
  const prevMonth = shiftMonth(month, -1);
  let s = emptyState();
  s = {
    ...s,
    owner: { name: 'ডেমো মালিক', phone: '01XXXXXXXXX' },
    settings: {
      ...defaultSettings(),
      charges: defaultCharges().map((c) =>
        c.key === 'gas' ? { ...c, enabled: true, amount: 500 } :
        c.key === 'moyla' ? { ...c, enabled: true, amount: 100 } :
        c.key === 'water' ? { ...c, enabled: true, amount: 200 } : c),
    },
  };
  s = addProperty(s, 'সাদিক ভিলা (ডেমো)', 'গাজীপুর');
  const propertyId = s.properties[0].id;
  s = addUnitsBulk(s, { propertyId, floors: 2, perFloor: 3, type: 'room', rent: 6000, startFloor: 1 });
  // ভাড়া আলাদা আলাদা
  const rents = [6000, 6500, 5500, 7000, 6000, 5000];
  s = { ...s, units: s.units.map((u, i) => ({ ...u, rent: rents[i] ?? 6000, lastMeterReading: 1000 + i * 137 })) };

  const start = `${shiftMonth(month, -3)}-01`;
  const tenantData = [
    { name: 'রহিম উদ্দিন', phone: '01711111111', advance: 10000 },
    { name: 'করিম হোসেন', phone: '01822222222', advance: 8000 },
    { name: 'সুমন মিয়া', phone: '01933333333', advance: 6000 },
    { name: 'আলমগীর হোসেন', phone: '01644444444', advance: 12000 },
    { name: 'নাসির উদ্দিন', phone: '01555555555', advance: 5000 },
  ];
  tenantData.forEach((t, i) => {
    s = addTenant(s, {
      name: t.name, phone: t.phone, nid: '', emergency: '',
      unitId: s.units[i].id, startDate: start, advance: t.advance,
      meterStart: s.units[i].lastMeterReading,
    });
  });
  // ৬ নম্বর ইউনিট (206) খালি থাকবে

  // আগের মাসের বিল + এই মাসের বিল
  const readingsPrev: Record<string, number> = {};
  s.occupancies.forEach((o) => {
    const unit = unitOf(s, o.unitId);
    readingsPrev[o.id] = (unit?.lastMeterReading ?? 0) + 95;
  });
  s = generateBills(s, prevMonth, readingsPrev).state;
  const readingsCurr: Record<string, number> = {};
  s.occupancies.forEach((o, i) => {
    const unit = unitOf(s, o.unitId);
    readingsCurr[o.id] = (unit?.lastMeterReading ?? 0) + 80 + i * 15;
  });
  s = generateBills(s, month, readingsCurr).state;

  // জমা: কেউ পুরো, কেউ আংশিক, কেউ দেয়নি
  const pay = (idx: number, amount: number, method: PayMethod, day: number) => {
    const tenantId = s.tenants[idx].id;
    s = recordPayment(s, { tenantId, amount, method, date: `${month}-${String(day).padStart(2, '0')}` }).state;
  };
  const dueOf = (idx: number) => balanceOfTenant(s, s.tenants[idx].id).due;
  pay(0, dueOf(0), 'bKash', 5);            // পুরো পরিশোধ
  pay(1, Math.round(dueOf(1) / 2), 'ক্যাশ', 6); // আংশিক
  // ২ নম্বর ভাড়াটিয়া কিছুই দেয়নি — বাকি
  pay(3, dueOf(3), 'Nagad', 4);            // পুরো পরিশোধ
  pay(4, 2000, 'ক্যাশ', 7);                 // অল্প জমা, বেশি বাকি

  s = addExpense(s, 'পানির পাম্প মেরামত', 1500, `${month}-03`, propertyId);
  s = addExpense(s, 'কেয়ারটেকার বেতন', 8000, `${month}-01`, propertyId);
  s = addNotice(s, 'পানি বন্ধ থাকবে', 'আগামী শুক্রবার সকাল ৯টা থেকে দুপুর ১টা পর্যন্ত পানি বন্ধ থাকবে।');
  return s;
}
