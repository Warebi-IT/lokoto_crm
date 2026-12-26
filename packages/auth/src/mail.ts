const RESEND_URL = "https://api.resend.com/emails";

export type MailMessage = {
	to: string | readonly string[];
	subject: string;
	text: string;
};

export type MailSender = (message: MailMessage) => Promise<boolean>;

let override: MailSender | null = null;

export function setMailSender(sender: MailSender | null): void {
	override = sender;
}

function resendConfig(): { key: string; from: string } | null {
	const key = process.env.RESEND_API_KEY;
	const from = process.env.NOTIFICATION_FROM_EMAIL;
	return key && from ? { key, from } : null;
}

export function mailConfigured(): boolean {
	return override !== null || resendConfig() !== null;
}

export async function sendMail(message: MailMessage): Promise<boolean> {
	if (override) return override(message);

	const config = resendConfig();
	if (!config) return false;

	try {
		const response = await fetch(RESEND_URL, {
			method: "POST",
			headers: {
				authorization: `Bearer ${config.key}`,
				"content-type": "application/json",
			},
			body: JSON.stringify({
				from: config.from,
				to: typeof message.to === "string" ? [message.to] : [...message.to],
				subject: message.subject,
				text: message.text,
			}),
		});

		if (!response.ok) {
			console.warn(`[mail] Resend refused a message (${response.status})`);
		}

		return response.ok;
	} catch (error) {
		console.warn(
			`[mail] Resend could not be reached: ${error instanceof Error ? error.name : "error"}`,
		);
		return false;
	}
}
