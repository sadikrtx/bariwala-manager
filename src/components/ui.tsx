import type { ReactNode } from 'react';

export function Btn(props: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'accent' | 'ghost' | 'danger' | 'outline';
  className?: string; disabled?: boolean; type?: 'button' | 'submit';
}) {
  const base = 'inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl font-semibold text-base transition active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none cursor-pointer';
  const variants = {
    primary: 'bg-brand-700 text-white hover:bg-brand-800 shadow-sm',
    accent: 'bg-accent-500 text-brand-900 hover:bg-accent-400 shadow-sm',
    ghost: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    outline: 'border-2 border-brand-700 text-brand-800 bg-white hover:bg-brand-50',
  };
  return (
    <button type={props.type ?? 'button'} disabled={props.disabled} onClick={props.onClick}
      className={`${base} ${variants[props.variant ?? 'primary']} ${props.className ?? ''}`}>
      {props.children}
    </button>
  );
}

export function Field(props: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-gray-700 mb-1">{props.label}</span>
      {props.children}
    </label>
  );
}

const inputCls = 'w-full min-h-[48px] px-3 rounded-xl border border-gray-300 bg-white text-base focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600';

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ''}`} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputCls} ${props.className ?? ''}`} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} py-3 ${props.className ?? ''}`} />;
}

export function Modal(props: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={props.onClose}>
      <div
        className={`bg-white w-full ${props.wide ? 'max-w-2xl' : 'max-w-lg'} max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white flex items-center justify-between px-5 py-4 border-b border-gray-100 rounded-t-3xl z-10">
          <h2 className="text-lg font-bold text-brand-900">{props.title}</h2>
          <button onClick={props.onClose} aria-label="বন্ধ করুন"
            className="w-11 h-11 rounded-full bg-gray-100 text-gray-700 text-xl leading-none cursor-pointer">×</button>
        </div>
        <div className="px-5 py-4">{props.children}</div>
      </div>
    </div>
  );
}

export function Empty(props: { text: string; children?: ReactNode }) {
  return (
    <div className="text-center py-10 px-4">
      <p className="text-gray-500 text-base mb-4">{props.text}</p>
      {props.children}
    </div>
  );
}

export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => props.onChange(!props.checked)}
      className="flex items-center gap-3 min-h-[48px] cursor-pointer">
      <span className={`w-14 h-8 rounded-full p-1 transition ${props.checked ? 'bg-brand-600' : 'bg-gray-300'}`}>
        <span className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${props.checked ? 'translate-x-6' : ''}`} />
      </span>
      <span className="font-semibold text-gray-800">{props.label}</span>
    </button>
  );
}
