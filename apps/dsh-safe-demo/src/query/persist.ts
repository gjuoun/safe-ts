import { Storage } from "nsh";

/** The one namespace this app writes under; nothing else spells a `Storage` key. */
export const NAMESPACE = "dsh-safe-demo";

/** The prefix a cached query entry lives under, before the key's own hash. */
export const ENTRY_PREFIX = "q:";

/** The envelope version this build writes. v1 was the same shape without a `v` tag. */
export const SCHEMA = 2;

export interface StoredEntry<A> {
	readonly data: A;
	readonly updatedAt: number;
}

interface Envelope {
	readonly v: number;
	readonly data: unknown;
	readonly updatedAt: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

/** A scalar's full key: `dsh-safe-demo:<name>`. */
export const keyOf = (name: string): string => `${NAMESPACE}:${name}`;

const entryKey = (id: string): string => `${ENTRY_PREFIX}${id}`;

/**
 * The read-time migration: today's installs hold `{ data, updatedAt }` with no version tag, which
 * reads as v2; anything without those two fields, or written by a newer schema, is not ours to
 * guess and is dropped (the entry then loads from the network instead).
 */
const migrate = (parsed: unknown): Envelope | undefined => {
	if (!isRecord(parsed)) return undefined;
	if (!("data" in parsed) || !("updatedAt" in parsed)) return undefined;
	const version = typeof parsed.v === "number" ? parsed.v : 1;
	if (version > SCHEMA) return undefined;
	const updatedAt = typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0;
	return { v: SCHEMA, data: parsed.data, updatedAt };
};

export const readEntry = async <A>(id: string): Promise<StoredEntry<A> | undefined> => {
	let stored: string | null = null;
	try {
		stored = await Storage.getItem(entryKey(id));
	} catch {
		return undefined;
	}
	if (stored === null) return undefined;
	try {
		const migrated = migrate(JSON.parse(stored));
		if (migrated === undefined) return undefined;
		return { data: migrated.data as A, updatedAt: migrated.updatedAt };
	} catch {
		return undefined;
	}
};

export const writeEntry = (id: string, data: unknown, updatedAt: number): void => {
	void Storage.setItem(entryKey(id), JSON.stringify({ v: SCHEMA, data, updatedAt })).catch(
		(error: unknown) => {
			console.warn(`persist: could not store ${id}: ${String(error)}`);
		},
	);
};

export const readText = async (name: string): Promise<string | null> => {
	try {
		return await Storage.getItem(keyOf(name));
	} catch {
		return null;
	}
};

export const writeText = (name: string, value: string): void => {
	void Storage.setItem(keyOf(name), value).catch((error: unknown) => {
		console.warn(`persist: could not store ${keyOf(name)}: ${String(error)}`);
	});
};

/** Another window's write, delivered so a store can fold it into its own signals. */
export const subscribe = (
	handler: (change: { key?: string | null; value?: string | null }) => void,
): void => {
	Storage.on("change", handler);
};
