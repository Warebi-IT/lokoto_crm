import { describe, expect, it } from "bun:test";
import { DEFAULT_WORKSPACE_NAME } from "@crm/auth";
import { workspaceLabel } from "../lib/workspace-label";

describe("what the header calls this install", () => {
	it("says Lokoto before anybody has named the agency", () => {
		expect(workspaceLabel(DEFAULT_WORKSPACE_NAME)).toBe("Lokoto");
	});

	it("falls back to Lokoto while the agency is still loading", () => {
		expect(workspaceLabel(undefined)).toBe("Lokoto");
		expect(workspaceLabel("")).toBe("Lokoto");
		expect(workspaceLabel("   ")).toBe("Lokoto");
	});

	it("shows the agency name as it was typed, without a suffix", () => {
		expect(workspaceLabel("Dakar Auto")).toBe("Dakar Auto");
		expect(workspaceLabel("  Dakar Auto  ")).toBe("Dakar Auto");
		expect(workspaceLabel("Acme CRM")).toBe("Acme CRM");
	});
});
