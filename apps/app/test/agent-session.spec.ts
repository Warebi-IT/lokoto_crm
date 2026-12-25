import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import type { MessageStreamEvent, SessionState } from "eve/client";
import { recordCopy, recordFilter, recordHeader } from "../lib/agent-record";
import { classify, composerState, eventsOf } from "../lib/agent-session";

const NOW = Date.parse("2026-08-01T12:00:00.000Z");

const event = (
	type: string,
	at: string = "2026-08-01T12:00:00.000Z",
): MessageStreamEvent =>
	({ type, data: {}, meta: { id: `evt_${type}`, at } }) as MessageStreamEvent;

const parked: SessionState = {
	sessionId: "wrun_1",
	continuationToken: "eve:live",
	streamIndex: 3,
};

const unparked: SessionState = { sessionId: "wrun_1", streamIndex: 3 };

describe("classify", () => {
	it("trusts the token over any reading of the events", () => {
		expect(classify(parked, [event("message.appended")], NOW)).toBe("ready");
	});

	it("knows a terminal session cannot be continued", () => {
		expect(classify(unparked, [event("session.completed")], NOW)).toBe("ended");
		expect(classify(unparked, [event("session.failed")], NOW)).toBe("ended");
	});

	it("reads a turn still emitting as working", () => {
		const recent = event("message.appended", "2026-08-01T11:59:30.000Z");

		expect(classify(unparked, [recent], NOW)).toBe("working");
	});

	it("retires a turn that stopped mid-sentence", () => {
		const stalled = event("message.appended", "2026-08-01T11:50:00.000Z");

		expect(classify(unparked, [stalled], NOW)).toBe("ended");
	});

	it("does not retire a live turn for want of a timestamp", () => {
		const undated = { type: "step.started", data: {}, meta: { id: "x" } };

		expect(classify(unparked, [undated as MessageStreamEvent], NOW)).toBe(
			"working",
		);
	});
});

describe("the composer", () => {
	it("takes input on a parked thread, and on one not started yet", () => {
		expect(
			composerState({ status: "ready", session: parked, events: [] }, false),
		).toEqual({ locked: false, ended: false });
		expect(composerState({ status: "new" }, false)).toEqual({
			locked: false,
			ended: false,
		});
		expect(composerState(undefined, false)).toEqual({
			locked: false,
			ended: false,
		});
	});

	it("holds input while a turn is in flight, from either side", () => {
		expect(
			composerState({ status: "ready", session: parked, events: [] }, true)
				.locked,
		).toBe(true);
		expect(
			composerState(
				{ status: "working", session: unparked, events: [] },
				false,
			),
		).toEqual({ locked: true, ended: false });
	});

	it("says an ended thread is ended rather than merely busy", () => {
		expect(
			composerState({ status: "ended", session: unparked, events: [] }, false),
		).toEqual({ locked: true, ended: true });
	});

	it("lets somebody type when the agent could not be reached", () => {
		expect(composerState({ status: "offline", events: [] }, false)).toEqual({
			locked: false,
			ended: false,
		});
	});
});

describe("eventsOf", () => {
	it("renders the transcript in every state that has one", () => {
		const events = [event("message.completed")];

		expect(eventsOf({ status: "offline", events })).toEqual(events);
		expect(eventsOf({ status: "ended", session: unparked, events })).toEqual(
			events,
		);
		expect(eventsOf({ status: "new" })).toEqual([]);
		expect(eventsOf(undefined)).toEqual([]);
	});
});

describe("record context", () => {
	it("asks about the thing you are actually looking at", () => {
		expect(recordCopy("contact").title).toBe("Ask about this person");
		expect(recordCopy("vehicle").title).toBe("Ask about this vehicle");
		expect(recordCopy("rentalContract").title).toBe(
			"Ask about this rental contract",
		);
	});

	it("offers questions that suit the record", () => {
		expect(recordCopy("vehicle").suggestions.join(" ")).not.toContain("person");
		expect(recordCopy("contact").suggestions[0]).toBe("Who is this person?");
	});

	it("tells the agent which record it is on", () => {
		expect(recordHeader({ kind: "contact", id: "c1" })).toEqual({
			"x-crm-contact": "c1",
		});
		expect(recordHeader({ kind: "vehicle", id: "v1" })).toEqual({
			"x-crm-vehicle": "v1",
		});
		expect(recordHeader({ kind: "rentalContract", id: "rc1" })).toEqual({
			"x-crm-rental-contract": "rc1",
		});
	});

	it("files a conversation under one record and no other", () => {
		expect(recordFilter({ kind: "rentalContract", id: "rc1" })).toEqual({
			rentalContractId: "rc1",
		});
		expect(Object.keys(recordFilter({ kind: "vehicle", id: "v1" }))).toEqual([
			"vehicleId",
		]);
	});
});

describe("the panel", () => {
	const source = () =>
		readFileSync(
			new URL("../components/crm/agent-panel.tsx", import.meta.url),
			"utf8",
		);

	it("takes its copy from the record, never from a literal", () => {
		for (const kind of ["contact", "vehicle", "rentalContract"] as const) {
			const copy = recordCopy(kind);
			for (const literal of [copy.title, copy.blurb, copy.placeholder]) {
				expect(source()).not.toContain(literal);
			}
		}
	});

	it("offers a way out of a thread that has ended", () => {
		expect(source()).toContain("Start a new conversation");
		expect(source()).toContain("onClick={onNewThread}");
	});
});

describe("the record sheet", () => {
	it("keeps the agent tab mounted behind the others", () => {
		for (const path of [
			"record-sheet/contact-sheet.tsx",
			"record-sheet/vehicle-sheet.tsx",
			"contract-page/rental-contract-page.tsx",
		]) {
			const source = readFileSync(
				new URL(`../components/crm/${path}`, import.meta.url),
				"utf8",
			);

			expect(source).toContain("keepMounted: true");
		}

		const contractPage = readFileSync(
			new URL(
				"../components/crm/contract-page/rental-contract-page.tsx",
				import.meta.url,
			),
			"utf8",
		);

		expect(contractPage).toContain("data-[state=inactive]:hidden");

		const sheet = readFileSync(
			new URL("../components/detail-sheet.tsx", import.meta.url),
			"utf8",
		);

		expect(sheet).toContain("tab.keepMounted && opened.has(tab.value)");
		expect(sheet).toContain("data-[state=inactive]:hidden");
	});
});
