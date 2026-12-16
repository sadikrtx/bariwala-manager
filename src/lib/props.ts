import type { AppState, Payment } from './types';

export type Tab = 'home' | 'properties' | 'bills' | 'tenants' | 'more';

export interface ScreenProps {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  go: (tab: Tab) => void;
  openPayment: (tenantId?: string) => void;
  openReceipt: (payment: Payment) => void;
  toast: (msg: string) => void;
  selectedTenantId: string | null;
  setSelectedTenantId: (id: string | null) => void;
}
