/** Display names for the backend's payment-method codes (shared by the payments widget and the transactions table). */
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Cash',
  CARD: 'Credit / debit card',
  UPI: 'UPI',
  WALLET: 'Wallet',
  BANK_TRANSFER: 'Bank transfer',
  CREDIT: 'Store credit',
  GIFT_CARD: 'Gift card',
  OTHER: 'Other'
};

export function paymentMethodLabel(code: string): string {
  return PAYMENT_METHOD_LABELS[code] ?? code;
}
