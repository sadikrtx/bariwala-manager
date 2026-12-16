import { useState } from 'react';
import type { ScreenProps } from '../lib/props';
import type { Settings } from '../lib/types';
import {
  addExpense, addNotice, balanceOfTenant, billsOfTenant, deleteExpense, demoState,
  emptyState, isUnitVacant, tenantOf, updateSettings,
} from '../lib/store';
import { billDue } from '../lib/engine';
import { currentMonth, dateLabel, monthLabel, shareOrCopy, taka, todayISO } from '../lib/format';
import { Btn, Empty, Field, Input, Select, Textarea, Toggle } from '../components/ui';

type View = 'menu' | 'report' | 'settings' | 'notice' | 'tolet' | 'plan' | 'data';

export default function More({ state, update, toast }: ScreenProps) {
  const [view, setView] = useState<View>('menu');
  const [month, setMonth] = useState(currentMonth());
  const [expLabel, setExpLabel] = useState('');
  const [expAmount, setExpAmount] = useState(0);
  const [expDate, setExpDate] = useState(todayISO());
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);

  const settings = state.settings;
  const setSettings = (patch: Partial<Settings>) =>
    update((s) => updateSettings(s, { ...s.settings, ...patch }));

  if (view !== 'menu') {
    return (
      <div className="px-4 py-5 max-w-3xl mx-auto w-full">
        <button className="text-brand-700 font-semibold min-h-[48px] cursor-pointer" onClick={() => setView('menu')}>← আরও</button>
        {view === 'report' && <ReportView />}
        {view === 'settings' && <SettingsView />}
        {view === 'notice' && <NoticeView />}
        {view === 'tolet' && <ToletView />}
        {view === 'plan' && <PlanView />}
        {view === 'data' && <DataView />}
      </div>
    );
  }

  const items: { view: View; icon: string; label: string }[] = [
    { view: 'report', icon: '📊', label: 'খরচ ও মাসের রিপোর্ট' },
    { view: 'settings', icon: '⚙️', label: 'চার্জ ও সেটিংস' },
    { view: 'notice', icon: '📢', label: 'নোটিশ' },
    { view: 'tolet', icon: '🏠', label: 'খালি ইউনিট / To-Let' },
    { view: 'plan', icon: '⭐', label: 'প্ল্যান' },
    { view: 'data', icon: '🗂️', label: 'ডেটা (Export / ডেমো / মুছুন)' },
  ];

  return (
    <div className="px-4 py-5 max-w-3xl mx-auto w-full">
      <h1 className="text-2xl font-bold text-brand-900">আরও</h1>
      <p className="text-gray-600 mt-1">{state.owner?.name} · {state.owner?.phone}</p>
      <ul className="grid gap-2 mt-5">
        {items.map((item) => (
          <li key={item.view}>
            <button onClick={() => setView(item.view)}
              className="w-full bg-white border border-gray-200 rounded-2xl px-5 min-h-[64px] flex items-center gap-4 text-left cursor-pointer active:scale-[0.99]">
              <span className="text-2xl">{item.icon}</span>
              <span className="font-bold text-lg flex-1">{item.label}</span>
              <span className="text-gray-400 text-xl">›</span>
            </button>
          </li>
        ))}
      </ul>
      {state.audit.length > 0 && (
        <section className="mt-6">
          <h2 className="font-bold text-lg text-brand-900 mb-2">সাম্প্রতিক কাজ</h2>
          <ul className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-100">
            {state.audit.slice(0, 8).map((a) => (
              <li key={a.id} className="px-4 py-3 flex justify-between gap-3">
                <span>{a.text}</span>
                <span className="text-gray-400 text-sm shrink-0">{dateLabel(a.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  function ReportView() {
    const monthBills = state.bills.filter((b) => b.month === month);
    const billTotal = monthBills.reduce((a, b) => a + b.total, 0);
    const joma = state.payments
      .filter((p) => !p.voided && p.kind === 'payment' && p.date.startsWith(month))
      .reduce((a, p) => a + p.amount, 0);
    const monthExpenses = state.expenses.filter((e) => e.date.startsWith(month));
    const expenseTotal = monthExpenses.reduce((a, e) => a + e.amount, 0);
    const totalDue = state.tenants.reduce((a, t) => a + balanceOfTenant(state, t.id).due, 0);
    const maxBar = Math.max(billTotal, joma, expenseTotal, 1);

    // বাকির বয়স: সবচেয়ে পুরনো অপারিশোধিত বিল কত মাস আগের
    const aging = { current: 0, one: 0, older: 0 };
    for (const t of state.tenants) {
      const unpaid = billsOfTenant(state, t.id).filter((b) => billDue(b) > 0);
      if (unpaid.length === 0) continue;
      const oldest = unpaid[0].month;
      const [oy, om] = oldest.split('-').map(Number);
      const [cy, cm] = currentMonth().split('-').map(Number);
      const diff = (cy - oy) * 12 + (cm - om);
      const due = balanceOfTenant(state, t.id).due;
      if (diff <= 0) aging.current += due;
      else if (diff === 1) aging.one += due;
      else aging.older += due;
    }

    const bar = (label: string, amount: number, cls: string) => (
      <div>
        <p className="flex justify-between font-semibold"><span>{label}</span><span>{taka(amount)}</span></p>
        <div className="h-4 bg-gray-100 rounded-full mt-1 overflow-hidden">
          <div className={`h-full rounded-full ${cls}`} style={{ width: `${Math.round((amount / maxBar) * 100)}%` }} />
        </div>
      </div>
    );

    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-900">খরচ ও রিপোর্ট</h1>
        <div className="mt-4 max-w-xs">
          <Field label="মাস"><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
        </div>
        <section className="bg-white border border-gray-200 rounded-3xl p-5 mt-4 grid gap-4">
          <h2 className="font-bold text-lg">{monthLabel(month)}</h2>
          {bar('বিল', billTotal, 'bg-brand-600')}
          {bar('জমা', joma, 'bg-emerald-500')}
          {bar('খরচ', expenseTotal, 'bg-red-400')}
          <p className="flex justify-between text-xl font-bold border-t border-dashed border-gray-300 pt-3">
            <span>নিট (জমা − খরচ)</span>
            <span className={joma - expenseTotal >= 0 ? 'text-emerald-700' : 'text-red-700'}>{taka(joma - expenseTotal)}</span>
          </p>
          <p className="flex justify-between font-semibold"><span>সব মিলিয়ে বাকি</span><span className="text-red-700">{taka(totalDue)}</span></p>
        </section>

        <section className="bg-white border border-gray-200 rounded-3xl p-5 mt-4">
          <h2 className="font-bold text-lg mb-3">বাকির বয়স</h2>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-amber-50 rounded-2xl py-3 px-1">
              <p className="text-sm font-medium text-gray-600">এই মাসের</p>
              <p className="font-bold text-amber-800">{taka(aging.current)}</p>
            </div>
            <div className="bg-orange-50 rounded-2xl py-3 px-1">
              <p className="text-sm font-medium text-gray-600">১ মাস পুরনো</p>
              <p className="font-bold text-orange-800">{taka(aging.one)}</p>
            </div>
            <div className="bg-red-50 rounded-2xl py-3 px-1">
              <p className="text-sm font-medium text-gray-600">২+ মাস পুরনো</p>
              <p className="font-bold text-red-800">{taka(aging.older)}</p>
            </div>
          </div>
        </section>

        <section className="bg-white border border-gray-200 rounded-3xl p-5 mt-4">
          <h2 className="font-bold text-lg mb-3">মালিকের খরচ যোগ করুন</h2>
          <form className="grid gap-3" onSubmit={(e) => {
            e.preventDefault();
            if (!expLabel.trim() || expAmount <= 0) return;
            update((s) => addExpense(s, expLabel.trim(), expAmount, expDate, s.properties[0]?.id ?? ''));
            setExpLabel(''); setExpAmount(0);
            toast('খরচ যোগ হয়েছে');
          }}>
            <Field label="কীসের খরচ"><Input required value={expLabel} onChange={(e) => setExpLabel(e.target.value)} placeholder="যেমন: পানির পাম্প মেরামত" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="টাকা (৳)"><Input type="number" min={1} required value={expAmount || ''} onChange={(e) => setExpAmount(Number(e.target.value))} /></Field>
              <Field label="তারিখ"><Input type="date" required value={expDate} onChange={(e) => setExpDate(e.target.value)} /></Field>
            </div>
            <Btn type="submit" className="w-full">খরচ যোগ করুন</Btn>
          </form>
          {monthExpenses.length > 0 && (
            <ul className="mt-4 divide-y divide-gray-100">
              {monthExpenses.map((e) => (
                <li key={e.id} className="py-3 flex items-center gap-3">
                  <span className="flex-1">
                    <span className="font-semibold block">{e.label}</span>
                    <span className="text-sm text-gray-500">{dateLabel(e.date)}</span>
                  </span>
                  <strong>{taka(e.amount)}</strong>
                  <button className="text-red-600 font-semibold min-h-[48px] px-2 cursor-pointer"
                    onClick={() => { update((s) => deleteExpense(s, e.id)); toast('খরচ মুছে ফেলা হয়েছে'); }}>মুছুন</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  function SettingsView() {
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-900">চার্জ ও সেটিংস</h1>

        <section className="bg-white border border-gray-200 rounded-3xl p-5 mt-4">
          <h2 className="font-bold text-lg mb-3">কারেন্ট বিল</h2>
          <Field label="হিসাবের ধরন">
            <Select value={settings.electricityMode}
              onChange={(e) => setSettings({ electricityMode: e.target.value as Settings['electricityMode'] })}>
              <option value="meter">সাব-মিটার (প্রতি ইউনিট দর)</option>
              <option value="fixed">ফিক্সড টাকা</option>
            </Select>
          </Field>
          {settings.electricityMode === 'meter' ? (
            <div className="mt-3">
              <Field label="প্রতি ইউনিট দর (৳)">
                <Input type="number" min={0} step="0.5" value={settings.electricityRate}
                  onChange={(e) => setSettings({ electricityRate: Number(e.target.value) })} />
              </Field>
            </div>
          ) : (
            <div className="mt-3">
              <Field label="মাসে ফিক্সড কারেন্ট বিল (৳)">
                <Input type="number" min={0} value={settings.electricityFixed}
                  onChange={(e) => setSettings({ electricityFixed: Number(e.target.value) })} />
              </Field>
            </div>
          )}
        </section>

        <section className="bg-white border border-gray-200 rounded-3xl p-5 mt-4">
          <h2 className="font-bold text-lg mb-1">মাসিক চার্জ</h2>
          <p className="text-sm text-gray-500 mb-3">চালু করা চার্জ পরের বিল থেকে আসবে। পুরনো বিল বদলাবে না।</p>
          <ul className="grid gap-4">
            {settings.charges.map((c, i) => (
              <li key={c.key} className="border border-gray-100 rounded-2xl p-3">
                <Toggle label={c.label} checked={c.enabled} onChange={(v) => {
                  const charges = settings.charges.map((x, j) => (j === i ? { ...x, enabled: v } : x));
                  setSettings({ charges });
                }} />
                {c.enabled && (
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <Field label="মাসে টাকা (৳)">
                      <Input type="number" min={0} value={c.amount} onChange={(e) => {
                        const charges = settings.charges.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) } : x));
                        setSettings({ charges });
                      }} />
                    </Field>
                    <div className="flex items-end">
                      <Toggle label="দিন হিসেবে ভাগ" checked={c.prorate} onChange={(v) => {
                        const charges = settings.charges.map((x, j) => (j === i ? { ...x, prorate: v } : x));
                        setSettings({ charges });
                      }} />
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-white border border-gray-200 rounded-3xl p-5 mt-4">
          <h2 className="font-bold text-lg mb-3">টাকা দেওয়ার নিয়ম</h2>
          <Field label="প্রতি মাসের কত তারিখের মধ্যে টাকা দিতে হবে">
            <Input type="number" min={1} max={28} value={settings.dueDay}
              onChange={(e) => setSettings({ dueDay: Math.min(28, Math.max(1, Number(e.target.value) || 10)) })} />
          </Field>
          <div className="mt-3">
            <Toggle label="লেট ফি চালু" checked={settings.lateFeeEnabled}
              onChange={(v) => setSettings({ lateFeeEnabled: v })} />
            {settings.lateFeeEnabled && (
              <Field label="লেট ফি (৳)">
                <Input type="number" min={0} value={settings.lateFeeAmount}
                  onChange={(e) => setSettings({ lateFeeAmount: Number(e.target.value) })} />
              </Field>
            )}
            <p className="text-sm text-gray-500 mt-1">শেষ তারিখ পার হয়ে বিল তৈরি করলে লেট ফি আলাদা লাইনে আসবে।</p>
          </div>
        </section>
      </div>
    );
  }

  function NoticeView() {
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-900">নোটিশ</h1>
        <form className="bg-white border border-gray-200 rounded-3xl p-5 mt-4 grid gap-3" onSubmit={async (e) => {
          e.preventDefault();
          if (!noticeTitle.trim() || !noticeBody.trim()) return;
          update((s) => addNotice(s, noticeTitle.trim(), noticeBody.trim()));
          const text = `📢 ${noticeTitle.trim()}\n${noticeBody.trim()}\n— ${state.owner?.name ?? 'বাড়িওয়ালা'}`;
          const r = await shareOrCopy(text);
          toast(r === 'copied' ? 'নোটিশ কপি হয়েছে — এখন পাঠিয়ে দিন' : 'নোটিশ শেয়ার হয়েছে');
          setNoticeTitle(''); setNoticeBody('');
        }}>
          <Field label="শিরোনাম"><Input required value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} placeholder="যেমন: পানি বন্ধ থাকবে" /></Field>
          <Field label="বিস্তারিত"><Textarea required rows={4} value={noticeBody} onChange={(e) => setNoticeBody(e.target.value)} /></Field>
          <Btn type="submit" variant="accent" className="w-full">নোটিশ তৈরি করে কপি/শেয়ার করুন</Btn>
          <p className="text-sm text-gray-500">SendX BD যোগ হলে নোটিশ সরাসরি SMS-এ যাবে।</p>
        </form>
        {state.notices.length > 0 && (
          <ul className="grid gap-2 mt-4">
            {state.notices.map((n) => (
              <li key={n.id} className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
                <p className="font-bold">{n.title}</p>
                <p className="text-gray-700">{n.body}</p>
                <p className="text-sm text-gray-400 mt-1">{dateLabel(n.date)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  function ToletView() {
    const vacant = state.units.filter((u) => isUnitVacant(state, u.id));
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-900">খালি ইউনিট / To-Let</h1>
        {vacant.length === 0 ? <Empty text="কোনো ইউনিট খালি নেই। সব ভাড়া হয়ে গেছে! 🎉" /> : (
          <ul className="grid gap-2 mt-4">
            {vacant.map((u) => {
              const prop = state.properties.find((p) => p.id === u.propertyId);
              const text = `🏠 To-Let: ${prop?.name ?? ''}, ${prop?.address ?? ''} — ${u.name} নম্বর ${u.type === 'seat' ? 'সিট' : u.type === 'flat' ? 'ফ্ল্যাট' : 'রুম'} ভাড়া দেওয়া হবে। মাসিক ভাড়া ${taka(u.rent)}। যোগাযোগ: ${state.owner?.phone ?? ''}`;
              return (
                <li key={u.id} className="bg-white border border-gray-200 rounded-2xl px-4 py-3 flex items-center gap-3">
                  <span className="flex-1">
                    <span className="font-bold block">{prop?.name} — {u.name}</span>
                    <span className="text-gray-500">ভাড়া {taka(u.rent)}/মাস</span>
                  </span>
                  <Btn variant="ghost" onClick={async () => {
                    const r = await shareOrCopy(text);
                    toast(r === 'copied' ? 'To-Let লেখা কপি হয়েছে' : 'শেয়ার হয়েছে');
                  }}>লেখা কপি</Btn>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  function PlanView() {
    const plans = [
      { name: 'ফ্রি', price: 0, features: ['১ বাসা, ৫ ইউনিট', 'বিল + রসিদ + বাকি তালিকা'] },
      { name: 'Starter', price: 199, features: ['১ বাসা, ৩০ ইউনিট', 'কেয়ারটেকার ১ জন', 'পুরো রিপোর্ট'] },
      { name: 'Pro', price: 399, features: ['৩ বাসা, ১০০ ইউনিট', 'কেয়ারটেকার একাধিক', 'ভাড়াটিয়ার হিসাব লিংক', 'To-Let পোস্টার'] },
      { name: 'Business', price: 799, features: ['৫ বাসা, ৩০০ ইউনিট', 'সব ফিচার', 'অগ্রাধিকার সাপোর্ট'] },
    ];
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-900">প্ল্যান</h1>
        <p className="mt-2 bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-4 py-3 font-semibold">
          দাম চূড়ান্ত নয়। PayVerify যোগ হলে এখান থেকে প্ল্যান কেনা যাবে। এখন ডেমো মোডে সব ফিচার খোলা আছে।
        </p>
        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          {plans.map((p) => (
            <section key={p.name} className={`rounded-3xl p-5 border-2 ${p.name === 'Pro' ? 'border-accent-500 bg-amber-50' : 'border-gray-200 bg-white'}`}>
              <h2 className="font-bold text-lg">{p.name}</h2>
              <p className="text-3xl font-bold text-brand-900 mt-1">
                {p.price === 0 ? 'ফ্রি' : <>{taka(p.price)}<span className="text-base text-gray-500 font-medium">/মাস</span></>}
              </p>
              <ul className="mt-3 grid gap-1 text-gray-700">
                {p.features.map((f) => <li key={f}>✓ {f}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <p className="text-gray-500 mt-4">SMS-এর খরচ আলাদা — SendX BD ক্রেডিট কিনতে হবে। প্ল্যানের মেয়াদ শেষ হলেও আপনার ডেটা মুছবে না।</p>
      </div>
    );
  }

  function DataView() {
    const exportJson = () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bariwala-manager-backup-${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('ব্যাকআপ ফাইল ডাউনলোড হয়েছে');
    };
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-900">ডেটা</h1>
        <p className="mt-2 bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-4 py-3 font-semibold">
          ডেমো মোডে ডেটা এই ডিভাইসের ব্রাউজারেই থাকে। নিয়মিত ব্যাকআপ নামিয়ে রাখুন।
        </p>
        <div className="grid gap-3 mt-4">
          <Btn variant="outline" className="w-full" onClick={exportJson}>⬇️ ব্যাকআপ ডাউনলোড (JSON)</Btn>
          <Btn variant="ghost" className="w-full" onClick={() => {
            if (window.confirm('ডেমো ডেটা লোড করলে বর্তমান ডেটা বদলে যাবে। আগে ব্যাকআপ নিয়েছেন তো?')) {
              update(() => demoState());
              toast('ডেমো ডেটা লোড হয়েছে');
            }
          }}>ডেমো ডেটা লোড করুন</Btn>
          {!confirmWipe ? (
            <Btn variant="danger" className="w-full" onClick={() => setConfirmWipe(true)}>সব ডেটা মুছে ফেলুন</Btn>
          ) : (
            <section className="bg-red-50 border border-red-300 rounded-3xl p-5">
              <p className="font-bold text-red-800">সত্যিই সব ডেটা মুছে ফেলবেন? বাসা, ভাড়াটিয়া, বিল, রসিদ — সব যাবে। ফেরত আনা যাবে না।</p>
              <div className="grid grid-cols-2 gap-2 mt-4">
                <Btn variant="outline" onClick={() => setConfirmWipe(false)}>না, থাক</Btn>
                <Btn variant="danger" onClick={() => {
                  update(() => emptyState());
                  setConfirmWipe(false);
                  toast('সব ডেটা মুছে ফেলা হয়েছে');
                }}>হ্যাঁ, মুছুন</Btn>
              </div>
            </section>
          )}
        </div>
        <p className="text-gray-500 mt-4">
          ভাড়াটিয়া: {state.tenants.length} জন ({state.tenants.map((t) => tenantOf(state, t.id)?.name).filter(Boolean).length}টি রেকর্ড) ·
          বিল: {state.bills.length}টি · রসিদ: {state.payments.length}টি
        </p>
      </div>
    );
  }
}
