import { useCallback, useEffect, useState } from 'react';
import type { AppState, Payment } from './lib/types';
import type { ScreenProps, Tab } from './lib/props';
import { demoState, loadState, saveState } from './lib/store';
import Home from './screens/Home';
import Properties from './screens/Properties';
import Bills from './screens/Bills';
import Tenants from './screens/Tenants';
import More from './screens/More';
import { PaymentModal, ReceiptModal } from './components/PaymentReceipt';
import { Btn, Field, Input } from './components/ui';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'হোম', icon: '🏠' },
  { id: 'properties', label: 'বাসা-রুম', icon: '🏢' },
  { id: 'bills', label: 'বিল-বাকি', icon: '🧾' },
  { id: 'tenants', label: 'ভাড়াটিয়া', icon: '👥' },
  { id: 'more', label: 'আরও', icon: '☰' },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [tab, setTab] = useState<Tab>('home');
  const [paymentTenantId, setPaymentTenantId] = useState<string | undefined | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');

  useEffect(() => { saveState(state); }, [state]);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    setState((prev) => fn(prev));
  }, []);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const screenProps: ScreenProps = {
    state, update,
    go: (t) => setTab(t),
    openPayment: (tenantId) => setPaymentTenantId(tenantId ?? ''),
    openReceipt: (p) => setReceipt(p),
    toast,
    selectedTenantId, setSelectedTenantId,
  };

  if (!state.owner) {
    return (
      <div className="min-h-dvh bg-paper">
        <header className="bg-brand-800 text-white">
          <div className="max-w-3xl mx-auto px-4 py-10 sm:py-14">
            <img src="/icon.svg" alt="" className="w-16 h-16 rounded-2xl" />
            <h1 className="text-4xl sm:text-5xl font-bold mt-4">Bariwala Manager</h1>
            <p className="text-xl text-brand-100 mt-2">বাড়িওয়ালার ভাড়া, কারেন্ট বিল, বাকি আর রসিদের হিসাব — খাতা ছাড়াই, মোবাইলে।</p>
            <ul className="mt-6 grid sm:grid-cols-2 gap-3 text-lg">
              <li className="bg-brand-700/70 rounded-2xl px-4 py-3">🧾 এক ক্লিকে মাসের সব বিল</li>
              <li className="bg-brand-700/70 rounded-2xl px-4 py-3">💰 কে দিল, কার কত বাকি — এক স্ক্রিনে</li>
              <li className="bg-brand-700/70 rounded-2xl px-4 py-3">⚡ মিটার রিডিং ধরে কারেন্ট বিল</li>
              <li className="bg-brand-700/70 rounded-2xl px-4 py-3">📄 টাকা পেলেই রসিদ, শেয়ার করুন</li>
            </ul>
          </div>
        </header>
        <main className="max-w-3xl mx-auto px-4 py-8">
          <section className="bg-white border border-gray-200 rounded-3xl p-6 shadow-sm">
            <h2 className="text-2xl font-bold text-brand-900">শুরু করুন</h2>
            <p className="text-gray-600 mt-1">
              এটা ডেমো শুরু — নাম আর মোবাইল দিলেই চলবে, পাসওয়ার্ড লাগবে না।
              আসল লগইন (Google/পাসওয়ার্ড) Firebase connect করার পর আসবে।
              ডেটা এখন এই ডিভাইসেই থাকবে।
            </p>
            <form className="grid gap-4 mt-5" onSubmit={(e) => {
              e.preventDefault();
              if (!ownerName.trim() || !ownerPhone.trim()) return;
              update((s) => ({ ...s, owner: { name: ownerName.trim(), phone: ownerPhone.trim() } }));
            }}>
              <Field label="আপনার নাম"><Input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="যেমন: মোঃ আব্দুল করিম" /></Field>
              <Field label="মোবাইল নম্বর"><Input required inputMode="tel" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="01XXXXXXXXX" /></Field>
              <Btn type="submit" variant="accent" className="w-full text-lg min-h-[56px]">শুরু করুন</Btn>
            </form>
            <div className="flex items-center gap-3 my-5">
              <span className="flex-1 border-t border-gray-200" />
              <span className="text-gray-400 font-medium">অথবা</span>
              <span className="flex-1 border-t border-gray-200" />
            </div>
            <Btn variant="outline" className="w-full text-lg" onClick={() => {
              update(() => demoState());
              toast('ডেমো ডেটা লোড হয়েছে — সব স্ক্রিন ঘুরে দেখুন');
            }}>
              👀 ডেমো ডেটা দিয়ে দেখুন
            </Btn>
          </section>
          <p className="text-center text-gray-400 mt-6 text-sm">Bariwala Manager v1 · ডেমো মোড</p>
        </main>
        {toastMsg && <Toast msg={toastMsg} />}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-paper flex">
      {/* PC sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-brand-800 text-white sticky top-0 h-dvh">
        <div className="p-5 flex items-center gap-3">
          <img src="/icon.svg" alt="" className="w-11 h-11 rounded-xl" />
          <div>
            <p className="font-bold text-lg leading-tight">Bariwala Manager</p>
            <p className="text-brand-100 text-sm">{state.owner.name}</p>
          </div>
        </div>
        <nav className="px-3 grid gap-1">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-3 min-h-[52px] px-4 rounded-xl font-semibold text-left cursor-pointer transition ${
                tab === t.id ? 'bg-accent-500 text-brand-900' : 'hover:bg-brand-700 text-white'}`}>
              <span className="text-xl">{t.icon}</span> {t.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto p-4">
          <Btn variant="accent" className="w-full" onClick={() => setPaymentTenantId('')}>＋ টাকা জমা নিন</Btn>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="bg-amber-400 text-amber-950 text-center font-semibold px-4 py-2 text-sm sm:text-base">
          ডেমো মোড — ডেটা এই ডিভাইসেই থাকে
        </div>
        <header className="lg:hidden bg-brand-800 text-white px-4 py-3 flex items-center gap-3">
          <img src="/icon.svg" alt="" className="w-9 h-9 rounded-lg" />
          <div className="flex-1 min-w-0">
            <p className="font-bold leading-tight truncate">Bariwala Manager</p>
            <p className="text-brand-100 text-sm leading-tight truncate">{state.owner.name}</p>
          </div>
        </header>

        <main className="flex-1 pb-24 lg:pb-8">
          {tab === 'home' && <Home {...screenProps} />}
          {tab === 'properties' && <Properties {...screenProps} />}
          {tab === 'bills' && <Bills {...screenProps} />}
          {tab === 'tenants' && <Tenants {...screenProps} />}
          {tab === 'more' && <More {...screenProps} />}
        </main>

        {/* মোবাইল bottom nav */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 shadow-[0_-2px_12px_rgba(0,0,0,0.06)]"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="grid grid-cols-5">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex flex-col items-center justify-center min-h-[64px] py-1 cursor-pointer ${
                  tab === t.id ? 'text-brand-800' : 'text-gray-400'}`}>
                <span className={`text-2xl leading-none px-3 py-0.5 rounded-full ${tab === t.id ? 'bg-brand-50' : ''}`}>{t.icon}</span>
                <span className={`text-xs mt-0.5 ${tab === t.id ? 'font-bold' : 'font-medium'}`}>{t.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>

      {paymentTenantId !== null && (
        <PaymentModal
          state={state}
          initialTenantId={paymentTenantId || undefined}
          update={update}
          onClose={() => setPaymentTenantId(null)}
          onDone={(payment) => { setPaymentTenantId(null); setReceipt(payment); }}
        />
      )}
      {receipt && (
        <ReceiptModal state={state} payment={receipt} onClose={() => setReceipt(null)} toast={toast} />
      )}
      {toastMsg && <Toast msg={toastMsg} />}
    </div>
  );
}

function Toast({ msg }: { msg: string }) {
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-24 lg:bottom-8 z-[60] bg-brand-900 text-white font-semibold px-5 py-3 rounded-2xl shadow-lg max-w-[92vw] text-center">
      {msg}
    </div>
  );
}
