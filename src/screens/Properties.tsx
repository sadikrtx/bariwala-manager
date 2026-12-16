import { useMemo, useState } from 'react';
import type { ScreenProps } from '../lib/props';
import type { Unit, UnitType } from '../lib/types';
import { activeOccupancyOfUnit, addProperty, addUnitsBulk, balanceOfTenant, tenantOf, updateUnit } from '../lib/store';
import { billStatus } from '../lib/engine';
import { currentMonth, taka } from '../lib/format';
import { Btn, Empty, Field, Input, Modal, Select } from '../components/ui';

const TYPE_LABEL: Record<UnitType, string> = { flat: 'ফ্ল্যাট', room: 'রুম', seat: 'সিট' };

export default function Properties({ state, update, go, openPayment, toast, setSelectedTenantId }: ScreenProps) {
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [showAddProperty, setShowAddProperty] = useState(false);
  const [showAddUnits, setShowAddUnits] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(null);
  const [propName, setPropName] = useState('');
  const [propAddress, setPropAddress] = useState('');
  const [floors, setFloors] = useState(2);
  const [perFloor, setPerFloor] = useState(3);
  const [startFloor, setStartFloor] = useState(1);
  const [unitType, setUnitType] = useState<UnitType>('room');
  const [unitRent, setUnitRent] = useState(6000);
  const [editRent, setEditRent] = useState(0);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<UnitType>('room');

  const activePropertyId = propertyId && state.properties.some((p) => p.id === propertyId)
    ? propertyId : state.properties[0]?.id;
  const units = useMemo(
    () => state.units.filter((u) => u.propertyId === activePropertyId)
      .sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name)),
    [state.units, activePropertyId],
  );
  const floorsList = [...new Set(units.map((u) => u.floor))].sort((a, b) => a - b);
  const month = currentMonth();

  const unitColor = (unit: Unit): { cls: string; label: string } => {
    const occ = activeOccupancyOfUnit(state, unit.id);
    if (!occ) return { cls: 'bg-gray-100 border-gray-300 text-gray-500', label: 'খালি' };
    const bill = state.bills.find((b) => b.occupancyId === occ.id && b.month === month);
    if (!bill) return { cls: 'bg-sky-50 border-sky-300 text-sky-900', label: 'বিল হয়নি' };
    const st = billStatus(bill);
    if (st === 'paid') return { cls: 'bg-emerald-50 border-emerald-400 text-emerald-900', label: 'পরিশোধিত' };
    if (st === 'partial') return { cls: 'bg-amber-50 border-amber-400 text-amber-900', label: 'আংশিক' };
    return { cls: 'bg-red-50 border-red-400 text-red-900', label: 'বাকি' };
  };

  const openUnit = (unit: Unit) => {
    setSelectedUnit(unit);
    setEditRent(unit.rent);
    setEditName(unit.name);
    setEditType(unit.type);
  };

  const selOcc = selectedUnit ? activeOccupancyOfUnit(state, selectedUnit.id) : undefined;
  const selTenant = selOcc ? tenantOf(state, selOcc.tenantId) : undefined;

  return (
    <div className="px-4 py-5 max-w-3xl mx-auto w-full">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold text-brand-900">বাসা-রুম</h1>
        <Btn variant="ghost" onClick={() => setShowAddProperty(true)}>＋ নতুন বাসা</Btn>
      </div>

      {state.properties.length === 0 ? (
        <Empty text="এখনো কোনো বাসা যোগ করা হয়নি।">
          <Btn variant="accent" onClick={() => setShowAddProperty(true)}>প্রথম বাসা যোগ করুন</Btn>
        </Empty>
      ) : (
        <>
          <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
            {state.properties.map((p) => (
              <button key={p.id} onClick={() => setPropertyId(p.id)}
                className={`min-h-[48px] px-5 rounded-full font-semibold whitespace-nowrap cursor-pointer border-2 ${
                  p.id === activePropertyId ? 'bg-brand-700 text-white border-brand-700' : 'bg-white text-brand-800 border-gray-300'}`}>
                {p.name}
              </button>
            ))}
          </div>
          <p className="text-gray-500 mt-1">{state.properties.find((p) => p.id === activePropertyId)?.address}</p>

          <div className="flex gap-4 flex-wrap mt-4 text-sm font-medium">
            <span className="flex items-center gap-1"><span className="w-4 h-4 rounded bg-emerald-400 inline-block" /> পরিশোধিত</span>
            <span className="flex items-center gap-1"><span className="w-4 h-4 rounded bg-amber-400 inline-block" /> আংশিক</span>
            <span className="flex items-center gap-1"><span className="w-4 h-4 rounded bg-red-400 inline-block" /> বাকি</span>
            <span className="flex items-center gap-1"><span className="w-4 h-4 rounded bg-gray-300 inline-block" /> খালি</span>
          </div>

          {units.length === 0 ? (
            <Empty text="এই বাসায় এখনো কোনো রুম/সিট নেই।">
              <Btn variant="accent" onClick={() => setShowAddUnits(true)}>রুম/সিট যোগ করুন</Btn>
            </Empty>
          ) : (
            floorsList.map((floor) => (
              <section key={floor} className="mt-5">
                <h2 className="font-bold text-gray-700 mb-2">{floor} তলা</h2>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                  {units.filter((u) => u.floor === floor).map((unit) => {
                    const c = unitColor(unit);
                    const occ = activeOccupancyOfUnit(state, unit.id);
                    const tenant = occ ? tenantOf(state, occ.tenantId) : undefined;
                    return (
                      <button key={unit.id} onClick={() => openUnit(unit)}
                        className={`border-2 rounded-2xl p-3 text-left min-h-[96px] cursor-pointer active:scale-[0.98] transition ${c.cls}`}>
                        <span className="text-2xl font-bold block">{unit.name}</span>
                        <span className="text-sm font-semibold block truncate">{tenant ? tenant.name : c.label}</span>
                        <span className="text-sm block">{taka(unit.rent)} · {TYPE_LABEL[unit.type]}</span>
                        {tenant && <span className="text-xs font-bold block">{c.label}</span>}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}

          <Btn className="w-full mt-6" onClick={() => setShowAddUnits(true)}>＋ রুম/সিট যোগ করুন</Btn>
        </>
      )}

      {showAddProperty && (
        <Modal title="নতুন বাসা" onClose={() => setShowAddProperty(false)}>
          <form className="grid gap-4" onSubmit={(e) => {
            e.preventDefault();
            if (!propName.trim()) return;
            update((s) => addProperty(s, propName.trim(), propAddress.trim()));
            setPropName(''); setPropAddress(''); setShowAddProperty(false);
            toast('বাসা যোগ হয়েছে');
          }}>
            <Field label="বাসার নাম"><Input required value={propName} onChange={(e) => setPropName(e.target.value)} placeholder="যেমন: সাদিক ভিলা" /></Field>
            <Field label="ঠিকানা"><Input value={propAddress} onChange={(e) => setPropAddress(e.target.value)} placeholder="এলাকা, থানা" /></Field>
            <Btn type="submit" variant="accent" className="w-full text-lg">যোগ করুন</Btn>
          </form>
        </Modal>
      )}

      {showAddUnits && activePropertyId && (
        <Modal title="একসাথে রুম/সিট যোগ" onClose={() => setShowAddUnits(false)}>
          <form className="grid gap-4" onSubmit={(e) => {
            e.preventDefault();
            update((s) => addUnitsBulk(s, { propertyId: activePropertyId, floors, perFloor, type: unitType, rent: unitRent, startFloor }));
            setShowAddUnits(false);
            toast('ইউনিট যোগ হয়েছে');
          }}>
            <div className="grid grid-cols-3 gap-3">
              <Field label="শুরুর তলা"><Input type="number" min={0} max={50} value={startFloor} onChange={(e) => setStartFloor(Number(e.target.value))} /></Field>
              <Field label="কয় তলা"><Input type="number" min={1} max={50} value={floors} onChange={(e) => setFloors(Number(e.target.value))} /></Field>
              <Field label="প্রতি তলায়"><Input type="number" min={1} max={50} value={perFloor} onChange={(e) => setPerFloor(Number(e.target.value))} /></Field>
            </div>
            <p className="text-gray-600">নম্বর হবে: {startFloor * 100 + 1}, {startFloor * 100 + 2} … {(startFloor + floors - 1) * 100 + perFloor} (মোট {floors * perFloor}টি)</p>
            <Field label="ধরন">
              <Select value={unitType} onChange={(e) => setUnitType(e.target.value as UnitType)}>
                <option value="room">রুম</option>
                <option value="flat">ফ্ল্যাট</option>
                <option value="seat">সিট</option>
              </Select>
            </Field>
            <Field label="মাসিক ভাড়া (৳)"><Input type="number" min={0} value={unitRent} onChange={(e) => setUnitRent(Number(e.target.value))} /></Field>
            <Btn type="submit" variant="accent" className="w-full text-lg">যোগ করুন</Btn>
          </form>
        </Modal>
      )}

      {selectedUnit && (
        <Modal title={`ইউনিট ${selectedUnit.name}`} onClose={() => setSelectedUnit(null)}>
          {selTenant && selOcc ? (
            <div className="bg-brand-50 rounded-2xl p-4 mb-4">
              <p className="font-bold text-lg">{selTenant.name}</p>
              <p className="text-gray-600">{selTenant.phone} · অগ্রিম {taka(selOcc.advance)}</p>
              <p className="font-bold text-red-700">মোট বাকি {taka(balanceOfTenant(state, selTenant.id).due)}</p>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <Btn onClick={() => { setSelectedUnit(null); openPayment(selTenant.id); }}>টাকা জমা</Btn>
                <Btn variant="outline" onClick={() => { setSelectedTenantId(selTenant.id); setSelectedUnit(null); go('tenants'); }}>ভাড়াটিয়ার হিসাব</Btn>
              </div>
            </div>
          ) : (
            <div className="bg-gray-50 rounded-2xl p-4 mb-4">
              <p className="font-bold">এই ইউনিট খালি আছে</p>
              <Btn variant="accent" className="mt-3 w-full" onClick={() => { setSelectedUnit(null); go('tenants'); }}>ভাড়াটিয়া বসান</Btn>
            </div>
          )}
          <form className="grid gap-4" onSubmit={(e) => {
            e.preventDefault();
            update((s) => updateUnit(s, selectedUnit.id, { name: editName.trim() || selectedUnit.name, rent: editRent, type: editType }));
            setSelectedUnit(null);
            toast('ইউনিট হালনাগাদ হয়েছে। নতুন ভাড়া পরের বিল থেকে কার্যকর হবে।');
          }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="নম্বর/নাম"><Input value={editName} onChange={(e) => setEditName(e.target.value)} /></Field>
              <Field label="ভাড়া (৳)"><Input type="number" min={0} value={editRent} onChange={(e) => setEditRent(Number(e.target.value))} /></Field>
            </div>
            <Field label="ধরন">
              <Select value={editType} onChange={(e) => setEditType(e.target.value as UnitType)}>
                <option value="room">রুম</option>
                <option value="flat">ফ্ল্যাট</option>
                <option value="seat">সিট</option>
              </Select>
            </Field>
            <Btn type="submit" className="w-full">সংরক্ষণ করুন</Btn>
          </form>
        </Modal>
      )}
    </div>
  );
}
