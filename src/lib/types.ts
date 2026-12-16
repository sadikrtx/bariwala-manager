export type UnitType = 'flat' | 'room' | 'seat';
export type PayMethod = 'ক্যাশ' | 'bKash' | 'Nagad' | 'ব্যাংক' | 'অগ্রিম থেকে';

export interface Owner { name: string; phone: string }
export interface Property { id: string; name: string; address: string }
export interface Unit {
  id: string; propertyId: string; name: string; type: UnitType;
  rent: number; floor: number; lastMeterReading: number;
}
export interface Tenant { id: string; name: string; phone: string; nid: string; emergency: string }
export interface Settlement {
  date: string; advance: number; due: number; repair: number; other: number;
  refund: number; stillOwed: number;
}
export interface Occupancy {
  id: string; tenantId: string; unitId: string; propertyId: string;
  startDate: string; endDate: string | null;
  rentSnapshot: number; advance: number; settlement: Settlement | null;
}
export interface BillLine { label: string; amount: number; kind: 'rent' | 'electricity' | 'charge' | 'latefee' }
export interface Bill {
  id: string; occupancyId: string; tenantId: string; unitId: string; propertyId: string;
  month: string; // YYYY-MM
  lines: BillLine[]; total: number; paidAmount: number;
  meterPrev: number | null; meterCurr: number | null; meterUnits: number | null;
  createdAt: string;
}
export interface Allocation { billId: string; amount: number }
export interface Payment {
  id: string; tenantId: string; amount: number; method: PayMethod; date: string;
  receiptNo: string; allocations: Allocation[];
  remainingDueAfter: number; creditAfter: number;
  kind: 'payment' | 'settlement-advance';
  voided: boolean; voidReason: string;
}
export interface Expense { id: string; date: string; label: string; amount: number; propertyId: string }
export interface Notice { id: string; title: string; body: string; date: string }
export interface ChargeDef { key: string; label: string; amount: number; enabled: boolean; prorate: boolean }
export interface Settings {
  dueDay: number;
  lateFeeEnabled: boolean; lateFeeAmount: number;
  charges: ChargeDef[];
  electricityMode: 'meter' | 'fixed';
  electricityRate: number; electricityFixed: number;
}
export interface AppState {
  owner: Owner | null;
  properties: Property[]; units: Unit[]; tenants: Tenant[];
  occupancies: Occupancy[]; bills: Bill[]; payments: Payment[];
  expenses: Expense[]; notices: Notice[];
  settings: Settings;
  receiptSeq: Record<string, number>;
  audit: { id: string; date: string; text: string }[];
}
