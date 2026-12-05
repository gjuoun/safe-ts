export interface CommentLike {
	readonly nodeType: number;
	readonly data: string;
	readonly nextSibling: CommentLike | null;
}

export interface ParentLike {
	readonly nodeType: number;
	readonly nextSibling: CommentLike | null;
}

export const MARKER_OPEN = "[";
export const MARKER_CLOSE = "]";

export type RegionKind = "c" | "m" | "b" | "l" | "i";

export type SlotByte = "p" | "i" | "k" | "f" | "d";

export interface Marker {
	readonly kind: "root" | "close" | "region";
	readonly region?: RegionKind;
	readonly payload?: string;
}

export function openData(kind: RegionKind, payload?: string): string {
	return MARKER_OPEN + kind + (payload ?? "");
}

export function rootOpenData(): string {
	return MARKER_OPEN;
}

export function closeData(): string {
	return MARKER_CLOSE;
}

export function readMarker(data: string): Marker | undefined {
	if (data === MARKER_OPEN) return { kind: "root" };
	if (data === MARKER_CLOSE) return { kind: "close" };
	if (data.length < 2 || data[0] !== MARKER_OPEN) return undefined;
	const region = data[1];
	if (region === "c" || region === "m" || region === "b" || region === "l" || region === "i") {
		const payload = data.slice(2);
		return { kind: "region", region, payload: payload === "" ? undefined : payload };
	}
	return undefined;
}

export function isComment(node: { readonly nodeType: number }): boolean {
	return node.nodeType === 8;
}

export function isOpenMarkerData(data: string): boolean {
	if (data === MARKER_OPEN) return true;
	const marker = readMarker(data);
	return marker !== undefined && marker.kind === "region";
}

export function skipToClose(start: CommentLike): CommentLike | undefined {
	let depth = 0;
	let node: CommentLike | null = start.nextSibling;
	while (node !== null) {
		if (node.nodeType === 8) {
			const data = node.data;
			if (data === MARKER_CLOSE) {
				if (depth === 0) return node;
				depth -= 1;
			} else if (isOpenMarkerData(data)) {
				depth += 1;
			}
		}
		node = node.nextSibling;
	}
	return undefined;
}

export function childrenBetween(start: CommentLike, end: CommentLike): CommentLike[] {
	const out: CommentLike[] = [];
	let node = start.nextSibling;
	while (node !== null && node !== end) {
		out.push(node);
		node = node.nextSibling;
	}
	return out;
}
