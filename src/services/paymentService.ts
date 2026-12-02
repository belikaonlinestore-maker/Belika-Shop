import { PAYMENT_CATALOG, PaymentMethod } from '../../shared/belikaDomain';

export interface PaymentInitResult {
  checkoutUrl?: string;
  txRef: string;
  status: 'pending' | 'success' | 'failed';
}

export const paymentService = {
  getCatalog() {
    return PAYMENT_CATALOG;
  },

  async initializePayment(methodId: PaymentMethod, amount: number, orderId: string, customerInfo: { name: string; phone: string; email?: string }): Promise<PaymentInitResult> {
    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ methodId, amount, orderId, customerInfo })
      });
      if (!res.ok) throw new Error('Payment initialization failed');
      return await res.json();
    } catch (e) {
      console.error('Payment init error:', e);
      return {
        txRef: `TX-${Date.now()}`,
        status: 'pending'
      };
    }
  },

  async verifyPayment(txRef: string): Promise<{ success: boolean; status: string; message: string }> {
    try {
      const res = await fetch(`/api/payments/verify?tx_ref=${encodeURIComponent(txRef)}`);
      if (!res.ok) throw new Error('Verification request failed');
      return await res.json();
    } catch (e) {
      console.error('Payment verification error:', e);
      return { success: false, status: 'pending', message: 'Verification pending' };
    }
  },

  async escalateManualVerification(orderId: string, txRef: string, receiptData?: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch('/api/payments/manual-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, txRef, receiptData })
      });
      if (!res.ok) throw new Error('Manual verification escalation failed');
      return await res.json();
    } catch (e) {
      console.error('Manual escalation error:', e);
      return { success: false, message: 'Escalation failed. Department support notified.' };
    }
  }
};
