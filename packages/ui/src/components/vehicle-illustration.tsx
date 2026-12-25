import { cn } from "@crm/ui/lib/utils";
import type { CSSProperties } from "react";

export type VehicleDrawing =
	| "sedan"
	| "suv"
	| "pickup"
	| "minibus"
	| "truck"
	| "motorcycle"
	| "scooter";

export type VehicleShade =
	| "white"
	| "black"
	| "grey"
	| "red"
	| "blue"
	| "green"
	| "yellow"
	| "beige";

const DRAWINGS: Record<VehicleDrawing, string> = {
	sedan:
		"<ellipse cx=\"161\" cy=\"148\" rx=\"137\" ry=\"4\" fill=\"#121414\" fill-opacity=\".14\"/><path d=\"M24 108C24 94 32 87 50 84L78 80C96 60 114 48 146 47L178 47C204 47 220 58 238 76L272 82C290 86 298 94 298 108V118Q298 126 290 126H32Q24 126 24 118Z\" fill=\"var(--vehicule)\"/><path d=\"M24 106H298V118Q298 126 290 126H32Q24 126 24 118Z\" fill=\"var(--vehicule-ombre)\"/><path d=\"M94 78C108 62 122 55 144 55H154V78Z\" fill=\"#22302a\"/><path d=\"M162 55H178C198 55 210 63 224 78H162Z\" fill=\"#22302a\"/><path d=\"M126 58L112 78H122L136 56Z M180 55L172 78H180L188 56Z\" fill=\"#4d6157\" fill-opacity=\".6\"/><path d=\"M158 82V120M100 84C96 96 96 104 98 112M224 82C228 92 230 100 228 110\" stroke=\"#121414\" stroke-opacity=\".22\" stroke-width=\"2\" fill=\"none\"/><rect x=\"140\" y=\"88\" width=\"12\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><rect x=\"204\" y=\"88\" width=\"12\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><path d=\"M276 89L294 94Q297 98 297 102H282Q276 98 276 89Z\" fill=\"#fff6d6\"/><path d=\"M26 92H40Q42 98 38 102H24Q24 96 26 92Z\" fill=\"#d64a3a\"/><path d=\"M51 126A27 27 0 0 1 105 126Z\" fill=\"#121414\" fill-opacity=\".85\"/><path d=\"M215 126A27 27 0 0 1 269 126Z\" fill=\"#121414\" fill-opacity=\".85\"/><circle cx=\"78\" cy=\"126\" r=\"22\" fill=\"#121414\"/><circle cx=\"78\" cy=\"126\" r=\"12.8\" fill=\"#e9eeea\"/><circle cx=\"78\" cy=\"126\" r=\"3.5\" fill=\"#121414\"/><path d=\"M78 115.0V137.0M68.5 120.5L87.5 131.5M68.5 131.5L87.5 120.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/><circle cx=\"242\" cy=\"126\" r=\"22\" fill=\"#121414\"/><circle cx=\"242\" cy=\"126\" r=\"12.8\" fill=\"#e9eeea\"/><circle cx=\"242\" cy=\"126\" r=\"3.5\" fill=\"#121414\"/><path d=\"M242 115.0V137.0M232.5 120.5L251.5 131.5M232.5 131.5L251.5 120.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/>",
	suv:
		"<ellipse cx=\"161\" cy=\"148\" rx=\"137\" ry=\"4\" fill=\"#121414\" fill-opacity=\".14\"/><path d=\"M26 100C26 82 30 76 42 74L60 46Q64 38 76 38H190C206 38 214 42 224 54L240 72L276 78C292 81 298 90 298 104V114Q298 124 288 124H36Q26 124 26 114Z\" fill=\"var(--vehicule)\"/><path d=\"M26 104H298V114Q298 124 288 124H36Q26 124 26 114Z\" fill=\"var(--vehicule-ombre)\"/><path d=\"M80 34H194\" stroke=\"#121414\" stroke-width=\"4\" stroke-linecap=\"round\"/><path d=\"M92 34V39M182 34V39\" stroke=\"#121414\" stroke-width=\"4\"/><path d=\"M58 72L70 50Q72 46 78 46H96V72Z\" fill=\"#22302a\"/><path d=\"M104 46H150V72H104Z\" fill=\"#22302a\"/><path d=\"M158 46H190C200 46 206 49 212 56L225 72H158Z\" fill=\"#22302a\"/><path d=\"M120 46L110 72H120L130 46Z M182 46L172 72H182L192 46Z\" fill=\"#4d6157\" fill-opacity=\".6\"/><path d=\"M100 78V116M154 78V118M228 78C231 90 231 100 229 108\" stroke=\"#121414\" stroke-opacity=\".22\" stroke-width=\"2\" fill=\"none\"/><rect x=\"134\" y=\"84\" width=\"13\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><rect x=\"204\" y=\"84\" width=\"13\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><path d=\"M274 84L293 89Q297 94 297 100H280Q274 95 274 84Z\" fill=\"#fff6d6\"/><rect x=\"26\" y=\"80\" width=\"9\" height=\"20\" rx=\"3\" fill=\"#d64a3a\"/><path d=\"M51 124A29 29 0 0 1 109 124Z\" fill=\"#121414\" fill-opacity=\".85\"/><path d=\"M213 124A29 29 0 0 1 271 124Z\" fill=\"#121414\" fill-opacity=\".85\"/><circle cx=\"80\" cy=\"124\" r=\"24\" fill=\"#121414\"/><circle cx=\"80\" cy=\"124\" r=\"13.9\" fill=\"#e9eeea\"/><circle cx=\"80\" cy=\"124\" r=\"3.8\" fill=\"#121414\"/><path d=\"M80 112.0V136.0M69.7 118.0L90.3 130.0M69.7 130.0L90.3 118.0\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/><circle cx=\"242\" cy=\"124\" r=\"24\" fill=\"#121414\"/><circle cx=\"242\" cy=\"124\" r=\"13.9\" fill=\"#e9eeea\"/><circle cx=\"242\" cy=\"124\" r=\"3.8\" fill=\"#121414\"/><path d=\"M242 112.0V136.0M231.7 118.0L252.3 130.0M231.7 130.0L252.3 118.0\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/>",
	pickup:
		"<ellipse cx=\"161\" cy=\"148\" rx=\"145\" ry=\"4\" fill=\"#121414\" fill-opacity=\".14\"/><path d=\"M16 76H134V48Q134 38 146 38H194C208 38 215 43 224 55L238 73L280 79C298 82 304 90 304 104V114Q304 122 296 122H24Q16 122 16 114Z\" fill=\"var(--vehicule)\"/><path d=\"M16 102H304V114Q304 122 296 122H24Q16 122 16 114Z\" fill=\"var(--vehicule-ombre)\"/><path d=\"M14 70H132V78H14Z\" fill=\"var(--vehicule-ombre)\"/><path d=\"M120 70V46H132\" stroke=\"#121414\" stroke-width=\"5\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M142 72V50Q142 46 148 46H168V72Z\" fill=\"#22302a\"/><path d=\"M176 46H193C203 46 208 50 213 57L224 72H176Z\" fill=\"#22302a\"/><path d=\"M192 46L184 72H193L202 47Z\" fill=\"#4d6157\" fill-opacity=\".6\"/><path d=\"M136 80V116M172 78V116M228 78C231 88 231 98 229 106\" stroke=\"#121414\" stroke-opacity=\".22\" stroke-width=\"2\" fill=\"none\"/><rect x=\"152\" y=\"84\" width=\"13\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><rect x=\"206\" y=\"84\" width=\"13\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><path d=\"M280 84L300 90Q303 95 303 100H286Q280 96 280 84Z\" fill=\"#fff6d6\"/><rect x=\"16\" y=\"82\" width=\"8\" height=\"18\" rx=\"3\" fill=\"#d64a3a\"/><path d=\"M45 124A29 29 0 0 1 103 124Z\" fill=\"#121414\" fill-opacity=\".85\"/><path d=\"M219 124A29 29 0 0 1 277 124Z\" fill=\"#121414\" fill-opacity=\".85\"/><circle cx=\"74\" cy=\"124\" r=\"24\" fill=\"#121414\"/><circle cx=\"74\" cy=\"124\" r=\"13.9\" fill=\"#e9eeea\"/><circle cx=\"74\" cy=\"124\" r=\"3.8\" fill=\"#121414\"/><path d=\"M74 112.0V136.0M63.7 118.0L84.3 130.0M63.7 130.0L84.3 118.0\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/><circle cx=\"248\" cy=\"124\" r=\"24\" fill=\"#121414\"/><circle cx=\"248\" cy=\"124\" r=\"13.9\" fill=\"#e9eeea\"/><circle cx=\"248\" cy=\"124\" r=\"3.8\" fill=\"#121414\"/><path d=\"M248 112.0V136.0M237.7 118.0L258.3 130.0M237.7 130.0L258.3 118.0\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/>",
	minibus:
		"<ellipse cx=\"161\" cy=\"148\" rx=\"149\" ry=\"4\" fill=\"#121414\" fill-opacity=\".14\"/><path d=\"M12 40Q12 24 28 24H232C254 24 264 32 276 54L288 74C302 80 308 88 308 102V114Q308 124 298 124H22Q12 124 12 114Z\" fill=\"var(--vehicule)\"/><path d=\"M12 98H308V114Q308 124 298 124H22Q12 124 12 114Z\" fill=\"var(--vehicule-ombre)\"/><path d=\"M24 42Q24 36 30 36H66V66H24ZM74 36H118V66H74ZM126 36H170V66H126ZM178 36H214V66H178Z\" fill=\"#22302a\"/><path d=\"M224 36H232C246 36 253 41 262 56L271 72H224Z\" fill=\"#22302a\"/><path d=\"M44 36L34 66H44L54 36Z M96 36L86 66H96L106 36Z M148 36L138 66H148L158 36Z M246 40L236 72H246L254 45Z\" fill=\"#4d6157\" fill-opacity=\".6\"/><path d=\"M174 30V118M219 30V116M126 76H214\" stroke=\"#121414\" stroke-opacity=\".22\" stroke-width=\"2\" fill=\"none\"/><rect x=\"182\" y=\"78\" width=\"13\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><rect x=\"228\" y=\"82\" width=\"13\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><path d=\"M288 82L303 88Q307 94 307 100H292Q287 95 288 82Z\" fill=\"#fff6d6\"/><rect x=\"12\" y=\"72\" width=\"7\" height=\"22\" rx=\"3\" fill=\"#d64a3a\"/><path d=\"M42 124A28 28 0 0 1 98 124Z\" fill=\"#121414\" fill-opacity=\".85\"/><path d=\"M220 124A28 28 0 0 1 276 124Z\" fill=\"#121414\" fill-opacity=\".85\"/><circle cx=\"70\" cy=\"125\" r=\"23\" fill=\"#121414\"/><circle cx=\"70\" cy=\"125\" r=\"13.3\" fill=\"#e9eeea\"/><circle cx=\"70\" cy=\"125\" r=\"3.7\" fill=\"#121414\"/><path d=\"M70 113.5V136.5M60.1 119.2L79.9 130.8M60.1 130.8L79.9 119.2\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/><circle cx=\"248\" cy=\"125\" r=\"23\" fill=\"#121414\"/><circle cx=\"248\" cy=\"125\" r=\"13.3\" fill=\"#e9eeea\"/><circle cx=\"248\" cy=\"125\" r=\"3.7\" fill=\"#121414\"/><path d=\"M248 113.5V136.5M238.1 119.2L257.9 130.8M238.1 130.8L257.9 119.2\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/>",
	truck:
		"<ellipse cx=\"159\" cy=\"148\" rx=\"151\" ry=\"4\" fill=\"#121414\" fill-opacity=\".14\"/><rect x=\"8\" y=\"14\" width=\"196\" height=\"92\" rx=\"6\" fill=\"#ffffff\" stroke=\"#121414\" stroke-opacity=\".18\" stroke-width=\"2\"/><path d=\"M8 88H204V100Q204 106 198 106H14Q8 106 8 100Z\" fill=\"#d3dccf\"/><path d=\"M40 20V86M72 20V86M104 20V86M136 20V86M168 20V86\" stroke=\"#121414\" stroke-opacity=\".08\" stroke-width=\"2\"/><rect x=\"10\" y=\"106\" width=\"290\" height=\"12\" fill=\"#121414\"/><path d=\"M212 50Q212 38 224 38H262C276 38 282 44 287 58L294 78C302 82 304 88 304 98V112Q304 120 296 120H212Z\" fill=\"var(--vehicule)\"/><path d=\"M212 98H304V112Q304 120 296 120H212Z\" fill=\"var(--vehicule-ombre)\"/><path d=\"M224 52Q224 48 228 48H260C269 48 273 52 276 60L282 78H224Z\" fill=\"#22302a\"/><path d=\"M246 48L238 78H248L256 48Z\" fill=\"#4d6157\" fill-opacity=\".6\"/><rect x=\"222\" y=\"86\" width=\"13\" height=\"4\" rx=\"2\" fill=\"#121414\" fill-opacity=\".45\"/><rect x=\"292\" y=\"88\" width=\"12\" height=\"12\" rx=\"3\" fill=\"#fff6d6\"/><path d=\"M230 122A26 26 0 0 1 282 122Z\" fill=\"#121414\" fill-opacity=\".85\"/><circle cx=\"54\" cy=\"124\" r=\"22\" fill=\"#121414\"/><circle cx=\"54\" cy=\"124\" r=\"12.8\" fill=\"#e9eeea\"/><circle cx=\"54\" cy=\"124\" r=\"3.5\" fill=\"#121414\"/><path d=\"M54 113.0V135.0M44.5 118.5L63.5 129.5M44.5 129.5L63.5 118.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/><circle cx=\"102\" cy=\"124\" r=\"22\" fill=\"#121414\"/><circle cx=\"102\" cy=\"124\" r=\"12.8\" fill=\"#e9eeea\"/><circle cx=\"102\" cy=\"124\" r=\"3.5\" fill=\"#121414\"/><path d=\"M102 113.0V135.0M92.5 118.5L111.5 129.5M92.5 129.5L111.5 118.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/><circle cx=\"256\" cy=\"124\" r=\"22\" fill=\"#121414\"/><circle cx=\"256\" cy=\"124\" r=\"12.8\" fill=\"#e9eeea\"/><circle cx=\"256\" cy=\"124\" r=\"3.5\" fill=\"#121414\"/><path d=\"M256 113.0V135.0M246.5 118.5L265.5 129.5M246.5 129.5L265.5 118.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/>",
	motorcycle:
		"<ellipse cx=\"163\" cy=\"148\" rx=\"121\" ry=\"4\" fill=\"#121414\" fill-opacity=\".14\"/><path d=\"M206 52L240 120\" stroke=\"#121414\" stroke-width=\"8\" stroke-linecap=\"round\"/><path d=\"M84 120L132 100L150 118\" stroke=\"#121414\" stroke-width=\"7\" fill=\"none\" stroke-linejoin=\"round\"/><path d=\"M124 78H188L196 96L180 124H140L126 104Z\" fill=\"#121414\"/><path d=\"M136 88H176M138 96H178M142 104H176\" stroke=\"#5b635e\" stroke-width=\"3\"/><circle cx=\"158\" cy=\"116\" r=\"9\" fill=\"#5b635e\"/><path d=\"M150 124H86Q78 124 76 118\" stroke=\"#8a938d\" stroke-width=\"7\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M128 62C140 46 160 44 178 44H200C208 44 210 52 206 60L196 80H138C130 80 124 70 128 62Z\" fill=\"var(--vehicule)\"/><path d=\"M130 68H202L196 80H138C133 80 130 74 130 68Z\" fill=\"var(--vehicule-ombre)\"/><path d=\"M66 60Q64 54 72 54L128 58Q134 60 134 68L128 74H92Q74 72 66 60Z\" fill=\"#121414\"/><path d=\"M58 66L92 74L100 90L70 80Z\" fill=\"var(--vehicule)\"/><path d=\"M208 50L200 32H184\" stroke=\"#121414\" stroke-width=\"6\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M208 44H224Q234 52 226 64H212Z\" fill=\"var(--vehicule)\"/><path d=\"M222 46Q234 54 226 63L220 62V46Z\" fill=\"#fff6d6\"/><path d=\"M214 98C226 88 254 88 268 104L262 108C250 98 230 98 218 104Z\" fill=\"var(--vehicule)\"/><rect x=\"54\" y=\"64\" width=\"9\" height=\"8\" rx=\"3\" fill=\"#d64a3a\"/><circle cx=\"80\" cy=\"122\" r=\"26\" fill=\"#121414\"/><circle cx=\"80\" cy=\"122\" r=\"15.1\" fill=\"#e9eeea\"/><circle cx=\"80\" cy=\"122\" r=\"4.2\" fill=\"#121414\"/><path d=\"M80 109.0V135.0M68.8 115.5L91.2 128.5M68.8 128.5L91.2 115.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/><circle cx=\"244\" cy=\"122\" r=\"26\" fill=\"#121414\"/><circle cx=\"244\" cy=\"122\" r=\"15.1\" fill=\"#e9eeea\"/><circle cx=\"244\" cy=\"122\" r=\"4.2\" fill=\"#121414\"/><path d=\"M244 109.0V135.0M232.8 115.5L255.2 128.5M232.8 128.5L255.2 115.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/>",
	scooter:
		"<ellipse cx=\"162\" cy=\"148\" rx=\"106\" ry=\"4\" fill=\"#121414\" fill-opacity=\".14\"/><path d=\"M212 62L232 122\" stroke=\"#121414\" stroke-width=\"8\" stroke-linecap=\"round\"/><path d=\"M66 96C66 76 80 68 104 68H142C150 68 152 74 152 80L158 104H188C196 104 198 98 200 90L206 58Q208 48 217 48H224Q231 48 229 58L221 96C217 114 208 120 194 120H118C116 104 106 96 92 96Z\" fill=\"var(--vehicule)\"/><path d=\"M152 104H190C198 104 201 98 203 90L212 92C208 112 206 120 194 120H118C117 114 114 108 110 104Z\" fill=\"var(--vehicule-ombre)\"/><path d=\"M70 66Q70 56 82 56H138Q152 56 152 66L150 70H72Z\" fill=\"#121414\"/><path d=\"M212 50L206 34H192\" stroke=\"#121414\" stroke-width=\"6\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M210 36L200 20\" stroke=\"#121414\" stroke-width=\"3\" stroke-linecap=\"round\"/><ellipse cx=\"199\" cy=\"17\" rx=\"6\" ry=\"4\" fill=\"#121414\"/><path d=\"M216 50H232Q238 56 234 64H218Z\" fill=\"#fff6d6\"/><path d=\"M212 104C222 96 246 96 254 108L250 112C240 104 226 104 216 110Z\" fill=\"var(--vehicule)\"/><rect x=\"64\" y=\"76\" width=\"10\" height=\"10\" rx=\"3\" fill=\"#d64a3a\"/><circle cx=\"92\" cy=\"126\" r=\"22\" fill=\"#121414\"/><circle cx=\"92\" cy=\"126\" r=\"12.8\" fill=\"#e9eeea\"/><circle cx=\"92\" cy=\"126\" r=\"3.5\" fill=\"#121414\"/><path d=\"M92 115.0V137.0M82.5 120.5L101.5 131.5M82.5 131.5L101.5 120.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/><circle cx=\"234\" cy=\"126\" r=\"22\" fill=\"#121414\"/><circle cx=\"234\" cy=\"126\" r=\"12.8\" fill=\"#e9eeea\"/><circle cx=\"234\" cy=\"126\" r=\"3.5\" fill=\"#121414\"/><path d=\"M234 115.0V137.0M224.5 120.5L243.5 131.5M224.5 131.5L243.5 120.5\" stroke=\"#121414\" stroke-width=\"2\" stroke-opacity=\".35\"/>",
};

