const DEFAULT_PORT = 8788;

const parsePort = (raw: string | undefined): number => {
	const port = Number(raw ?? DEFAULT_PORT);
	return Number.isInteger(port) && port > 0 ? port : DEFAULT_PORT;
};

let snapshot: number | undefined;

export const env = {
	get PORT(): number {
		if (snapshot === undefined) {
			const { PORT } = process.env;
			snapshot = parsePort(PORT);
		}
		return snapshot;
	},
};
