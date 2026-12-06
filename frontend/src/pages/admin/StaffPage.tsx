import { useEffect, useState, type FormEvent } from 'react';
import { adminApi, type Staff } from '../../services/admin';
import { errorMessage, fieldErrors } from '../../services/api';
import { AdminHeader } from '../../layouts/AdminLayout';
import { Alert, Badge, Spinner } from '../../components/ui/Feedback';
import { Table } from '../../components/ui/Table';
import { Input, Select } from '../../components/ui/Form';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/format';

const ROLES = {
  ADMIN: 'Administrator — everything',
  INVENTORY_MANAGER: 'Inventory manager — products and stock',
  ORDER_MANAGER: 'Order manager — orders, customers, sales reports',
};

export default function StaffPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', role: 'ORDER_MANAGER' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const load = () => adminApi.staff().then(setStaff);
  useEffect(() => { void load(); }, []);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setError(null);
    try {
      await adminApi.createStaff(form);
      toast('Staff account created. Share the password privately and ask them to change it.');
      setAdding(false);
      setForm({ firstName: '', lastName: '', email: '', password: '', role: 'ORDER_MANAGER' });
      void load();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  };
  const update = async (s: Staff, body: { role?: string; isActive?: boolean }) => {
    try {
      await adminApi.updateStaff(s.id, body);
      toast('Updated. They have been signed out and will need to sign in again.');
      void load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="max-w-5xl">
      <AdminHeader title="Staff" intro="Who can use this admin, and what they can do." actions={<Button size="sm" onClick={() => setAdding(true)}>Add staff member</Button>} />
      {!staff ? <Spinner /> : (
        <Table rows={staff} rowKey={(s) => s.id} columns={[
          { key: 'n', header: 'Name', render: (s) => <span className="font-medium">{s.firstName} {s.lastName}<span className="block text-xs text-ink-mute">{s.email}</span></span> },
          { key: 'r', header: 'Role', render: (s) => s.id === user?.id ? ROLES[s.role as keyof typeof ROLES]?.split(' — ')[0] : (
            <select value={s.role} onChange={(e) => update(s, { role: e.target.value })} aria-label={`Role for ${s.email}`} className="h-9 rounded-xs border border-line bg-white px-2 text-sm">
              {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v.split(' — ')[0]}</option>)}
              <option value="CUSTOMER">Remove admin access</option>
            </select>
          ) },
          { key: 'l', header: 'Last sign-in', render: (s) => (s.lastLoginAt ? formatDate(s.lastLoginAt, true) : 'Never') },
          { key: 's', header: 'Status', render: (s) => (s.isActive ? <Badge tone="sage">Active</Badge> : <Badge>Disabled</Badge>) },
          { key: 'x', header: '', align: 'right', render: (s) => s.id !== user?.id && (
            <button className="link text-sm" onClick={() => update(s, { isActive: !s.isActive })}>{s.isActive ? 'Disable' : 'Enable'}</button>
          ) },
        ]} />
      )}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add staff member"
        footer={<><Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button type="submit" form="staff-form">Create account</Button></>}>
        <form id="staff-form" onSubmit={add} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First name" required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} error={errors.firstName} />
            <Input label="Last name" required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} error={errors.lastName} />
          </div>
          <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} />
          <Input label="Temporary password" type="password" autoComplete="new-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={errors.password} hint="At least 8 characters, with a letter and a number." />
          <Select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </form>
      </Modal>
    </div>
  );
}