const SHADES: Record<VehicleShade, { body: string; shadow: string }> = {
	white: { body: "#ffffff", shadow: "#d3dccf" },
	black: { body: "#2b2f2e", shadow: "#161918" },
	grey: { body: "#a9b0ac", shadow: "#858c88" },
	red: { body: "#c8372d", shadow: "#9e2a22" },
	blue: { body: "#2f5fb8", shadow: "#234a91" },
	green: { body: "#1e9e4a", shadow: "#157a38" },
	yellow: { body: "#f2c230", shadow: "#c99d1c" },
	beige: { body: "#d9c9a8", shadow: "#b8a888" },
};

const BY_MARKET: Record<string, VehicleDrawing> = {
	CITY_CAR: "sedan",
	SEDAN: "sedan",
	SUV: "suv",
	PICKUP: "pickup",
	MINIBUS: "minibus",
	UTILITY: "truck",
};

const BY_TYPE: Record<string, VehicleDrawing> = {
	CAR: "sedan",
	MOTORCYCLE: "motorcycle",
	SCOOTER: "scooter",
	TRUCK: "truck",
	MINIBUS: "minibus",
};

const SHADE_WORDS: [VehicleShade, string[]][] = [
	["white", ["blanc", "blanche", "white", "ivoire", "creme"]],
	["black", ["noir", "noire", "black"]],
	["grey", ["gris", "grise", "grey", "gray", "argent", "silver", "anthracite", "metal"]],
	["red", ["rouge", "red", "bordeaux", "grenat"]],
	["blue", ["bleu", "bleue", "blue", "marine", "navy", "turquoise"]],
	["green", ["vert", "verte", "green", "kaki", "olive"]],
	["yellow", ["jaune", "yellow", "or", "gold", "dore", "doree", "orange"]],
	["beige", ["beige", "sable", "champagne", "marron", "brown", "brun", "taupe"]],
];

