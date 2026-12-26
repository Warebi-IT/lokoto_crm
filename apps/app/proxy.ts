import { AUTH_COOKIE_PREFIX } from "@crm/auth/cookies";
import { signUpOpen } from "@crm/auth/sign-up-open";
import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { isMarketing } from "@/lib/env";
import {
	JOIN_PATH,
	ONBOARDING_PATH,
	readWorkspaceGate,
} from "@/lib/onboarding";
import { workspaceUrl } from "@/lib/workspace-url";

const LANDING_PATH = "/";

const SIGN_IN_PATH = "/sign-in";

const SIGN_UP_PATH = "/inscription";

const UNGATED = ["/grant-access", "/eve", "/invitation"];

const PUBLIC_AGENCY_PAGES = "/a";

const PUBLIC_PAGES = ["/conditions", "/confidentialite"];

const INVITATION_PAGES = "/invitation";

const SECTIONS = ["/contacts", "/vehicles", "/rental-contracts", "/settings"];

export async function proxy(request: NextRequest) {
	const { pathname } = request.nextUrl;

	if (
		pathname === SIGN_IN_PATH ||
		isUnder(pathname, PUBLIC_AGENCY_PAGES) ||
		PUBLIC_PAGES.some((page) => isUnder(pathname, page))
	) {
		return NextResponse.next();
	}

	if (
		getSessionCookie(request, { cookiePrefix: AUTH_COOKIE_PREFIX }) === null
	) {
		if (pathname === LANDING_PATH && signUpOpen()) {
			return NextResponse.redirect(new URL(SIGN_UP_PATH, request.nextUrl));
		}

		return isPublic(pathname) ||
			isUnder(pathname, INVITATION_PAGES) ||
			isUnder(pathname, SIGN_UP_PATH)
			? NextResponse.next()
			: NextResponse.redirect(new URL(SIGN_IN_PATH, request.nextUrl));
	}

	if (isUngated(pathname)) return NextResponse.next();

	const workspace = await readWorkspaceGate(request);

	if (isUnder(pathname, SIGN_UP_PATH)) {
		if (workspace.gate === "settled" && workspace.slug) {
			return NextResponse.redirect(
				new URL(workspaceUrl(workspace.slug), request.nextUrl),
			);
		}

		if (workspace.gate === "required") return sendTo(ONBOARDING_PATH, request);

		return NextResponse.next();
	}

	if (workspace.gate === "join") return sendTo(JOIN_PATH, request);

	if (workspace.gate === "required") return sendTo(ONBOARDING_PATH, request);

	if (workspace.gate !== "settled" || !workspace.slug)
		return NextResponse.next();

	return sendTo(appPath(pathname, workspace.slug), request);
}

function appPath(pathname: string, slug: string): string {
	if (pathname === LANDING_PATH || isSetup(pathname)) {
		return workspaceUrl(slug);
	}

	if (SECTIONS.some((section) => isUnder(pathname, section))) {
		return workspaceUrl(slug, pathname);
	}

	const [first, ...rest] = pathname.slice(1).split("/");

	if (first === slug) return pathname;

	return workspaceUrl(slug, rest.length ? `/${rest.join("/")}` : "/");
}

function isUnder(pathname: string, prefix: string): boolean {
	return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isPublic(pathname: string): boolean {
	return pathname === LANDING_PATH && isMarketing();
}

function isUngated(pathname: string): boolean {
	return UNGATED.some((prefix) => isUnder(pathname, prefix));
}

function isSetup(pathname: string): boolean {
	return pathname === ONBOARDING_PATH || pathname === JOIN_PATH;
}

function sendTo(path: string, request: NextRequest): NextResponse {
	if (request.nextUrl.pathname === path) return NextResponse.next();

	const url = new URL(path, request.nextUrl);
	url.search = request.nextUrl.search;

	return NextResponse.redirect(url);
}

export const config = {
	matcher: [
		"/((?!api|_next/static|_next/image|.*\\.(?:ico|png|svg|jpg|jpeg|gif|webp|webmanifest)$).*)",
	],
};
