const nf = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 });

/** Formats integer kobo as Naira, e.g. 450000 → "₦4,500". */
export const naira = (kobo: number | null | undefined) => (kobo == null ? '—' : `₦${nf.format(Math.round(kobo / 100))}`);

export const formatDate = (iso: string | Date, withTime = false) =>
  new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) });

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Pending payment', PAID: 'Paid', CONFIRMED: 'Confirmed', PROCESSING: 'Processing',
  READY_FOR_DISPATCH: 'Ready for dispatch', SHIPPED: 'Shipped', OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered', CANCELLED: 'Cancelled', REFUNDED: 'Refunded',
};
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  UNPAID: 'Not paid', PENDING: 'Payment started', PAID: 'Paid', FAILED: 'Payment failed', REFUNDED: 'Refunded',
};

export const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti',
  'Enugu', 'FCT', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun',
  'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
];
