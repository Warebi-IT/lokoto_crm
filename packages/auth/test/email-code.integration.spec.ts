import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
} from "bun:test";
import { db } from "@crm/db";
import { handleOAuthUserInfo } from "better-auth/oauth2";
import { auth } from "../src/auth";
import { setClientIp } from "../src/client-ip";
import { settleDeliveries } from "../src/email-code";
import { type MailMessage, setMailSender } from "../src/mail";

const suffix = (process.env.TEST_RUN_ID ?? "email-code-spec").toLowerCase();
const allowed = `code.${suffix}@lokoto-code.test`;
const stranger = `stranger.${suffix}@elsewhere.test`;
const realAllowList = process.env.ALLOWED_SIGN_IN;
const realSignUp = process.env.SIGN_UP_OPEN;

const sent: MailMessage[] = [];
const origin = auth.options.trustedOrigins?.[0] ?? "http://localhost:3000";

let ipCounter = 0;
let ip = "";

function request(path: string, body: unknown, from = ip) {
	const headers = new Headers({ "content-type": "application/json", origin });
	setClientIp(headers, from, process.env.BETTER_AUTH_SECRET);
	return auth.handler(
		new Request(`${auth.options.baseURL}/api/auth${path}`, {
			method: "POST",
			headers,
			body: JSON.stringify(body),
		}),
	);
}

const sendCode = (email: string, from?: string) =>
	request("/email-otp/send-verification-otp", { email, type: "sign-in" }, from);

const signIn = (email: string, otp: string) =>
	request("/sign-in/email-otp", { email, otp });

async function codeFor(email: string): Promise<string> {
	await settleDeliveries();
	const message = sent.filter((entry) => entry.to === email).at(-1);
	const code = message?.text.match(/\b(\d{6})\b/)?.[1];
	if (!code) throw new Error(`No code was sent to ${email}`);
	return code;
}

async function clearAll() {
	const users = await db.user.findMany({
		where: { email: { in: [allowed, stranger] } },
		select: { id: true },
	});
	const ids = users.map((user) => user.id);
	await db.session.deleteMany({ where: { userId: { in: ids } } });
	await db.account.deleteMany({ where: { userId: { in: ids } } });
	await db.user.deleteMany({ where: { id: { in: ids } } });
	await db.verification.deleteMany({
		where: { identifier: { contains: suffix } },
	});
	await db.rateLimit.deleteMany({
		where: {
			OR: [
				{ key: { startsWith: "email-code:" } },
				{ key: { contains: "email-otp" } },
			],
		},
	});
}

beforeAll(() => {
	setMailSender(async (message) => {
		sent.push(message);
		return true;
	});
});

beforeEach(async () => {
	process.env.ALLOWED_SIGN_IN = "lokoto-code.test";
	delete process.env.SIGN_UP_OPEN;
	ipCounter += 1;
	ip = `198.51.100.${ipCounter}`;
	sent.length = 0;
	await clearAll();
});

afterEach(() => {
	if (realAllowList === undefined) delete process.env.ALLOWED_SIGN_IN;
	else process.env.ALLOWED_SIGN_IN = realAllowList;
	if (realSignUp === undefined) delete process.env.SIGN_UP_OPEN;
	else process.env.SIGN_UP_OPEN = realSignUp;
});

afterAll(async () => {
	setMailSender(null);
	await clearAll();
});

