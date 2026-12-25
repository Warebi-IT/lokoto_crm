"use client";

import { APP_LOCALE, APP_TIME_ZONE } from "@crm/ui/lib/format";
import { InlineScript } from "./inline-script";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();
const relativeDateFormatter = new Intl.RelativeTimeFormat(APP_LOCALE, {
	numeric: "auto",
});
const LOCAL_DAY_OPTIONS = {
	month: "short",
	day: "numeric",
	year: "numeric",
} as const;
const LOCAL_DATE_TIME_SCRIPT = `{var s="time[data-local-date-kind]",f=function(n){try{var k=n.dataset.localDateKind,v=n.dataset.localDateValue,e=n.dataset.localDateEnd,o=Object.assign({timeZone:"${APP_TIME_ZONE}"},JSON.parse(n.dataset.localDateOptions||"{}")),L="${APP_LOCALE}",d=new Date(v),t=d.getTime(),x=Date.now()-t,a=Math.abs(x),r;if(k==="date-time")r=new Intl.DateTimeFormat(L,o).format(d);else if(k==="date-range")r=new Intl.DateTimeFormat(L,o).formatRange(d,new Date(e));else if(k==="day")r=new Intl.DateTimeFormat(L,o).format(new Date(v+"T00:00:00Z"));else if(k==="relative-date"){var z=new Date(),q=(Date.UTC(z.getUTCFullYear(),z.getUTCMonth(),z.getUTCDate())-Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()))/${DAY_MS};r=new Intl.RelativeTimeFormat(L,{numeric:"auto"}).format(-q,"day")}else if(!Number.isFinite(t))r="—";else if(a<${MINUTE_MS})r="à l’instant";else if(a>=${30 * DAY_MS})r=new Intl.DateTimeFormat(L,{timeZone:"${APP_TIME_ZONE}",month:"short",day:"numeric"}).format(d);else{var u=a<${HOUR_MS}?Math.floor(a/${MINUTE_MS})+" min":a<${DAY_MS}?Math.floor(a/${HOUR_MS})+" h":Math.floor(a/${DAY_MS})+" j";r=x<0?"dans "+u:"il y a "+u}n.textContent=r}catch{}};var c=function(r){if(r.nodeType===1&&r.matches&&r.matches(s))f(r);if(r.querySelectorAll)r.querySelectorAll(s).forEach(f)};c(document);new MutationObserver(function(m){m.forEach(function(r){r.addedNodes.forEach(c)})}).observe(document.documentElement,{childList:true,subtree:true})}`;

export function LocalDateTime({
	date,
	options,
}: {
	date: string;
	options: Intl.DateTimeFormatOptions;
}) {
	return (
		<LocalTime
			kind="date-time"
			date={date}
			options={options}
			fallback={getDateTimeFormatter(options).format(new Date(date))}
		/>
	);
}

export function LocalDateTimeRange({
	start,
	end,
	options,
}: {
	start: string;
	end: string;
	options: Intl.DateTimeFormatOptions;
}) {
	return (
		<LocalTime
			kind="date-range"
			date={start}
			end={end}
			options={options}
			fallback={getDateTimeFormatter(options).formatRange(
				new Date(start),
				new Date(end),
			)}
		/>
	);
}

export function LocalRelativeDate({ date }: { date: string }) {
	return (
		<LocalTime
			kind="relative-date"
			date={date}
			fallback={formatRelativeDate(date)}
		/>
	);
}

export function LocalRelativeTime({ date }: { date: string }) {
	return (
		<LocalTime
			kind="relative-time"
			date={date}
			fallback={formatRelativeTime(date)}
		/>
	);
}

export function LocalDay({ date }: { date: string }) {
	const day = date.slice(0, 10);
	return (
		<LocalTime
			kind="day"
			date={day}
			options={LOCAL_DAY_OPTIONS}
			fallback={getDateTimeFormatter(LOCAL_DAY_OPTIONS).format(dayDate(day))}
		/>
	);
}

const SHORT_DAY_OPTIONS = { month: "short", day: "numeric" } as const;

export function LocalShortDay({ date }: { date: string }) {
	const day = date.slice(0, 10);
	return (
		<span className="whitespace-nowrap">
			<LocalTime
				kind="day"
				date={day}
				options={SHORT_DAY_OPTIONS}
				fallback={getDateTimeFormatter(SHORT_DAY_OPTIONS).format(dayDate(day))}
			/>
		</span>
	);
}

export function LocalDateTimeHydrator() {
	return <InlineScript html={LOCAL_DATE_TIME_SCRIPT} />;
}

function LocalTime({
	kind,
	date,
	end,
	options,
	fallback,
}: {
	kind: "date-time" | "date-range" | "day" | "relative-date" | "relative-time";
	date: string;
	end?: string;
	options?: Intl.DateTimeFormatOptions;
	fallback: string;
}) {
	return (
		<time
			dateTime={date}
			data-local-date-kind={kind}
			data-local-date-value={date}
			data-local-date-end={end}
			data-local-date-options={options ? JSON.stringify(options) : undefined}
			suppressHydrationWarning
		>
			{fallback}
		</time>
	);
}

function formatRelativeDate(date: string): string {
	const now = new Date();
	const then = new Date(date);
	const days = (calendarDay(now) - calendarDay(then)) / DAY_MS;
	return relativeDateFormatter.format(-days, "day");
}

function formatRelativeTime(date: string): string {
	const then = new Date(date).getTime();
	if (!Number.isFinite(then)) return "—";
	const difference = Date.now() - then;
	const absolute = Math.abs(difference);
	if (absolute < MINUTE_MS) return "à l’instant";
	if (absolute >= 30 * DAY_MS) {
		return getDateTimeFormatter({ month: "short", day: "numeric" }).format(
			new Date(then),
		);
	}

	const distance =
		absolute < HOUR_MS
			? `${Math.floor(absolute / MINUTE_MS)} min`
			: absolute < DAY_MS
				? `${Math.floor(absolute / HOUR_MS)} h`
				: `${Math.floor(absolute / DAY_MS)} j`;
	return difference < 0 ? `dans ${distance}` : `il y a ${distance}`;
}

function calendarDay(date: Date): number {
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function dayDate(day: string): Date {
	return new Date(`${day}T00:00:00Z`);
}

function getDateTimeFormatter(
	options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
	const key = JSON.stringify(options);
	const cached = dateTimeFormatters.get(key);
	if (cached) return cached;

	const formatter = new Intl.DateTimeFormat(APP_LOCALE, {
		timeZone: APP_TIME_ZONE,
		...options,
	});
	dateTimeFormatters.set(key, formatter);
	return formatter;
}
