/** The app's own view of a refusal: a field path and a sentence. Each decoder here builds its own list. */
export interface Refusal {
	readonly path: readonly (string | number)[];
	readonly message: string;
}

export const describeRefusal = (issues: readonly Refusal[]): string =>
	issues
		.map((issue) =>
			issue.path.length === 0
				? `<input>: ${issue.message}`
				: `${issue.path.join(".")}: ${issue.message}`,
		)
		.join("; ");
