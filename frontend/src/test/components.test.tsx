import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { Price, QuantityStepper } from '../components/ui/Bits';
import { OrderSummaryRows } from '../pages/CartPage';
import { OrderView } from '../components/order/OrderView';
import { RevenueBars } from '../pages/admin/DashboardPage';
import type { OrderDetail } from '../types';

describe('Price', () => {
  it('shows the old price and discount when on sale', () => {
    render(<Price kobo={280000} compareAt={350000} />);
    expect(screen.getByText('₦2,800')).toBeInTheDocument();
    expect(screen.getByText('₦3,500')).toBeInTheDocument();
  });
});

describe('QuantityStepper', () => {
  it('does not go below the minimum or above the maximum', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<QuantityStepper value={1} max={2} onChange={onChange} />);
    expect(screen.getByRole('button', { name: /decrease/i })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /increase/i }));
    expect(onChange).toHaveBeenCalledWith(2);
    rerender(<QuantityStepper value={2} max={2} onChange={onChange} />);
    expect(screen.getByRole('button', { name: /increase/i })).toBeDisabled();
  });
});

describe('OrderSummaryRows', () => {
  it('shows free delivery and the discount line', () => {
    render(<OrderSummaryRows subtotal={1_000_000} discount={100_000} delivery={0} total={900_000} />);
    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.getByText('−₦1,000')).toBeInTheDocument();
    expect(screen.getByText('₦9,000')).toBeInTheDocument();
  });
});

const order: OrderDetail = {
  id: 'o1', orderNumber: 'DW-TEST123', status: 'SHIPPED', statusLabel: 'Shipped', paymentStatus: 'PAID', fullName: 'Ada Obi', email: 'ada@example.com', phone: '08031234567',
  address: { line1: 'Faculty of Science', line2: null, city: 'Akoka', state: 'Lagos', hostel: 'Moremi Hall', instructions: null },
  universityName: 'University of Lagos', campusName: 'Akoka', deliveryZoneName: 'Moremi Hall', estimatedDelivery: '1–2 days',
  subtotalKobo: 450000, discountKobo: 0, deliveryFeeKobo: 70000, totalKobo: 520000, couponCode: null, paidAt: '2026-12-01T10:00:00Z', expiresAt: null, createdAt: '2026-12-01T09:00:00Z',
  items: [{ id: 'i1', productName: 'Daily Goals 1L Bottle', variantLabel: 'Sage / 1000ml', imageUrl: null, unitPriceKobo: 450000, quantity: 1, lineTotalKobo: 450000, sku: 'DW-1', bundleContents: null }],
  history: [{ from: null, to: 'PENDING_PAYMENT', label: 'Pending payment', note: null, at: '2026-12-01T09:00:00Z' }, { from: 'PENDING_PAYMENT', to: 'SHIPPED', label: 'Shipped', note: null, at: '2026-12-02T09:00:00Z' }],
  payments: [], delivery: { status: 'IN_TRANSIT', courier: 'Campus rider', riderPhone: '0810000000', trackingNote: null, dispatchedAt: null, deliveredAt: null },
};

describe('OrderView', () => {
  it('marks the current step in the progress line', () => {
    render(<MemoryRouter><OrderView order={order} /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Order DW-TEST123' })).toBeInTheDocument();
    const current = screen.getByText('On the way').closest('li');
    expect(current).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/Campus rider/)).toBeInTheDocument();
  });
});

describe('RevenueBars', () => {
  it('renders 30 days with an accessible data table', () => {
    const today = new Date().toISOString();
    render(<RevenueBars days={[{ day: today, revenueKobo: 1_200_000, orders: 3 }]} />);
    expect(screen.getByRole('img', { name: /daily revenue/i })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(31); // header + 30 days
    expect(screen.getByText('₦12,000', { selector: 'td' })).toBeInTheDocument();
  });
});
