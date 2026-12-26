export { type Auth, auth, type Session, type SessionUser } from "./auth";
export { AUTH_COOKIE_PREFIX } from "./cookies";
export {
	EMAIL_CODE_ATTEMPTS,
	EMAIL_CODE_LENGTH,
	EMAIL_CODE_TTL_SECONDS,
	settleDeliveries,
} from "./email-code";
export {
	appUrl,
	isGoogleConfigured,
	isMicrosoftConfigured,
} from "./env";
export {
	DISABLED_AUTH_PATHS,
	type Refusal,
	refuseAuthRequest,
} from "./guards";
export {
	type MailMessage,
	type MailSender,
	mailConfigured,
	sendMail,
	setMailSender,
} from "./mail";
export {
	activeOrganizationOf,
	assignableRoles,
	canChangeRole,
	canManageCurrency,
	canRenameWorkspace,
	DEFAULT_WORKSPACE_NAME,
	isWorkspaceAdmin,
	isWorkspaceRole,
	memberRoleOf,
	OWNER_ONLY_MESSAGE,
	removalRefusal,
	resolveActiveOrganization,
	resolveRequestMembership,
	resolveRequestOrganization,
	roleChangeRefusal,
	TEAM_MANAGER_MESSAGE,
	WORKSPACE_ID,
	WORKSPACE_ROLES,
	type WorkspaceRole,
} from "./organization";
export {
	AGENCY_ROLE_LABEL,
	type AgencyRole,
	agencyRole,
	can,
	PERMISSIONS,
	type Permission,
} from "./permissions";
export { consumeQuota, hashedKey } from "./quota";
export {
	CALENDAR_SCOPE,
	GMAIL_SCOPE,
	GOOGLE_PROVIDER_ID,
	hasSyncScopes,
	IDENTITY_SCOPES,
	isMailboxProvider,
	MAILBOX_PROVIDER_IDS,
	type MailboxProviderId,
	MICROSOFT_PROVIDER_ID,
	MICROSOFT_SYNC_SCOPES,
	mailboxGrantsNeeded,
	needsMailboxGrant,
	OUTLOOK_MAIL_SCOPE,
	parseScopes,
	REQUIRED_SCOPES,
	type SignInAccount,
	SYNC_SCOPES,
	SYNC_SCOPES_FOR,
	signsInOnlyWith,
	signsInWithGoogle,
	signsInWithMicrosoft,
} from "./scopes";
export {
	hasPendingInvitation,
	INVITATION_TTL_MS,
	isSafeCallbackURL,
	LEGAL_TEXTS_READY,
	mayCreateAccount,
	mayCreateOrganization,
	nameFromEmail,
	normalizeEmailAddress,
	safeReturnPath,
	signUpOpen,
	TERMS_VERSION,
} from "./sign-up";
export { onSignedIn, type SignedInHandler } from "./signed-in";
export {
	canConfigureSso,
	ssoCallbackBase,
	ssoCallbackURL,
	ssoProviderName,
} from "./sso";
export {
	emailDomain,
	emailMatchesSsoDomains,
	isPublicEmailDomain,
	splitSsoDomains,
} from "./sso-domains";
export {
	hasSignInAllowList,
	isWorkspaceEmail,
	primaryWorkspaceDomain,
	workspaceDomains,
} from "./workspace";
