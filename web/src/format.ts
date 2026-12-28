const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const short = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
});

export const usd = (value: number): string => whole.format(value);
export const usdShort = (value: number): string => short.format(value);
export const pct = (value: number): string => `${value.toFixed(2)}%`;
export const bps = (value: number): string => `${value > 0 ? '+' : ''}${value.toFixed(0)} bps`;
export const days = (value: number): string => `${value.toFixed(1)} days`;
