/** All money is integer kobo. */
export const naira = (n: number) => Math.round(n * 100);
export const formatNaira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
