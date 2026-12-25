import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { ContactsScreen } from "./contacts-screen";

export const metadata: Metadata = {
	title: t.contacts.clients,
};

export default function ContactsPage({
	searchParams,
}: PageProps<"/[slug]/contacts">) {
	return <ContactsScreen searchParams={searchParams} />;
}
