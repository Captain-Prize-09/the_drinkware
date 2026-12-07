import { useEffect, useState } from 'react';
import { deliveryApi } from '../services/store';
import type { University } from '../types';
import { ButtonLink } from '../components/ui/Button';
import { Animation } from '../components/ui/Animation';

export function DeliveryPage() {
  const [universities, setUniversities] = useState<University[]>([]);
  useEffect(() => {
    deliveryApi.universities().then(setUniversities).catch(() => undefined);
  }, []);
  return (
    <div className="container-page max-w-3xl pt-8">
      <h1 className="text-display-lg">Delivery</h1>
      <div className="mt-6 space-y-4 text-ink-soft">
        <p>We deliver to hostels, faculties and pickup points on the campuses below, and to home addresses across Nigeria. You'll see the exact fee and delivery time at checkout once you choose where it's going.</p>
        <p>Orders are packed after payment is confirmed. Our rider or courier calls the phone number on your order before arriving.</p>
      </div>
      {universities.length > 0 && (
        <>
          <h2 className="text-display-md mt-10">Campuses we deliver to</h2>
          <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {universities.map((u) => <li key={u.id} className="border-b border-line py-2 text-sm"><span className="font-medium">{u.name}</span><span className="text-ink-soft"> · {u.city}, {u.state}</span></li>)}
          </ul>
          <p className="mt-4 text-sm text-ink-soft">Don't see your school? Choose “Home address” at checkout, or message us and we'll add it.</p>
        </>
      )}
      <h2 className="text-display-md mt-10">Returns</h2>
      <p className="mt-3 text-ink-soft">If something arrives damaged or isn't what you ordered, contact us within 48 hours of delivery with your order number and a photo, and we'll replace it or refund you.</p>
    </div>
  );
}

export function ContactPage() {
  return (
    <div className="container-page max-w-3xl pt-8">
      <h1 className="text-display-lg">Contact us</h1>
      <p className="mt-6 text-ink-soft">For order questions, include your order number (it starts with DW-). We reply within one working day.</p>
      {/* Contact channels are business details the owner must supply; see docs/PROGRESS.md. */}
      <dl className="mt-8 space-y-4 text-sm">
        <div><dt className="font-semibold">Email</dt><dd className="text-ink-soft">{import.meta.env.VITE_SUPPORT_EMAIL || 'Support email not configured yet'}</dd></div>
        <div><dt className="font-semibold">WhatsApp</dt><dd className="text-ink-soft">{import.meta.env.VITE_SUPPORT_WHATSAPP || 'WhatsApp number not configured yet'}</dd></div>
      </dl>
      <ButtonLink to="/track-order" variant="secondary" className="mt-8">Track an order</ButtonLink>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="container-page py-16 text-center sm:py-20">
      <Animation name="not-found" loop className="mb-6 h-40 w-56" />
      <h1 className="text-display-lg">This page is empty</h1>
      <p className="mt-3 text-ink-soft">The link may be old, or the product may have sold out for good.</p>
      <div className="mt-8 flex justify-center gap-3">
        <ButtonLink to="/shop">Browse the shop</ButtonLink>
        <ButtonLink to="/" variant="secondary">Go home</ButtonLink>
      </div>
    </div>
  );
}
