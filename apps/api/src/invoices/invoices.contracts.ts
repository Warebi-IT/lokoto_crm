import { z } from "zod";
import { listInput } from "../trpc/list-input";

export const invoiceListInput = listInput.extend({
	status: z.string().default("all"),
	contact: z.string().default("all"),
	period: z.string().default("all"),
});

export type InvoiceListInput = z.infer<typeof invoiceListInput>;

export const invoiceIdInput = z.object({ id: z.string() });

export const invoiceContractInput = z.object({ rentalContractId: z.string() });

export const invoiceBalancesInput = z.object({
	rentalContractIds: z.array(z.string()).max(100),
});

export const creditNoteInput = z.object({
	id: z.string(),
	reason: z.string().trim().min(1, "Indiquez le motif de l’avoir.").max(255),
});

export type CreditNoteInput = z.infer<typeof creditNoteInput>;