export function vehicleDrawing(
	marketCategory: string | null | undefined,
	type: string | null | undefined,
): VehicleDrawing {
	return (
		(marketCategory ? BY_MARKET[marketCategory] : undefined) ??
		(type ? BY_TYPE[type] : undefined) ??
		"sedan"
	);
}

export function vehicleShade(color: string | null | undefined): VehicleShade {
	if (!color) return "white";
	const words = color
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.split(/[^a-z]+/)
		.filter(Boolean);
	for (const [shade, names] of SHADE_WORDS) {
		if (words.some((word) => names.includes(word))) return shade;
	}
	return "white";
}

function VehicleIllustration({
	drawing,
	shade = "white",
	absent = false,
	label,
	className,
}: {
	drawing: VehicleDrawing;
	shade?: VehicleShade;
	absent?: boolean;
	label?: string;
	className?: string;
}) {
	const colors = SHADES[shade];
	const style = (shade === "black" ? {} : {
		"--vehicule": colors.body,
		"--vehicule-ombre": colors.shadow,
	}) as CSSProperties;

	return (
		<svg
			data-slot="vehicle-illustration"
			data-absent={absent || undefined}
			data-shade={shade}
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 320 160"
			role={label ? "img" : undefined}
			aria-label={label}
			aria-hidden={label ? undefined : true}
			focusable="false"
			style={style}
			className={cn(
				"block h-auto w-full data-absent:opacity-16 data-absent:brightness-0 data-[shade=black]:[--vehicule:#2b2f2e] data-[shade=black]:[--vehicule-ombre:#161918] dark:data-absent:invert dark:data-[shade=black]:[--vehicule:#59615c] dark:data-[shade=black]:[--vehicule-ombre:#414844]",
				className,
			)}
			dangerouslySetInnerHTML={{ __html: DRAWINGS[drawing] }}
		/>
	);
}

export { VehicleIllustration };
