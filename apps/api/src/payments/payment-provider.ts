export interface PaymentRequest {
	amount: number;
	currency: string;
	reference: string;
}

export type PaymentProviderResult =
	| { supported: false }
	| { supported: true; transactionId: string };

export interface PaymentProvider {
	charge(request: PaymentRequest): Promise<PaymentProviderResult>;
	hold(request: PaymentRequest): Promise<PaymentProviderResult>;
	release(transactionId: string): Promise<PaymentProviderResult>;
	refund(transactionId: string, amount: number): Promise<PaymentProviderResult>;
}

const UNSUPPORTED: PaymentProviderResult = { supported: false };

export const manualPaymentProvider: PaymentProvider = {
	charge: async () => UNSUPPORTED,
	hold: async () => UNSUPPORTED,
	release: async () => UNSUPPORTED,
	refund: async () => UNSUPPORTED,
};
