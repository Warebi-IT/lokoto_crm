interface Figures {
	figuresHidden: boolean;
	fleet: {
		statuses: { valueCents: number }[];
		totalCents: number;
	};
	today: { valueInProgressCents: number; paymentsCents: number };
	completedThisMonth: { valueCents: number };
	completedPrevMonth: { valueCents: number };
	performance: { avgContractCents: number | null };
	trend: { completed: number; created: number }[];
	cashflowDaily: { revenueCents: number; expenseCents: number }[];
	cashflowMonthly: { revenueCents: number; expenseCents: number }[];
	dueBackThisMonth: { valueCents: number };
}

export function withoutFigures<T extends Figures>(summary: T): T {
	const flat = <R extends { revenueCents: number; expenseCents: number }>(
		rows: R[],
	) => rows.map((row) => ({ ...row, revenueCents: 0, expenseCents: 0 }));

	return {
		...summary,
		figuresHidden: true,
		fleet: {
			...summary.fleet,
			statuses: summary.fleet.statuses.map((row) => ({
				...row,
				valueCents: 0,
			})),
			totalCents: 0,
		},
		today: {
			...summary.today,
			valueInProgressCents: 0,
			paymentsCents: 0,
		},
		completedThisMonth: { ...summary.completedThisMonth, valueCents: 0 },
		completedPrevMonth: { ...summary.completedPrevMonth, valueCents: 0 },
		performance: { ...summary.performance, avgContractCents: null },
		trend: summary.trend.map((row) => ({ ...row, completed: 0, created: 0 })),
		cashflowDaily: flat(summary.cashflowDaily),
		cashflowMonthly: flat(summary.cashflowMonthly),
		dueBackThisMonth: { ...summary.dueBackThisMonth, valueCents: 0 },
	};
}
