let counter = 0;

export function uniqueId(): string {
	counter += 1;
	return `safe-${counter}`;
}
