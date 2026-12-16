import type { ScreenProps } from '../lib/props';
import { balanceOfTenant, demoState, isUnitVacant, unitOf } from '../lib/store';
import { currentMonth, monthLabel, taka, todayISO } from '../lib/format';
import { Btn, Empty } from '../components/ui';

export default function Home({ state, update, go, openPayment, toast, setSelectedTenantId }: ScreenProps) {
  const month = currentMonth();
  const monthBills = state.bills.filter((b) => b.month === month);
  const monthBillTotal = monthBills.reduce((a, b) => a + b.total, 0);
  const monthJoma = state.payments
    .filter((p) => !p.voided && p.kind === 'payment' && p.date.startsWith(month))
    .reduce((a, p) => a + p.amount, 0);
  const totalDue = state.tenants.reduce((a, t) => a + balanceOfTenant(state, t.id).due, 0);
  const todayJoma = state.payments
    .filter((p) => !p.voided && p.kind === 'payment' && p.date === todayISO())
    .reduce((a, p) => a + p.amount, 0);
  const vacant = state.units.filter((u) => isUnitVacant(state, u.id));
  const topDues = state.tenants
    .map((t) => ({ tenant: t, due: balanceOfTenant(state, t.id).due }))
    .filter((x) => x.due > 0)
    .sort((a, b) => b.due - a.due)
    .slice(0, 5);

  if (state.properties.length === 0) {
    return (
      <div className="px-4 py-6 max-w-2xl mx-auto w-full">
        <div className="bg-brand-800 text-white rounded-3xl p-6 mb-5">
          <p className="text-accent-400 font-semibold">আসসালামু আলাইকুম, {state.owner?.name}</p>
          <h1 className="text-2xl font-bold mt-1">প্রথমে আপনার বাসা যোগ করুন</h1>
          <p className="text-brand-100 mt-2">বাসা → রুম/সিট → ভাড়াটিয়া → মাসের বিল। ১০ মিনিটেই সেটআপ শেষ।</p>
        </div>
        <div className="grid gap-3">
          <Btn variant="accent" className="w-full text-lg" onClick={() => go('properties')}>বাসা যোগ করুন</Btn>
          <Btn variant="outline" className="w-full" onClick={() => { update(() => demoState()); toast('ডেমো ডেটা লোড হয়েছে'); }}>
            ডেমো ডেটা দিয়ে দেখুন
          </Btn>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-5 max-w-3xl mx-auto w-full">
      {/* বড় বাকির হিসাব */}
      <section className="bg-brand-800 text-white rounded-3xl p-6 shadow-md relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-brand-700/60" />
        <div className="relative">
          <p className="text-brand-100 font-medium">সব মিলিয়ে বাকি আছে</p>
          <p className="text-5xl font-bold mt-1">{taka(totalDue)}</p>
          <p className="text-brand-100 mt-2">{topDues.length > 0 ? `${state.tenants.filter((t) => balanceOfTenant(state, t.id).due > 0).length} জনের কাছে পাওনা` : 'কারো কাছে বাকি নেই 🎉'}</p>
          <Btn variant="accent" className="mt-5 w-full sm:w-auto text-lg px-8" onClick={() => openPayment()}>
            ＋ টাকা জমা নিন
          </Btn>
        </div>
      </section>

      {/* এই মাস */}
      <section className="mt-5 bg-white rounded-3xl border border-gray-200 p-5">
        <h2 className="font-bold text-lg text-brand-900">{monthLabel(month)}</h2>
        <div className="grid grid-cols-3 gap-3 mt-4 text-center">
          <div className="bg-brand-50 rounded-2xl py-4 px-1">
            <p className="text-sm text-gray-600 font-medium">বিল</p>
            <p className="text-xl sm:text-2xl font-bold text-brand-900">{taka(monthBillTotal)}</p>
          </div>
          <div className="bg-emerald-50 rounded-2xl py-4 px-1">
            <p className="text-sm text-gray-600 font-medium">জমা</p>
            <p className="text-xl sm:text-2xl font-bold text-emerald-700">{taka(monthJoma)}</p>
          </div>
          <div className="bg-red-50 rounded-2xl py-4 px-1">
            <p className="text-sm text-gray-600 font-medium">বাকি</p>
            <p className="text-xl sm:text-2xl font-bold text-red-700">{taka(Math.max(0, monthBillTotal - monthBills.reduce((a, b) => a + b.paidAmount, 0)))}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-base">
          <p>আজকের জমা: <strong className="text-emerald-700">{taka(todayJoma)}</strong></p>
          <p>খালি ইউনিট: <strong>{vacant.length}টি</strong>{vacant.length > 0 && <span className="text-gray-500"> ({vacant.map((u) => u.name).join(', ')})</span>}</p>
        </div>
        {monthBills.length === 0 && (
          <Btn className="mt-4 w-full" onClick={() => go('bills')}>এই মাসের বিল তৈরি করুন</Btn>
        )}
      </section>

      {/* বেশি বাকি যাদের */}
      <section className="mt-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-lg text-brand-900">বাকি তালিকা</h2>
          <button className="text-brand-700 font-semibold min-h-[48px] px-2 cursor-pointer" onClick={() => go('bills')}>সব দেখুন →</button>
        </div>
        {topDues.length === 0 ? (
          <Empty text="কোনো বাকি নেই।" />
        ) : (
          <ul className="grid gap-2">
            {topDues.map(({ tenant, due }) => {
              const occ = state.occupancies.find((o) => o.tenantId === tenant.id && !o.endDate);
              const unit = occ ? unitOf(state, occ.unitId) : undefined;
              return (
                <li key={tenant.id} className="bg-white border border-gray-200 rounded-2xl px-4 py-3 flex items-center gap-3">
                  <button className="flex-1 text-left min-h-[48px] cursor-pointer"
                    onClick={() => { setSelectedTenantId(tenant.id); go('tenants'); }}>
                    <span className="font-bold text-gray-900">{tenant.name}</span>
                    {unit && <span className="text-gray-500"> · রুম {unit.name}</span>}
                    <span className="block text-red-700 font-bold">{taka(due)} বাকি</span>
                  </button>
                  <a href={`tel:${tenant.phone}`} aria-label="কল করুন"
                    className="w-12 h-12 rounded-full bg-brand-50 text-brand-800 flex items-center justify-center text-xl">📞</a>
                  <Btn variant="ghost" className="px-4" onClick={() => openPayment(tenant.id)}>জমা</Btn>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-sm text-gray-400 mt-4 text-center">বিল, জমা আর বাকি সবসময় আলাদা হিসাব — অগ্রিম আয়ে ধরা হয় না।</p>
      </section>
    </div>
  );
}
