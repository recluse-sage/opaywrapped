/**
 * Pre-rendered 3D still-life assets. Imported through Vite so they are hashed and
 * served from the same origin (also usable inside canvas exports).
 */
export const RENDERS = {
  card: new URL('../assets/renders/card.webp', import.meta.url).href,
  cardSm: new URL('../assets/renders/card-sm.webp', import.meta.url).href,
  receipt: new URL('../assets/renders/receipt.webp', import.meta.url).href,
  receiptSm: new URL('../assets/renders/receipt-sm.webp', import.meta.url).href,
  coins: new URL('../assets/renders/coins.webp', import.meta.url).href,
  coinsSm: new URL('../assets/renders/coins-sm.webp', import.meta.url).href,
  loop: new URL('../assets/renders/loop.webp', import.meta.url).href,
  loopSm: new URL('../assets/renders/loop-sm.webp', import.meta.url).href,
  thankyou: new URL('../assets/renders/thankyou.webp', import.meta.url).href,
  thankyouSm: new URL('../assets/renders/thankyou-sm.webp', import.meta.url).href,
} as const;

export function renderSrcSet(large: string, small: string): string {
  return `${small} 720w, ${large} 1400w`;
}
