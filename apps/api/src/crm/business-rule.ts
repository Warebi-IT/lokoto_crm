import { UnprocessableEntityException } from "@nestjs/common";

export type RuleCode =
	| "CLIENT_NON_VERIFIE"
	| "PERMIS_EXPIRE"
	| "CLIENT_SUSPENDU";

export class BusinessRuleError extends UnprocessableEntityException {
	constructor(
		readonly ruleCode: RuleCode,
		message: string,
	) {
		super(message);
	}
}
