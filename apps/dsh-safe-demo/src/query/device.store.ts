import type { StorageModule } from "nsh";

/** What a stored entry holds: the value, and when it was last written. */
export interface StoredEntry<A> {
	readonly data: A;
	readonly updatedAt: number;
}

/**
 * `miss` means nothing was ever stored; `unusable` means something was and cannot be trusted
 * (unparsable, or written by a newer schema). The difference is what stops a swallowed read
 * error from looking like a first launch.
 */
export type ReadOutcome<A> =
	| { readonly status: "hit"; readonly entry: StoredEntry<A> }
	| { readonly status: "miss" }
	| { readonly status: "unusable"; readonly reason: "unreadable" | "too-new" };

export interface DeviceStoreOptions {
	/** Injected: tests hand in a recording fake, the app hands in the platform's `Storage`. */
	readonly storage: StorageModule;
	/** The prefix scalars live under; query entries keep their legacy unprefixed `q:` key. */
	readonly namespace: string;
	/** The envelope version this build writes; anything newer is not ours to guess. */
	readonly schema: number;
}

const ENTRY_PREFIX = "q:";

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const warn = (what: string, error: unknown): void => {
	console.warn(`persist: could not ${what}: ${String(error)}`);
};

/** Today's installs hold `{ data, updatedAt }` with no version tag; that reads as v1. */
const parseEnvelope = <A>(raw: string, schema: number): ReadOutcome<A> => {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { status: "unusable", reason: "unreadable" };
	}
	if (!isRecord(parsed) || !("data" in parsed) || !("updatedAt" in parsed)) {
		return { status: "unusable", reason: "unreadable" };
	}
	const version = typeof parsed.v === "number" ? parsed.v : 1;
	if (version > schema) return { status: "unusable", reason: "too-new" };
	const updatedAt = typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0;
	return { status: "hit", entry: { data: parsed.data as A, updatedAt } };
};

/** Registered, so two copies of this module still agree on identity. */
export const DEVICE_STORE_TAG = Symbol.for("dsh.DeviceStore");

/**
 * The device layer: the only writer of `Storage`. It owns the key scheme, the envelope, the
 * read-time migration, and the eviction of what it cannot read; `store.ts` owns the semantics.
 */
export const createDeviceStore = (options: DeviceStoreOptions) => {
	const storage = options.storage;
	const namespace = options.namespace;
	const schema = options.schema;

	const scalarKey = (name: string): string => `${namespace}:${name}`;
	const entryKey = (id: string): string => `${ENTRY_PREFIX}${id}`;

	const read = async <A>(id: string): Promise<ReadOutcome<A>> => {
		let raw: string | null;
		try {
			raw = await storage.getItem(entryKey(id));
		} catch {
			return { status: "unusable", reason: "unreadable" };
		}
		if (raw === null) return { status: "miss" };
		const outcome = parseEnvelope<A>(raw, schema);
		if (outcome.status === "unusable") remove(id);
		return outcome;
	};

	const write = (id: string, data: unknown, updatedAt: number): void => {
		const envelope = JSON.stringify({ v: schema, data, updatedAt });
		void storage
			.setItem(entryKey(id), envelope)
			.catch((error: unknown) => warn(`store ${id}`, error));
	};

	const remove = (id: string): void => {
		void storage.removeItem(entryKey(id)).catch((error: unknown) => warn(`forget ${id}`, error));
	};

	const readScalar = async (name: string): Promise<string | null> => {
		try {
			return await storage.getItem(scalarKey(name));
		} catch {
			return null;
		}
	};

	const writeScalar = (name: string, value: string): void => {
		void storage
			.setItem(scalarKey(name), value)
			.catch((error: unknown) => warn(`store ${scalarKey(name)}`, error));
	};

	/** The scalar codec, in one place: a stored string, or a change event's value. */
	const parseNumber = (value: string | null): number | undefined => {
		if (value === null) return undefined;
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : undefined;
	};

	const readNumber = async (name: string): Promise<number | undefined> =>
		parseNumber(await readScalar(name));

	const writeNumber = (name: string, value: number): void => {
		writeScalar(name, String(value));
	};

	/** Another window's write; the returned disposer is the platform's own. */
	const onChange = (
		handler: (change: { key?: string | null; value?: string | null }) => void,
	): (() => void) => storage.on("change", handler);

	return {
		_tag: DEVICE_STORE_TAG,
		scalarKey,
		entryKey,
		read,
		write,
		remove,
		readScalar,
		writeScalar,
		parseNumber,
		readNumber,
		writeNumber,
		onChange,
	};
};

/** The store a caller holds: the factory's product, tag included. */
export type DeviceStore = ReturnType<typeof createDeviceStore>;
