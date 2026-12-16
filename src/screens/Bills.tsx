import { useMemo, useState } from 'react';
import type { ScreenProps } from '../lib/props';
import { balanceOfTenant, generateBills, tenantOf, unitOf } from '../lib/store';
import { billDue, billStatus, occupiedDays } from '../lib/engine';
import { currentMonth, monthLabel, shareOrCopy, taka } from '../lib/format';
import { Btn, Empty, Field, Input } from '../components/ui';

export default function Bills({ state, update, openPayment, toast, setSelectedTenantId, go }: ScreenProps) {
  const [month, setMonth] = useState(currentMonth());
  const [readings, setReadings] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const occupancies = state.occupancies.filter((o) => occupiedDays(month, o.startDate, o.endDate) > 0);
  const pending = occupancies.filter((o) => !state.bills.some((b) => b.occupancyId === o.id && b.month === month));
  const monthBills = state.bills.filter((b) => b.month === month)
    .sort((a, b) => billDue(b) - billDue(a));

  const dueList = useMemo(() => state.tenants
    .map((t) => ({ tenant: t, due: balanceOfTenant(state, t.id).due }))
    .filter((x) => x.due > 0)
    .sort((a, b) => b.due - a.due), [state]);

  const smsText = (tenantId: string, due: number): string => {
    const tenant = tenantOf(state, tenantId);
    const occ = state.occupancies.find((o) => o.tenantId === tenantId && !o.endDate);
    const unit = occ ? unitOf(state, occ.unitId) : undefined;
    const prop = occ ? state.properties.find((p) => p.id === occ.propertyId) : undefined;
    return `আসসালামু আলাইকুম ${tenant?.name}, ${prop?.name ?? ''} রুম ${unit?.name ?? ''}-এর ভাড়া বাবদ আপনার মোট বাকি ${taka(due)}। অনুগ্রহ করে ${state.settings.dueDay} তারিখের মধ্যে পরিশোধ করুন। ধন্যবাদ। — ${state.owner?.name ?? 'বাড়িওয়ালা'}`;
  };

  const doGenerate = () => {
    const numeric: Record<string, number> = {};
    for (const o of pending) {
      const v = readings[o.id];
      if (v !== undefined && v !== '') numeric[o.id] = Number(v);
    }
    if (state.settings.electricityMode === 'meter') {
      const missing = pending.filter((o) => numeric[o.id] === undefined);
      if (missing.length > 0) {
        setError('সবার বর্তমান মিটার রিডিং বসান। রিডিং ছাড়া কারেন্ট বিল হবে না।');
        setMessage(null);
        return;
      }
    }
    // generateBills-কে বর্তমান state দিয়ে চালিয়ে ফলাফল দেখাই, তারপর update
    const result = generateBills(state, month, numeric);
    if (result.error) {
      setError(result.error);
      setMessage(null);
      return;
    }
    update(() => result.state);
    setError(null);
    if (result.created === 0) {
      setMessage(`${monthLabel(month)}-এর বিল আগেই তৈরি করা আছে। ডুপ্লিকেট বিল হয়নি।`);
    } else {
      setMessage(`${monthLabel(month)}-এর ${result.created}টি বিল তৈরি হয়েছে${result.skipped > 0 ? `, ${result.skipped}টি আগেই ছিল` : ''}।`);
      setReadings({});
    }
  };

  return (
    <div className="px-4 py-5 max-w-3xl mx-auto w-full">
      <h1 className="text-2xl font-bold text-brand-900">বিল-বাকি</h1>

      <section className="bg-white border border-gray-200 rounded-3xl p-5 mt-4">
        <div className="flex items-end gap-3 flex-wrap">
          <div className="flex-1 min-w-[180px]">
            <Field label="বিলের মাস">
              <Input type="month" value={month} onChange={(e) => { setMonth(e.target.value); setError(null); setMessage(null); }} />
            </Field>
          </div>
          <Btn variant="accent" className="text-lg px-6" onClick={doGenerate}>
            {pending.length > 0 ? `${pending.length} জনের বিল তৈরি করুন` : 'বিল তৈরি করুন'}
          </Btn>
        </div>

        {state.settings.electricityMode === 'meter' && pending.length > 0 && (
          <div className="mt-4">
            <h2 className="font-bold text-gray-800 mb-2">মিটার রিডিং বসান</h2>
            <ul className="grid gap-2">
              {pending.map((o) => {
                const unit = unitOf(state, o.unitId);
                const tenant = tenantOf(state, o.tenantId);
                const val = readings[o.id] ?? '';
                const invalid = val !== '' && unit !== undefined && Number(val) < unit.lastMeterReading;
                return (
                  <li key={o.id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2 ${invalid ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'}`}>
                    <span className="flex-1 min-w-0">
                      <span className="font-bold block truncate">রুম {unit?.name} — {tenant?.name}</span>
                      <span className="text-sm text-gray-500">আগের রিডিং: {unit?.lastMeterReading}</span>
                      {invalid && <span className="block text-sm font-bold text-red-700">⚠️ বর্তমান রিডিং আগের চেয়ে কম!</span>}
                    </span>
                    <Input type="number" inputMode="numeric" placeholder="এখনকার রিডিং" className="w-36 shrink-0"
                      value={val} onChange={(e) => setReadings({ ...readings, [o.id]: e.target.value })} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {pending.length === 0 && occupancies.length > 0 && (
          <p className="mt-3 text-emerald-700 font-semibold">✓ {monthLabel(month)}-এর সবার বিল তৈরি আছে।</p>
        )}
        {occupancies.length === 0 && (
          <p className="mt-3 text-gray-500">এই মাসে কোনো ভাড়াটিয়া নেই। আগে ভাড়াটিয়া যোগ করুন।</p>
        )}
        {error && <p className="mt-3 bg-red-50 border border-red-300 text-red-800 rounded-2xl px-4 py-3 font-semibold">{error}</p>}
        {message && <p className="mt-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-2xl px-4 py-3 font-semibold">{message}</p>}
      </section>

      <section className="mt-6">
        <h2 className="font-bold text-lg text-brand-900 mb-1">বাকি তালিকা (বেশি বাকি আগে)</h2>
        <p className="text-sm text-gray-500 mb-3">SMS এখন কপি করে পাঠাতে হবে — SendX BD যোগ হলে সরাসরি যাবে।</p>
        {dueList.length === 0 ? <Empty text="কারো কাছে বাকি নেই। 🎉" /> : (
          <ul className="grid gap-2">
            {dueList.map(({ tenant, due }) => {
              const occ = state.occupancies.find((o) => o.tenantId === tenant.id && !o.endDate);
              const unit = occ ? unitOf(state, occ.unitId) : undefined;
              return (
                <li key={tenant.id} className="bg-white border border-gray-200 rounded-2xl px-4 py-3">
                  <div className="flex items-center gap-3">
                    <button className="flex-1 text-left min-h-[48px] cursor-pointer"
                      onClick={() => { setSelectedTenantId(tenant.id); go('tenants'); }}>
                      <span className="font-bold block">{tenant.name}{unit ? ` · রুম ${unit.name}` : ''}</span>
                      <span className="text-red-700 font-bold text-lg">{taka(due)} বাকি</span>
                    </button>
                    <a href={`tel:${tenant.phone}`} aria-label="কল করুন"
                      className="w-12 h-12 rounded-full bg-brand-50 flex items-center justify-center text-xl shrink-0">📞</a>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <Btn variant="ghost" onClick={async () => {
                      const r = await shareOrCopy(smsText(tenant.id, due));
                      toast(r === 'copied' ? 'SMS-এর লেখা কপি হয়েছে' : 'শেয়ার হয়েছে');
                    }}>💬 SMS লেখা</Btn>
                    <Btn onClick={() => openPayment(tenant.id)}>টাকা জমা</Btn>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="font-bold text-lg text-brand-900 mb-2">{monthLabel(month)}-এর বিল</h2>
        {monthBills.length === 0 ? <Empty text="এই মাসের বিল এখনো তৈরি হয়নি।" /> : (
          <ul className="grid gap-2">
            {monthBills.map((bill) => {
              const tenant = tenantOf(state, bill.tenantId);
              const unit = unitOf(state, bill.unitId);
              const st = billStatus(bill);
              const prevDue = state.bills
                .filter((b) => b.tenantId === bill.tenantId && b.month < bill.month)
                .reduce((a, b) => a + billDue(b), 0);
              return (
                <li key={bill.id} className="bg-white border border-gray-200 rounded-2xl px-4 py-3 flex items-center gap-3">
                  <span className="flex-1 min-w-0">
                    <span className="font-bold block truncate">{tenant?.name} · রুম {unit?.name}</span>
                    <span className="text-sm text-gray-600 block">
                      বিল {taka(bill.total)}{prevDue > 0 ? ` + আগের বাকি ${taka(prevDue)}` : ''} · জমা {taka(bill.paidAmount)}
                    </span>
                  </span>
                  <span className={`font-bold ${st === 'paid' ? 'text-emerald-700' : st === 'partial' ? 'text-amber-700' : 'text-red-700'}`}>
                    {st === 'paid' ? 'পরিশোধিত' : `${taka(billDue(bill))} বাকি`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
