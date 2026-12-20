/**
 * Support page API helpers. Monetary support rides the existing Paystack
 * Worker setup used by Omap (apex-contact /api/coffee), and notes go through
 * /api/support which emails oasiscreationshub@gmail.com via Resend.
 */

export const SUPPORT_API_BASE = 'https://apex-contact.oasishub.workers.dev';
export const SUPPORT_EMAIL = 'oasiscreationshub@gmail.com';

export const MIN_BLESS_NGN = 100;
export const MAX_BLESS_NGN = 100_000;

export type SupportCategory = 'support' | 'talk' | 'recommendation' | 'report';

export const SUPPORT_CATEGORY_OPTIONS: Array<{ id: SupportCategory; label: string; hint: string }> = [
  { id: 'support', label: 'Support', hint: 'Need a hand with OPay Wrapped' },
  { id: 'talk', label: 'Talk', hint: 'Say hi or share a thought' },
  { id: 'recommendation', label: 'Recommendation', hint: 'An idea for the next version' },
  { id: 'report', label: 'Report', hint: 'Something broke or a number looks off' },
];

export interface SupportNoteInput {
  category: SupportCategory;
  name?: string;
  email?: string;
  message: string;
  page?: string;
  website?: string;
}

export interface SupportNoteResult {
  ok: true;
  message: string;
}

export interface BlessPaymentInit {
  accessCode: string;
  reference: string;
  amount: number;
  currency: string;
}

export interface PaystackCallbacks {
  onSuccess?: () => void;
  onCancel?: () => void;
  onError?: (error?: unknown) => void;
}

interface PaystackPopInstance {
  resumeTransaction(accessCode: string, callbacks: PaystackCallbacks): void;
}

declare global {
  interface Window {
    PaystackPop?: new () => PaystackPopInstance;
  }
}

export function clampBlessAmount(value: unknown): number | null {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  const rounded = Math.round(number / 100) * 100;
  return Math.min(MAX_BLESS_NGN, Math.max(MIN_BLESS_NGN, rounded));
}

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validateSupportNote(input: SupportNoteInput): string | null {
  if (!SUPPORT_CATEGORY_OPTIONS.some((option) => option.id === input.category)) return 'Pick a category.';
  if (input.message.trim().length < 5) return 'Write a little more so the note makes sense.';
  if (input.message.trim().length > 4000) return 'Keep the note under 4000 characters.';
  if (input.name && input.name.trim().length > 80) return 'Name is too long.';
  if (input.email && input.email.trim() && !isValidEmail(input.email)) return 'That email does not look valid.';
  return null;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  return payload ?? {};
}

export async function submitSupportNote(input: SupportNoteInput): Promise<SupportNoteResult> {
  let response: Response;
  try {
    response = await fetch(`${SUPPORT_API_BASE}/api/support`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        category: input.category,
        name: input.name?.trim() || undefined,
        email: input.email?.trim() || undefined,
        message: input.message.trim(),
        page: input.page || (typeof window !== 'undefined' ? window.location.pathname : ''),
        website: input.website || '',
      }),
    });
  } catch {
    throw new Error(`The note could not reach the server. Check your connection or email ${SUPPORT_EMAIL}.`);
  }
  const payload = await readJson(response);
  if (!response.ok || payload.ok !== true) {
    const message = typeof payload.error === 'string' ? payload.error : '';
    throw new Error(message || `The note could not be sent right now. Email ${SUPPORT_EMAIL} directly.`);
  }
  return { ok: true, message: typeof payload.message === 'string' ? payload.message : 'Note sent. Thank you.' };
}

export function loadPaystackInline(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Checkout is not available here.'));
  if (window.PaystackPop) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-paystack-inline]');
    if (existing) {
      existing.addEventListener('load', () => (window.PaystackPop ? resolve() : reject(new Error('Checkout could not load.'))), { once: true });
      existing.addEventListener('error', () => reject(new Error('Checkout could not load. Check your connection and try again.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v2/inline.js';
    script.async = true;
    script.dataset.paystackInline = 'true';
    script.onload = () => {
      if (window.PaystackPop) resolve();
      else reject(new Error('Checkout could not load. Please try again.'));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('Checkout could not load. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });
}

export async function startBlessPayment(input: { amountNGN: number; email: string }): Promise<BlessPaymentInit> {
  const amount = clampBlessAmount(input.amountNGN);
  if (amount === null) throw new Error(`Pick an amount from ₦${MIN_BLESS_NGN} to ₦${MAX_BLESS_NGN.toLocaleString('en-NG')}.`);
  if (!isValidEmail(input.email)) throw new Error('Add a valid email so Paystack can send your receipt.');
  let response: Response;
  try {
    response = await fetch(`${SUPPORT_API_BASE}/api/coffee/init`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amountNGN: amount, email: input.email.trim(), currency: 'NGN', product: 'bless-my-opay' }),
    });
  } catch {
    throw new Error('Checkout could not start. Check your connection and try again.');
  }
  const payload = await readJson(response);
  const accessCode = typeof payload.access_code === 'string' ? payload.access_code : '';
  const reference = typeof payload.reference === 'string' ? payload.reference : '';
  if (!response.ok || !accessCode || !reference) {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'Checkout could not start. Please try again.');
  }
  return {
    accessCode,
    reference,
    amount: typeof payload.amount === 'number' ? payload.amount : amount,
    currency: typeof payload.currency === 'string' ? payload.currency : 'NGN',
  };
}

export async function verifyBlessPayment(reference: string): Promise<{ verified: boolean; amountNGN?: number }> {
  try {
    const response = await fetch(`${SUPPORT_API_BASE}/api/coffee/verify?reference=${encodeURIComponent(reference)}`, {
      headers: { accept: 'application/json' },
    });
    const payload = await readJson(response);
    if (!response.ok || payload.verified !== true) return { verified: false };
    return {
      verified: true,
      amountNGN: typeof payload.amountNGN === 'number' ? payload.amountNGN : undefined,
    };
  } catch {
    return { verified: false };
  }
}
