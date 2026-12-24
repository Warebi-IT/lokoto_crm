import { safeFetch } from "@crm/db/safe-fetch";
import {
	PDFDocument,
	type PDFFont,
	type PDFImage,
	type PDFPage,
	StandardFonts,
} from "pdf-lib";

export interface AgencyParty {
	name: string;
	address: string | null;
	district: string | null;
	city: string | null;
	phone: string | null;
	ninea: string | null;
	rccm: string | null;
	logo: string | null;
}

export interface PdfTable {
	headers: string[];
	rows: string[][];
	widths: number[];
}

export interface PdfBlock {
	title?: string;
	lines?: string[];
	table?: PdfTable;
}

export interface PdfDocumentSpec {
	title: string;
	subtitle: string[];
	agency: AgencyParty;
	blocks: PdfBlock[];
	signature?: { dataUrl: string; caption: string } | null;
}

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const WIDTH = PAGE.width - MARGIN * 2;
const LOGO_MAX_BYTES = 1024 * 1024;

export function money(amount: number, currency: string): string {
	const figure = new Intl.NumberFormat("fr-FR", {
		maximumFractionDigits: currency === "XOF" ? 0 : 2,
	}).format(amount);

	return `${figure} ${currency === "XOF" ? "FCFA" : currency}`;
}

export function frenchDate(value: Date | string): string {
	return new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Dakar" }).format(
		new Date(value),
	);
}

function printable(font: PDFFont, value: string): string {
	return Array.from(value.replace(/\s/g, " "))
		.map((character) => {
			try {
				font.encodeText(character);
				return character;
			} catch {
				return "?";
			}
		})
		.join("");
}

function wrap(
	font: PDFFont,
	value: string,
	size: number,
	width: number,
): string[] {
	const lines: string[] = [];
	let current = "";

	for (const word of printable(font, value).split(" ")) {
		const candidate = current ? `${current} ${word}` : word;
		if (font.widthOfTextAtSize(candidate, size) <= width || !current) {
			current = candidate;
			continue;
		}
		lines.push(current);
		current = word;
	}

	lines.push(current);

	return lines;
}

async function logoImage(
	document: PDFDocument,
	url: string | null,
): Promise<PDFImage | null> {
	if (!url) return null;

	try {
		const result = await safeFetch(url, { timeoutMs: 5000 });
		if (!result?.response.ok) return null;

		const type = result.response.headers.get("content-type") ?? "";
		const bytes = await result.response.arrayBuffer();
		if (bytes.byteLength > LOGO_MAX_BYTES) return null;
		if (type.startsWith("image/png")) return await document.embedPng(bytes);
		if (type.startsWith("image/jpeg")) return await document.embedJpg(bytes);

		return null;
	} catch {
		return null;
	}
}

export async function renderPdf(spec: PdfDocumentSpec): Promise<Uint8Array> {
	const document = await PDFDocument.create();
	const regular = await document.embedFont(StandardFonts.Helvetica);
	const bold = await document.embedFont(StandardFonts.HelveticaBold);
	let page: PDFPage = document.addPage([PAGE.width, PAGE.height]);
	let y = PAGE.height - MARGIN;

	const room = (height: number) => {
		if (y - height >= MARGIN) return;
		page = document.addPage([PAGE.width, PAGE.height]);
		y = PAGE.height - MARGIN;
	};

	const write = (
		value: string,
		options: { size?: number; font?: PDFFont } = {},
	) => {
		const size = options.size ?? 10;
		const font = options.font ?? regular;

		for (const line of wrap(font, value, size, WIDTH)) {
			room(size + 4);
			y -= size + 4;
			page.drawText(line, { x: MARGIN, y, size, font });
		}
	};

	const logo = await logoImage(document, spec.agency.logo);
	if (logo) {
		const scale = Math.min(120 / logo.width, 48 / logo.height, 1);
		page.drawImage(logo, {
			x: PAGE.width - MARGIN - logo.width * scale,
			y: y - logo.height * scale,
			width: logo.width * scale,
			height: logo.height * scale,
		});
	}

	const { agency } = spec;
	write(agency.name, { size: 14, font: bold });
	for (const line of [
		[agency.address, agency.district, agency.city].filter(Boolean).join(", "),
		agency.phone ? `Tél. ${agency.phone}` : "",
		[
			agency.ninea ? `NINEA ${agency.ninea}` : "",
			agency.rccm ? `RCCM ${agency.rccm}` : "",
		]
			.filter(Boolean)
			.join("   "),
	]) {
		if (line) write(line);
	}

	y -= 16;
	write(spec.title, { size: 16, font: bold });
	for (const line of spec.subtitle) write(line);

	for (const block of spec.blocks) {
		y -= 12;
		if (block.title) write(block.title, { size: 11, font: bold });
		for (const line of block.lines ?? []) write(line);

		if (!block.table) continue;

		const { headers, rows, widths } = block.table;
		for (const [index, row] of [headers, ...rows].entries()) {
			const font = index === 0 ? bold : regular;
			const cells = row.map((cell, column) =>
				wrap(font, cell, 10, (widths[column] ?? 0.25) * WIDTH - 6),
			);
			const height = Math.max(...cells.map((cell) => cell.length)) * 13 + 3;
			room(height);

			let x = MARGIN;
			for (const [column, cell] of cells.entries()) {
				const width = (widths[column] ?? 0.25) * WIDTH;
				for (const [line, value] of cell.entries()) {
					page.drawText(value, {
						x: column === 0 ? x : x + width - font.widthOfTextAtSize(value, 10),
						y: y - 13 * (line + 1),
						size: 10,
						font,
					});
				}
				x += width;
			}
			y -= height;
		}
	}

	if (spec.signature) {
		y -= 16;
		room(110);
		write(spec.signature.caption, { font: bold });
		const image = await document.embedPng(spec.signature.dataUrl);
		const scale = Math.min(220 / image.width, 80 / image.height, 1);
		y -= image.height * scale + 4;
		page.drawImage(image, {
			x: MARGIN,
			y,
			width: image.width * scale,
			height: image.height * scale,
		});
	}

	return await document.save();
}
