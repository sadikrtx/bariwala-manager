import { useMemo, useState } from 'react';
import type { ScreenProps } from '../lib/props';
import { addTenant, balanceOfTenant, billsOfTenant, isUnitVacant, leaveTenant, tenantOf, unitOf, voidPayment } from '../lib/store';
import { billDue, billStatus, settlementCalc } from '../lib/engine';
import { dateLabel, monthLabel, shareOrCopy, taka, todayISO } from '../lib/format';
import { Btn, Empty, Field, Input, Modal, Select } from '../components/ui';

export default function Tenants({ state, update, openPayment, openReceipt, toast, selectedTenantId, setSelectedTenantId }: ScreenProps) {
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nid, setNid] = useState('');
  const [emergency, setEmergency] = useState('');
  const [unitId, setUnitId] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [advance, setAdvance] = useState(0);
  const [meterStart, setMeterStart] = useState(0);
  const [showLeave, setShowLeave] = useState(false);
  const [endDate, setEndDate] = useState(todayISO());
  const [repair, setRepair] = useState(0);
  const [other, setOther] = useState(0);
  const [expandedBill, setExpandedBill] = useState<string | null>(null);

  const vacantUnits = state.units.filter((u) => isUnitVacant(state, u.id));
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.tenants
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.phone.includes(q))
      .map((t) => ({ tenant: t, balance: balanceOfTenant(state, t.id) }))
      .sort((a, b) => b.balance.due - a.balance.due);
  }, [state, query]);

  const selected = selectedTenantId ? tenantOf(state, selectedTenantId) : undefined;

  if (selected) {
    const balance = balanceOfTenant(state, selected.id);
    const occupancies = state.occupancies.filter((o) => o.tenantId === selected.id);
    const activeOcc = occupancies.find((o) => !o.endDate);
    const bills = billsOfTenant(state, selected.id).reverse();
    const payments = state.payments.filter((p) => p.tenantId === selected.id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.receiptNo.localeCompare(a.receiptNo));
    const settle = activeOcc ? settlementCalc(activeOcc.advance, balance.due, repair, other) : null;

    return (
      <div className="px-4 py-5 max-w-3xl mx-auto w-full">
        <button className="text-brand-700 font-semibold min-h-[48px] cursor-pointer" onClick={() => setSelectedTenantId(null)}>← সব ভাড়াটিয়া</button>
        <section className="bg-white border border-gray-200 rounded-3xl p-5 mt-1">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold text-brand-900">{selected.name}</h1>
              <p className="text-gray-600">{selected.phone}
                {occupancies.map((o) => {
                  const u = unitOf(state, o.unitId);
                  return <span key={o.id}> · রুম {u?.name}{o.endDate ? ' (ছেড়েছেন)' : ''}</span>;
                })}
              </p>
              {activeOcc && <p className="text-gray-600">উঠেছেন {dateLabel(activeOcc.startDate)} · অগ্রিম {taka(activeOcc.advance)}</p>}
            </div>
            <a href={`tel:${selected.phone}`} className="w-12 h-12 rounded-full bg-brand-50 flex items-center justify-center text-xl" aria-label="কল করুন">📞</a>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-4 text-center">
            <div className="bg-red-50 rounded-2xl py-4">
              <p className="text-sm text-gray-600 font-medium">মোট বাকি</p>
              <p className="text-3xl font-bold text-red-700">{taka(balance.due)}</p>
            </div>
            <div className="bg-emerald-50 rounded-2xl py-4">
              <p className="text-sm text-gray-600 font-medium">জমা ব্যালান্স</p>
              <p className="text-3xl font-bold text-emerald-700">{taka(balance.credit)}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            <Btn variant="accent" onClick={() => openPayment(selected.id)}>টাকা জমা নিন</Btn>
            {activeOcc
              ? <Btn variant="outline" onClick={() => setShowLeave(true)}>ছাড়ার হিসাব</Btn>
              : <Btn variant="ghost" onClick={async () => {
                  const text = `${selected.name} — মোট বাকি ${taka(balance.due)}`;
                  toast((await shareOrCopy(text)) === 'copied' ? 'কপি হয়েছে' : 'শেয়ার হয়েছে');
                }}>হিসাব শেয়ার</Btn>}
          </div>
        </section>

        <h2 className="font-bold text-lg text-brand-900 mt-6 mb-2">মাসের বিল</h2>
        {bills.length === 0 ? <Empty text="এখনো কোনো বিল তৈরি হয়নি।" /> : (
          <ul className="grid gap-2">
            {bills.map((bill) => {
              const st = billStatus(bill);
              const unit = unitOf(state, bill.unitId);
              return (
                <li key={bill.id} className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
                  <button className="w-full text-left px-4 py-3 min-h-[56px] cursor-pointer flex items-center gap-3"
                    onClick={() => setExpandedBill(expandedBill === bill.id ? null : bill.id)}>
                    <span className="flex-1">
                      <span className="font-bold">{monthLabel(bill.month)}</span>
                      <span className="text-gray-500"> · রুম {unit?.name}</span>
                      <span className="block text-sm text-gray-600">বিল {taka(bill.total)} · জমা {taka(bill.paidAmount)}</span>
                    </span>
                    <span className={`font-bold ${st === 'paid' ? 'text-emerald-700' : st === 'partial' ? 'text-amber-700' : 'text-red-700'}`}>
                      {st === 'paid' ? 'পরিশোধিত' : `${taka(billDue(bill))} বাকি`}
                    </span>
                  </button>
                  {expandedBill === bill.id && (
                    <div className="px-4 pb-4 border-t border-gray-100 pt-3">
                      {bill.lines.map((l, i) => (
                        <p key={i} className="flex justify-between py-1"><span>{l.label}</span><strong>{taka(l.amount)}</strong></p>
                      ))}
                      <p className="flex justify-between py-1 border-t border-dashed border-gray-300 mt-1 pt-2 font-bold">
                        <span>মোট বিল</span><span>{taka(bill.total)}</span>
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <h2 className="font-bold text-lg text-brand-900 mt-6 mb-2">জমা ও রসিদ</h2>
        {payments.length === 0 ? <Empty text="এখনো কোনো জমা নেই।" /> : (
          <ul className="grid gap-2">
            {payments.map((p) => (
              <li key={p.id} className={`bg-white border rounded-2xl px-4 py-3 flex items-center gap-3 ${p.voided ? 'border-gray-200 opacity-60' : 'border-gray-200'}`}>
                <button className="flex-1 text-left min-h-[48px] cursor-pointer" onClick={() => openReceipt(p)}>
                  <span className="font-bold">{taka(p.amount)}</span>
                  <span className="text-gray-500"> · {p.method} · {dateLabel(p.date)}</span>
                  <span className="block text-sm text-gray-500">রসিদ {p.receiptNo}{p.voided ? ` · বাতিল (${p.voidReason})` : ''}</span>
                </button>
                {!p.voided && p.kind === 'payment' && (
                  <button className="text-red-600 font-semibold min-h-[48px] px-2 cursor-pointer"
                    onClick={() => {
                      if (window.confirm(`রসিদ ${p.receiptNo} বাতিল করলে ${taka(p.amount)} বাকি আবার ফিরে আসবে। বাতিল করবেন?`)) {
                        update((s) => voidPayment(s, p.id, 'ভুল এন্ট্রি'));
                        toast('রসিদ বাতিল হয়েছে, বাকি ফিরে এসেছে');
                      }
                    }}>বাতিল</button>
                )}
              </li>
            ))}
          </ul>
        )}

        {occupancies.filter((o) => o.settlement).map((o) => (
          <section key={o.id} className="mt-6 bg-amber-50 border border-amber-200 rounded-3xl p-5">
            <h2 className="font-bold text-lg">ছাড়ার হিসাব — রুম {unitOf(state, o.unitId)?.name}</h2>
            <div className="mt-2 grid gap-1">
              <p className="flex justify-between"><span>অগ্রিম ছিল</span><strong>{taka(o.settlement!.advance)}</strong></p>
              <p className="flex justify-between"><span>বাকি কাটা</span><strong>− {taka(o.settlement!.due)}</strong></p>
              <p className="flex justify-between"><span>মেরামত/ক্ষতি</span><strong>− {taka(o.settlement!.repair)}</strong></p>
              <p className="flex justify-between"><span>অন্যান্য</span><strong>− {taka(o.settlement!.other)}</strong></p>
              <p className="flex justify-between border-t border-amber-300 mt-1 pt-2 text-lg font-bold">
                <span>ফেরত দেওয়া হয়েছে</span><span>{taka(o.settlement!.refund)}</span>
              </p>
              {o.settlement!.stillOwed > 0 && (
                <p className="flex justify-between text-red-700 font-bold"><span>এখনো পাওনা</span><span>{taka(o.settlement!.stillOwed)}</span></p>
              )}
            </div>
          </section>
        ))}

        {showLeave && activeOcc && settle && (
          <Modal title="ছাড়ার হিসাব (অগ্রিম ফেরত)" onClose={() => setShowLeave(false)}>
            <form className="grid gap-4" onSubmit={(e) => {
              e.preventDefault();
              update((s) => leaveTenant(s, { occupancyId: activeOcc.id, endDate, repair, other }).state);
              setShowLeave(false);
              toast(`হিসাব শেষ। ফেরত ${taka(settle.refund)}`);
            }}>
              <Field label="শেষ থাকার দিন"><Input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="মেরামত/ক্ষতি (৳)"><Input type="number" min={0} value={repair} onChange={(e) => setRepair(Number(e.target.value))} /></Field>
                <Field label="অন্যান্য কাটা (৳)"><Input type="number" min={0} value={other} onChange={(e) => setOther(Number(e.target.value))} /></Field>
              </div>
              <div className="bg-brand-50 rounded-2xl p-4 grid gap-1">
                <p className="flex justify-between"><span>অগ্রিম</span><strong>{taka(activeOcc.advance)}</strong></p>
                <p className="flex justify-between"><span>মোট বাকি</span><strong>− {taka(balance.due)}</strong></p>
                <p className="flex justify-between"><span>মেরামত/ক্ষতি</span><strong>− {taka(repair)}</strong></p>
                <p className="flex justify-between"><span>অন্যান্য</span><strong>− {taka(other)}</strong></p>
                <p className="flex justify-between border-t border-brand-100 mt-1 pt-2 text-xl font-bold text-brand-900">
                  <span>ফেরত পাবেন</span><span>{taka(settle.refund)}</span>
                </p>
                {settle.stillOwed > 0 && (
                  <p className="flex justify-between text-red-700 font-bold"><span>আরও পাওনা থাকবে</span><span>{taka(settle.stillOwed)}</span></p>
                )}
              </div>
              <Btn type="submit" variant="accent" className="w-full text-lg">হিসাব চূড়ান্ত করুন</Btn>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div className="px-4 py-5 max-w-3xl mx-auto w-full">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold text-brand-900">ভাড়াটিয়া</h1>
        <Btn variant="accent" onClick={() => { setUnitId(vacantUnits[0]?.id ?? ''); setShowAdd(true); }}>＋ নতুন ভাড়াটিয়া</Btn>
      </div>
      <Input className="mt-4" placeholder="নাম বা মোবাইল নম্বর দিয়ে খুঁজুন" value={query} onChange={(e) => setQuery(e.target.value)} />
      {filtered.length === 0 ? (
        <Empty text={state.tenants.length === 0 ? 'এখনো কোনো ভাড়াটিয়া নেই।' : 'খুঁজে পাওয়া যায়নি।'} />
      ) : (
        <ul className="grid gap-2 mt-4">
          {filtered.map(({ tenant, balance }) => {
            const occ = state.occupancies.find((o) => o.tenantId === tenant.id && !o.endDate);
            const unit = occ ? unitOf(state, occ.unitId) : undefined;
            return (
              <li key={tenant.id}>
                <button className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 flex items-center gap-3 text-left min-h-[64px] cursor-pointer active:scale-[0.99]"
                  onClick={() => setSelectedTenantId(tenant.id)}>
                  <span className="w-12 h-12 rounded-full bg-brand-700 text-white flex items-center justify-center text-xl font-bold shrink-0">
                    {tenant.name.trim().charAt(0)}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="font-bold block truncate">{tenant.name}</span>
                    <span className="text-gray-500 text-sm block">{unit ? `রুম ${unit.name} · ` : 'ছেড়েছেন · '}{tenant.phone}</span>
                  </span>
                  {balance.due > 0
                    ? <span className="font-bold text-red-700">{taka(balance.due)} বাকি</span>
                    : balance.credit > 0
                      ? <span className="font-bold text-emerald-700">{taka(balance.credit)} জমা</span>
                      : <span className="font-bold text-emerald-700">পরিশোধিত</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {showAdd && (
        <Modal title="নতুন ভাড়াটিয়া" onClose={() => setShowAdd(false)}>
          {vacantUnits.length === 0 ? (
            <Empty text="খালি কোনো ইউনিট নেই। আগে বাসা-রুম ট্যাব থেকে রুম যোগ করুন।" />
          ) : (
            <form className="grid gap-4" onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || !unitId) return;
              update((s) => addTenant(s, { name: name.trim(), phone: phone.trim(), nid, emergency, unitId, startDate, advance, meterStart }));
              setShowAdd(false); setName(''); setPhone(''); setNid(''); setEmergency(''); setAdvance(0); setMeterStart(0);
              toast('ভাড়াটিয়া যোগ হয়েছে');
            }}>
              <Field label="নাম"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label="মোবাইল নম্বর"><Input required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" /></Field>
              <Field label="কোন ইউনিটে উঠবেন">
                <Select required value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                  {vacantUnits.map((u) => {
                    const prop = state.properties.find((p) => p.id === u.propertyId);
                    return <option key={u.id} value={u.id}>{prop?.name} — {u.name} (ভাড়া {taka(u.rent)})</option>;
                  })}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="ওঠার তারিখ"><Input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
                <Field label="অগ্রিম (৳)"><Input type="number" min={0} value={advance} onChange={(e) => setAdvance(Number(e.target.value))} /></Field>
              </div>
              <Field label="ওঠার দিনের মিটার রিডিং"><Input type="number" min={0} value={meterStart} onChange={(e) => setMeterStart(Number(e.target.value))} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="NID (ঐচ্ছিক)"><Input value={nid} onChange={(e) => setNid(e.target.value)} /></Field>
                <Field label="জরুরি নম্বর (ঐচ্ছিক)"><Input inputMode="tel" value={emergency} onChange={(e) => setEmergency(e.target.value)} /></Field>
              </div>
              <Btn type="submit" variant="accent" className="w-full text-lg">যোগ করুন</Btn>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
