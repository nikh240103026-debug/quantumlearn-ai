"use client";

/* Loads Razorpay's checkout window once. Its origins are allowed in next.config.ts. */

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

export type CheckoutOptions = {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { email: string; name: string };
  notes: Record<string, string>;
};

type PaymentWindow = {
  open(): void;
  on(event: "payment.failed", handler: (response: { error?: { description?: string; reason?: string } }) => void): void;
};

type RazorpayConstructor = new (
  options: CheckoutOptions & {
    theme: { color: string };
    handler: (response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => void;
    modal: { ondismiss: () => void; confirm_close: boolean };
    retry: { enabled: boolean };
  },
) => PaymentWindow;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let loading: Promise<RazorpayConstructor> | null = null;

export function loadRazorpay(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (!loading) {
    loading = new Promise<RazorpayConstructor>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT;
      script.async = true;
      script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("missing")));
      script.onerror = () => reject(new Error("blocked"));
      document.body.appendChild(script);
    }).catch(() => {
      // Let the next press try again.
      loading = null;
      document.querySelector(`script[src="${SCRIPT}"]`)?.remove();
      throw new Error("Razorpay's payment window didn't load. Check your connection, turn off any blocker for this site, and try again.");
    });
  }
  return loading;
}
