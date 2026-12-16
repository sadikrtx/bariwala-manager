import { useMemo, useState } from 'react';
import type { AppState, PayMethod, Payment } from '../lib/types';
import { balanceOfTenant, recordPayment, tenantOf, unitOf } from '../lib/store';
import { dateLabel, monthLabel, shareOrCopy, taka, todayISO } from '../lib/format';
import { Btn, Field, Input, Modal, Select } from './ui';

const METHODS: PayMethod[] = ['ক্যাশ', 'bKash', 'Nagad', 'ব্যাংক'];

export function PaymentModal(props: {
  state: AppState;
  initialTenantId?: string;
  update: (fn: (s: AppState) => AppState) => void;
  onClose: () => void;
  onDone: (payment: Payment) => void;
}) {
  const { state } = props;
  const [tenantId, setTenantId] = useState(props.initialTenantId ?? state.tenants[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PayMethod>('ক্যাশ');
  const [date, setDate] = useState(todayISO());
  const [error, setError] = useState<string | null>(null);

  const balance = useMemo(
    () => (tenantId ? balanceOfTenant(state, tenantId) : { due: 0, credit: 0 }),
    [state, tenantId],
  );

  return (
    <Modal title="টাকা জমা নিন" onClose={props.onClose}>
      {state.tenants.length === 0 ? (
        <p className="text-gray-600 py-4">আগে ভাড়াটিয়া যোগ করুন।</p>
      ) : (
        <form className="grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const amt = Number(amount);
          if (!tenantId || !(amt > 0)) { setError('ভাড়াটিয়া বেছে টাকার পরিমাণ ঠিক করে লিখুন।'); return; }
          const result = recordPayment(state, { tenantId, amount: amt, method, date });
          if (result.error || !result.payment) { setError(result.error); return; }
          props.update(() => result.state);
          props.onDone(result.payment);
        }}>
          <Field label="ভাড়াটিয়া">
            <Select required value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
              {state.tenants.map((t) => {
                const occ = state.occupancies.find((o) => o.tenantId === t.id && !o.endDate);
                const unit = occ ? unitOf(state, occ.unitId) : undefined;
                const due = balanceOfTenant(state, t.id).due;
                return (
                  <option key={t.id} value={t.id}>
                    {t.name}{unit ? ` · রুম ${unit.name}` : ''} — বাকি {taka(due)}
                  </option>
                );
              })}
            </Select>
          </Field>
          <div className="bg-red-50 rounded-2xl px-4 py-3 flex justify-between items-center">
            <span className="font-semibold">মোট বাকি</span>
            <span className="text-2xl font-bold text-red-700">{taka(balance.due)}</span>
          </div>
          {balance.credit > 0 && (
            <p className="text-emerald-700 font-semibold">জমা ব্যালান্স আছে {taka(balance.credit)} — পরের বিলে কেটে যাবে।</p>
          )}
          <Field label="টাকার পরিমাণ (৳)">
            <Input type="number" inputMode="numeric" min={1} required autoFocus
              className="text-2xl font-bold min-h-[60px]" placeholder="0"
              value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          {balance.due > 0 && (
            <div className="flex gap-2">
              <Btn variant="ghost" className="flex-1" onClick={() => setAmount(String(balance.due))}>পুরো বাকি {taka(balance.due)}</Btn>
              <Btn variant="ghost" className="flex-1" onClick={() => setAmount(String(Math.round(balance.due / 2)))}>অর্ধেক</Btn>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="মাধ্যম">
              <Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
            </Field>
            <Field label="তারিখ">
              <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          <p className="text-sm text-gray-500">টাকা সবচেয়ে পুরনো বাকি থেকে আগে কাটবে। বেশি দিলে বাড়তিটা জমা ব্যালান্স হবে।</p>
          {error && <p className="bg-red-50 border border-red-300 text-red-800 rounded-2xl px-4 py-3 font-semibold">{error}</p>}
          <Btn type="submit" variant="accent" className="w-full text-lg min-h-[56px]">জমা নিন ও রসিদ দিন</Btn>
        </form>
      )}
    </Modal>
  );
}

export function ReceiptModal(props: {
  state: AppState;
  payment: Payment;
  onClose: () => void;
  toast: (msg: string) => void;
}) {
  const { state, payment } = props;
  const tenant = tenantOf(state, payment.tenantId);
  const occ = state.occupancies.find((o) => o.tenantId === payment.tenantId);
  const unit = occ ? unitOf(state, occ.unitId) : undefined;
  const prop = occ ? state.properties.find((p) => p.id === occ.propertyId) : undefined;
  const allocBills = payment.allocations
    .map((a) => ({ amount: a.amount, bill: state.bills.find((b) => b.id === a.billId) }))
    .filter((x) => x.bill);

  const receiptText = [
    `🧾 রসিদ ${payment.receiptNo}`,
    `${prop?.name ?? ''} · রুম ${unit?.name ?? ''}`,
    `ভাড়াটিয়া: ${tenant?.name ?? ''}`,
    ...allocBills.map((x) => `${monthLabel(x.bill!.month)} বিলে জমা: ${taka(x.amount)}`),
    `মোট জমা: ${taka(payment.amount)} (${payment.method})`,
    `তারিখ: ${dateLabel(payment.date)}`,
    payment.remainingDueAfter > 0
      ? `অবশিষ্ট বাকি: ${taka(payment.remainingDueAfter)}`
      : 'কোনো বাকি নেই। ধন্যবাদ!',
    payment.creditAfter > 0 ? `জমা ব্যালান্স: ${taka(payment.creditAfter)}` : '',
    `— ${state.owner?.name ?? 'বাড়িওয়ালা'}`,
  ].filter(Boolean).join('\n');

  return (
    <Modal title="রসিদ" onClose={props.onClose}>
      <div id="receipt-print" className="bg-white border-2 border-dashed border-gray-300 rounded-2xl p-5 shadow-sm">
        <div className="text-center border-b border-dashed border-gray-300 pb-3">
          <p className="text-2xl font-bold text-brand-900">{prop?.name ?? 'Bariwala Manager'}</p>
          <p className="text-gray-500 text-sm">{prop?.address}</p>
          <p className="font-bold mt-1">ভাড়া জমার রসিদ</p>
          <p className="text-sm text-gray-500">রসিদ নং: {payment.receiptNo} · {dateLabel(payment.date)}</p>
        </div>
        <div className="py-3 grid gap-1">
          <p className="flex justify-between"><span>ভাড়াটিয়া</span><strong>{tenant?.name}</strong></p>
          <p className="flex justify-between"><span>ইউনিট</span><strong>{unit?.name}</strong></p>
          {allocBills.map((x, i) => (
            <p key={i} className="flex justify-between">
              <span>{monthLabel(x.bill!.month)} বিলে জমা</span><strong>{taka(x.amount)}</strong>
            </p>
          ))}
          <p className="flex justify-between border-t border-dashed border-gray-300 mt-1 pt-2 text-xl font-bold text-brand-900">
            <span>মোট জমা ({payment.method})</span><span>{taka(payment.amount)}</span>
          </p>
          {payment.remainingDueAfter > 0 ? (
            <p className="flex justify-between font-bold text-red-700">
              <span>অবশিষ্ট বাকি</span><span>{taka(payment.remainingDueAfter)}</span>
            </p>
          ) : (
            <p className="text-center font-bold text-emerald-700 pt-1">কোনো বাকি নেই ✓</p>
          )}
          {payment.creditAfter > 0 && (
            <p className="flex justify-between font-bold text-emerald-700">
              <span>জমা ব্যালান্স (পরের বিলে কাটবে)</span><span>{taka(payment.creditAfter)}</span>
            </p>
          )}
          {payment.voided && <p className="text-center font-bold text-red-600 pt-1">— বাতিল রসিদ —</p>}
        </div>
        <p className="text-center text-sm text-gray-500 border-t border-dashed border-gray-300 pt-3">
          {state.owner?.name} · {state.owner?.phone}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 mt-4">
        <Btn variant="accent" onClick={async () => {
          const r = await shareOrCopy(receiptText);
          props.toast(r === 'copied' ? 'রসিদের লেখা কপি হয়েছে' : 'রসিদ শেয়ার হয়েছে');
        }}>শেয়ার / কপি</Btn>
        <Btn variant="outline" onClick={() => window.print()}>🖨️ প্রিন্ট</Btn>
      </div>
      <Btn className="w-full mt-2" onClick={props.onClose}>ঠিক আছে</Btn>
    </Modal>
  );
}
