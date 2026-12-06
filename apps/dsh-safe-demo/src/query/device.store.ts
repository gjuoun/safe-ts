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

/**
 * The device layer: the only writer of `Storage`. It owns the key scheme, the envelope, the
 * read-time migration, and the eviction of what it cannot read; `store.ts` owns the semantics.
 */
export class DeviceStore {
	readonly #storage: StorageModule;
	readonly #namespace: string;
	readonly #schema: number;

	constructor(options: DeviceStoreOptions) {
		this.#storage = options.storage;
		this.#namespace = options.namespace;
		this.#schema = options.schema;
	}

	scalarKey(name: string): string {
		return `${this.#namespace}:${name}`;
	}

	entryKey(id: string): string {
		return `${ENTRY_PREFIX}${id}`;
	}

	async read<A>(id: string): Promise<ReadOutcome<A>> {
		let raw: string | null;
		try {
			raw = await this.#storage.getItem(this.entryKey(id));
		} catch {
			return { status: "unusable", reason: "unreadable" };
		}
		if (raw === null) return { status: "miss" };
		const outcome = parseEnvelope<A>(raw, this.#schema);
		if (outcome.status === "unusable") this.remove(id);
		return outcome;
	}

	write(id: string, data: unknown, updatedAt: number): void {
		const envelope = JSON.stringify({ v: this.#schema, data, updatedAt });
		void this.#storage
			.setItem(this.entryKey(id), envelope)
			.catch((error: unknown) => warn(`store ${id}`, error));
	}

	remove(id: string): void {
		void this.#storage
			.removeItem(this.entryKey(id))
			.catch((error: unknown) => warn(`forget ${id}`, error));
	}

	async readScalar(name: string): Promise<string | null> {
		try {
			return await this.#storage.getItem(this.scalarKey(name));
		} catch {
			return null;
		}
	}

	writeScalar(name: string, value: string): void {
		void this.#storage
			.setItem(this.scalarKey(name), value)
			.catch((error: unknown) => warn(`store ${this.scalarKey(name)}`, error));
	}

	/** The scalar codec, in one place: a stored string, or a change event's value. */
	parseNumber(value: string | null): number | undefined {
		if (value === null) return undefined;
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : undefined;
	}

	async readNumber(name: string): Promise<number | undefined> {
		return this.parseNumber(await this.readScalar(name));
	}

	writeNumber(name: string, value: number): void {
		this.writeScalar(name, String(value));
	}

	/** Another window's write; the returned disposer is the platform's own. */
	onChange(handler: (change: { key?: string | null; value?: string | null }) => void): () => void {
		return this.#storage.on("change", handler);
	}
}