describe("sign-in with an e-mail code", () => {
	it("signs an allowed address in and stores the code hashed", async () => {
		expect((await sendCode(allowed)).status).toBe(200);
		const code = await codeFor(allowed);

		const stored = await db.verification.findFirstOrThrow({
			where: { identifier: { contains: allowed } },
			select: { value: true },
		});
		expect(stored.value).not.toContain(code);

		const response = await signIn(allowed, code);
		expect(response.status).toBe(200);
		expect(
			(await db.user.findFirstOrThrow({ where: { email: allowed } }))
				.emailVerified,
		).toBe(true);
	});

	it("refuses a wrong code", async () => {
		await sendCode(allowed);
		const code = await codeFor(allowed);
		const wrong = code === "000000" ? "111111" : "000000";

		expect((await signIn(allowed, wrong)).status).toBe(400);
		expect(await db.user.count({ where: { email: allowed } })).toBe(0);
	});

	it("refuses an expired code", async () => {
		await sendCode(allowed);
		const code = await codeFor(allowed);
		await db.verification.updateMany({
			where: { identifier: { contains: allowed } },
			data: { expiresAt: new Date(Date.now() - 1000) },
		});

		expect((await signIn(allowed, code)).status).toBe(400);
	});

	it("refuses a code used twice", async () => {
		await sendCode(allowed);
		const code = await codeFor(allowed);

		expect((await signIn(allowed, code)).status).toBe(200);
		expect((await signIn(allowed, code)).status).toBe(400);
	});

	it("refuses the right code after five wrong ones", async () => {
		await sendCode(allowed);
		const code = await codeFor(allowed);
		const wrong = code === "000000" ? "111111" : "000000";

		for (let attempt = 0; attempt < 5; attempt++) {
			await signIn(allowed, wrong);
		}

		expect((await signIn(allowed, code)).status).not.toBe(200);
	});

	it("refuses a fourth code for one address within 15 minutes", async () => {
		for (let send = 0; send < 3; send++) {
			const from = `203.0.113.${send + 1}`;
			await db.rateLimit.deleteMany({
				where: { key: { contains: "email-otp" } },
			});
			expect((await sendCode(allowed, from)).status).toBe(200);
		}

		await db.rateLimit.deleteMany({
			where: { key: { contains: "email-otp" } },
		});
		expect((await sendCode(allowed, "203.0.113.9")).status).toBe(429);
	});

	it("refuses an eleventh code from one IP within an hour", async () => {
		for (let send = 0; send < 10; send++) {
			await db.rateLimit.deleteMany({
				where: { key: { contains: "email-otp" } },
			});
			expect(
				(await sendCode(`ip${send}.${suffix}@lokoto-code.test`)).status,
			).toBe(200);
		}

		await db.rateLimit.deleteMany({
			where: { key: { contains: "email-otp" } },
		});
		expect((await sendCode(`ip-last.${suffix}@lokoto-code.test`)).status).toBe(
			429,
		);
	});

	it("answers the same whether or not an account may exist", async () => {
		const known = await sendCode(allowed);
		await db.rateLimit.deleteMany({
			where: { key: { contains: "email-otp" } },
		});
		const unknown = await sendCode(stranger);

		expect(unknown.status).toBe(known.status);
		expect(await unknown.text()).toBe(await known.text());

		await settleDeliveries();
		expect(sent.some((message) => message.to === stranger)).toBe(false);
	});

	it("refuses an account to a stranger while sign-up is closed", async () => {
		await db.verification.deleteMany({
			where: { identifier: { contains: stranger } },
		});
		expect((await signIn(stranger, "123456")).status).toBe(400);
		expect(await db.user.count({ where: { email: stranger } })).toBe(0);
	});

	it("lets a code user add Google later without a second account", async () => {
		await sendCode(allowed);
		expect((await signIn(allowed, await codeFor(allowed))).status).toBe(200);
		const user = await db.user.findFirstOrThrow({ where: { email: allowed } });

		const result = await handleOAuthUserInfo(
			{ context: await auth.$context, headers: new Headers() } as never,
			{
				userInfo: {
					id: `${suffix}-google`,
					email: allowed,
					emailVerified: true,
					name: "Awa",
				},
				account: {
					providerId: "google",
					accountId: `${suffix}-google`,
					accessToken: "token",
				},
			} as never,
		);

		expect(result.error).toBeFalsy();
		expect(await db.user.count({ where: { email: allowed } })).toBe(1);
		expect(
			await db.account.count({
				where: { userId: user.id, providerId: "google" },
			}),
		).toBe(1);
	});
});
