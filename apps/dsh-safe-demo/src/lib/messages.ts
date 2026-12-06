import type { ShopError } from "../query/catalog/types";

const hostOf = (url: string): string => {
	try {
		return new URL(url).host;
	} catch {
		return url;
	}
};

/** The one line a screen shows for a failure. */
export const describeError = (error: ShopError | undefined): string => {
	if (error === undefined) return "";
	if (error.kind === "conflict") {
		return error.status === 409
			? "Someone else changed the board before this save."
			: "The board changed before it was saved.";
	}
	if (error.kind === "http") return `The server answered ${error.status}.`;
	if (error.kind === "unloaded") return "The catalog is not loaded yet.";
	return `The network failed: could not reach ${hostOf(error.url)} (${error.message}).`;
};
