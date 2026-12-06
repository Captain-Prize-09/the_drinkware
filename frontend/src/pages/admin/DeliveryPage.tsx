import { useEffect, useState, type FormEvent } from 'react';
import { adminApi, type AdminUniversity, type AdminZone } from '../../services/admin';
import { errorMessage } from '../../services/api';
import { AdminHeader } from '../../layouts/AdminLayout';
import { Alert, Badge, Spinner } from '../../components/ui/Feedback';
import { Table } from '../../components/ui/Table';
import { Input, Select, Checkbox } from '../../components/ui/Form';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../context/ToastContext';
import { NIGERIAN_STATES, naira } from '../../utils/format';

const ZONE_TYPES = { HOSTEL: 'Hostel', FACULTY: 'Faculty pickup', CAMPUS: 'Campus pickup', RESIDENTIAL_AREA: 'Off-campus area', STANDARD: 'Doorstep (state/city)' };
const emptyZone = { name: '', type: 'HOSTEL', universityId: '', campusId: '', state: '', city: '', fee: '', freeAbove: '', estimatedDays: '1–2 days', isActive: true, sortOrder: '0' };

export default function DeliveryPage() {
  const toast = useToast();
  const [universities, setUniversities] = useState<AdminUniversity[] | null>(null);
  const [zones, setZones] = useState<AdminZone[] | null>(null);
  const [zone, setZone] = useState<{ id: string | null; f: typeof emptyZone } | null>(null);
  const [uni, setUni] = useState<{ id: string | null; name: string; shortName: string; state: string; city: string; isActive: boolean; newCampus: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => Promise.all([adminApi.universities().then(setUniversities), adminApi.zones().then(setZones)]);
  useEffect(() => { void load(); }, []);

  const saveZone = async (e: FormEvent) => {
    e.preventDefault();
    if (!zone) return;
    const f = zone.f;
    setError(null);
    const body = {
      name: f.name, type: f.type, universityId: f.universityId || null, campusId: f.campusId || null, state: f.state, city: f.city || '*',
      fee: Number(f.fee || 0), freeAbove: f.freeAbove ? Number(f.freeAbove) : null, estimatedDays: f.estimatedDays, isActive: f.isActive, sortOrder: Number(f.sortOrder || 0),
    };
    try {
      if (zone.id) await adminApi.updateZone(zone.id, body);
      else await adminApi.createZone(body);
      toast('Delivery option saved.');
      setZone(null);
      void load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const removeZone = async () => {
    if (!zone?.id || !window.confirm('Remove this delivery option?')) return;
    const r = await adminApi.deleteZone(zone.id);
    toast(r.deleted ? 'Delivery option removed.' : 'This option has orders, so it was switched off instead.');
    setZone(null);
    void load();
  };
  const saveUni = async (e: FormEvent) => {
    e.preventDefault();
    if (!uni) return;
    setError(null);
    try {
      const body = { name: uni.name, shortName: uni.shortName || null, state: uni.state, city: uni.city, isActive: uni.isActive };
      if (uni.id) {
        await adminApi.updateUniversity(uni.id, body);
        if (uni.newCampus.trim()) await adminApi.createCampus({ universityId: uni.id, name: uni.newCampus.trim() });
      } else {
        await adminApi.createUniversity(body);
      }
      toast('University saved.');
      setUni(null);
      void load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const f = zone?.f;
  const setF = (patch: Partial<typeof emptyZone>) => zone && setZone({ ...zone, f: { ...zone.f, ...patch } });
  const selectedUni = universities?.find((u) => u.id === f?.universityId);
  const campusTypes = ['HOSTEL', 'FACULTY', 'CAMPUS', 'RESIDENTIAL_AREA'];

  return (
    <div>
      <AdminHeader title="Delivery" intro="Customers only see the options that match where they're ordering to. Nothing is hard-coded: add campuses and fees here." />

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-semibold">Delivery options and fees</h2>
          <Button size="sm" onClick={() => { setError(null); setZone({ id: null, f: { ...emptyZone } }); }}>Add option</Button>
        </div>
        {!zones ? <Spinner /> : (
          <Table rows={zones} rowKey={(z) => z.id} empty="No delivery options yet. Customers can't check out until you add one."
            onRowClick={(z) => { setError(null); setZone({ id: z.id, f: {
              name: z.name, type: z.type, universityId: z.universityId ?? '', campusId: z.campusId ?? '', state: z.state, city: z.city, fee: String(z.feeKobo / 100),
              freeAbove: z.freeAboveKobo ? String(z.freeAboveKobo / 100) : '', estimatedDays: z.estimatedDays, isActive: z.isActive, sortOrder: String(z.sortOrder),
            } }); }}
            columns={[
              { key: 'n', header: 'Option', render: (z) => <span className="font-medium">{z.name}<span className="block text-xs text-ink-mute">{ZONE_TYPES[z.type as keyof typeof ZONE_TYPES]}</span></span> },
              { key: 'w', header: 'Applies to', render: (z) => z.university ? `${z.university.shortName ?? z.university.name}${z.campus ? ` · ${z.campus.name}` : ''}` : `${z.city === '*' ? 'All of' : z.city + ','} ${z.state}` },
              { key: 'f', header: 'Fee', align: 'right', render: (z) => (z.feeKobo === 0 ? 'Free' : naira(z.feeKobo)) },
              { key: 'fa', header: 'Free above', align: 'right', render: (z) => (z.freeAboveKobo ? naira(z.freeAboveKobo) : '—') },
              { key: 'e', header: 'Time', render: (z) => z.estimatedDays },
              { key: 's', header: 'Status', render: (z) => z.isActive ? <Badge tone="sage">On</Badge> : <Badge>Off</Badge> },
            ]} />
        )}
      </section>

      <section className="mt-10">
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-semibold">Universities and campuses</h2>
          <Button size="sm" variant="secondary" onClick={() => { setError(null); setUni({ id: null, name: '', shortName: '', state: '', city: '', isActive: true, newCampus: '' }); }}>Add university</Button>
        </div>
        {!universities ? <Spinner /> : (
          <Table rows={universities} rowKey={(u) => u.id} empty="No universities yet."
            onRowClick={(u) => { setError(null); setUni({ id: u.id, name: u.name, shortName: u.shortName ?? '', state: u.state, city: u.city, isActive: u.isActive, newCampus: '' }); }}
            columns={[
              { key: 'n', header: 'University', render: (u) => <span className="font-medium">{u.name}{u.shortName && <span className="text-ink-mute"> ({u.shortName})</span>}</span> },
              { key: 'l', header: 'Location', render: (u) => `${u.city}, ${u.state}` },
              { key: 'c', header: 'Campuses', render: (u) => u.campuses.map((c) => c.name).join(', ') || '—' },
              { key: 'z', header: 'Options', align: 'right', render: (u) => u._count.zones },
              { key: 's', header: 'Status', render: (u) => u.isActive ? <Badge tone="sage">Listed</Badge> : <Badge>Hidden</Badge> },
            ]} />
        )}
      </section>

      <Modal open={!!zone} onClose={() => setZone(null)} title={zone?.id ? 'Edit delivery option' : 'New delivery option'} wide
        footer={<>{zone?.id && <Button variant="danger" className="mr-auto" onClick={removeZone}>Remove</Button>}<Button variant="ghost" onClick={() => setZone(null)}>Cancel</Button><Button type="submit" form="zone-form">Save</Button></>}>
        {f && (
          <form id="zone-form" onSubmit={saveZone} className="grid gap-4 sm:grid-cols-2">
            {error && <Alert tone="error" className="sm:col-span-2">{error}</Alert>}
            <Select label="Type" value={f.type} onChange={(e) => setF({ type: e.target.value, ...(e.target.value === 'STANDARD' ? { universityId: '', campusId: '' } : {}) })}>
              {Object.entries(ZONE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Input label="Name customers see" required value={f.name} onChange={(e) => setF({ name: e.target.value })} placeholder="e.g. Moremi Hall delivery" />
            {campusTypes.includes(f.type) && (
              <>
                <Select label="University" value={f.universityId} onChange={(e) => {
                  const u = universities?.find((x) => x.id === e.target.value);
                  setF({ universityId: e.target.value, campusId: '', state: u?.state ?? f.state, city: u?.city ?? f.city });
                }}>
                  <option value="">Select</option>
                  {universities?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </Select>
                <Select label="Campus" optional value={f.campusId} onChange={(e) => setF({ campusId: e.target.value })} disabled={!selectedUni}>
                  <option value="">All campuses</option>
                  {selectedUni?.campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </>
            )}
            <Select label="State" required value={f.state} onChange={(e) => setF({ state: e.target.value })}>
              <option value="">Select state</option>
              {NIGERIAN_STATES.map((s) => <option key={s}>{s}</option>)}
            </Select>
            <Input label="City" value={f.city === '*' ? '' : f.city} onChange={(e) => setF({ city: e.target.value })} hint="Leave empty to cover the whole state" />
            <Input label="Fee (₦)" type="number" required value={f.fee} onChange={(e) => setF({ fee: e.target.value })} hint="0 for free delivery" />
            <Input label="Free above (₦)" type="number" optional value={f.freeAbove} onChange={(e) => setF({ freeAbove: e.target.value })} hint="Order value that makes delivery free" />
            <Input label="Delivery time" value={f.estimatedDays} onChange={(e) => setF({ estimatedDays: e.target.value })} placeholder="Same day, 1–2 days, 3–5 days" />
            <Input label="Sort order" type="number" value={f.sortOrder} onChange={(e) => setF({ sortOrder: e.target.value })} />
            <Checkbox label="Available at checkout" checked={f.isActive} onChange={(e) => setF({ isActive: e.target.checked })} />
          </form>
        )}
      </Modal>

      <Modal open={!!uni} onClose={() => setUni(null)} title={uni?.id ? 'Edit university' : 'New university'}
        footer={<><Button variant="ghost" onClick={() => setUni(null)}>Cancel</Button><Button type="submit" form="uni-form">Save</Button></>}>
        {uni && (
          <form id="uni-form" onSubmit={saveUni} className="space-y-4">
            {error && <Alert tone="error">{error}</Alert>}
            <Input label="Name" required value={uni.name} onChange={(e) => setUni({ ...uni, name: e.target.value })} />
            <Input label="Short name" optional value={uni.shortName} onChange={(e) => setUni({ ...uni, shortName: e.target.value })} placeholder="UNILAG" />
            <Select label="State" required value={uni.state} onChange={(e) => setUni({ ...uni, state: e.target.value })}>
              <option value="">Select state</option>
              {NIGERIAN_STATES.map((s) => <option key={s}>{s}</option>)}
            </Select>
            <Input label="City" required value={uni.city} onChange={(e) => setUni({ ...uni, city: e.target.value })} />
            {uni.id && (
              <div>
                <p className="mb-1 text-sm font-medium">Campuses</p>
                <ul className="mb-2 space-y-1 text-sm">
                  {universities?.find((u) => u.id === uni.id)?.campuses.map((c) => (
                    <li key={c.id} className="flex justify-between">
                      <span className={c.isActive ? '' : 'text-ink-mute line-through'}>{c.name}</span>
                      <button type="button" className="link" onClick={async () => { await adminApi.updateCampus(c.id, { isActive: !c.isActive }); void load(); }}>{c.isActive ? 'Hide' : 'Show'}</button>
                    </li>
                  ))}
                </ul>
                <Input label="Add campus" optional value={uni.newCampus} onChange={(e) => setUni({ ...uni, newCampus: e.target.value })} placeholder="e.g. Akoka" />
              </div>
            )}
            <Checkbox label="Listed at checkout" checked={uni.isActive} onChange={(e) => setUni({ ...uni, isActive: e.target.checked })} />
          </form>
        )}
      </Modal>
    </div>
  );
}
