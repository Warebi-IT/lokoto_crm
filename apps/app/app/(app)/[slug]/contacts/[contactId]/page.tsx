import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { ContactsScreen } from "../contacts-screen";

export const metadata: Metadata = {
	title: t.contacts.clients,
};

export default function ContactRoute({
	params,
	searchParams,
}: PageProps<"/[slug]/contacts/[contactId]">) {
	return (
		<ContactsScreen
			searchParams={searchParams}
			selectedId={params.then(({ contactId }) => contactId)}
		/>
	);
}
