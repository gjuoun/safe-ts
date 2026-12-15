import type { Outcome, Safe } from "@gjuoun/safe-ts";
import { type Mount, type Task, task } from "@gjuoun/safe-ui";
import { cleanup, type Signal, signal } from "nsh";
import { device } from "./device";
import type { DeviceStore } from "./device.store";
import type { QueryKey } from "./key";

export type { QueryKey };
export type QueryStatus = "idle" | "loading" | "success" | "error";

/** What a cached entry holds now; `updatedAt` is when the last load settled. */
export interface QueryState<A, E> {
	readonly status: QueryStatus;
	readonly data: A | undefined;
	readonly error: E | undefined;
	readonly updatedAt: number;
}

export interface QueryOptions<A> {
	/** How long a settled entry counts as fresh; a fresh entry makes no request. */
	readonly staleTime?: number;
	/** How long an entry with no reader stays in memory. */
	readonly gcTime?: number;
	/** Restore the last value from `Storage` and write every new one back. */
	readonly persist?: boolean;
	/**
	 * How a persisted value is read back. A persisted entry with no decoder does not restore at
	 * all: a stored value this build cannot check is not worth painting.
	 */
	readonly decode?: (input: unknown) => Safe<A, unknown>;
}

const DEFAULT_STALE = 0;
const DEFAULT_GC = 300_000;

interface Entry<A, E> {
	readonly key: QueryKey;
	readonly id: string;
	readonly run: () => Safe<A, E>;
	readonly source: Task<A, E, []>;
	readonly state: Signal<QueryState<A, E>>;
	subs: number;
	settledAt: number;
	gc: ReturnType<typeof setTimeout> | undefined;
	persist: boolean;
	/** The decoder a restore runs; `undefined` means this entry restores nothing. */
	readonly decode: ((input: unknown) => Safe<A, unknown>) | undefined;
	/** The restore from `Storage`, while it is in flight: the first load waits for it. */
	restore: Promise<void> | undefined;
}

/** One cached value for `key`, loaded at most once at a time and shared by every reader. */
export interface Query<A, E> {
	get(): QueryState<A, E>;
	status(): QueryStatus;
	data(): A | undefined;
	error(): E | undefined;
	/** Whether a load is in flight (a refresh over data included). */
	isFetching(): boolean;
	refetch(): void;
}

/** A key, a loader and its options as one value, so a screen never repeats the three. */
export interface QuerySpec<A, E> extends QueryOptions<A> {
	readonly key: QueryKey;
	readonly run: () => Safe<A, E>;
}

export interface QueryStoreOptions {
	/** Injected: the cache writes through the device layer, it never names `Storage` itself. */
	readonly device: DeviceStore;
}

const isQuerySpec = <A, E>(value: QueryKey | QuerySpec<A, E>): value is QuerySpec<A, E> =>
	!Array.isArray(value);

const isUpdater = <A>(
	update: A | ((previous: A | undefined) => A),
): update is (previous: A | undefined) => A => typeof update === "function";

/** Registered, so two copies of this module still agree on identity. */
export const QUERY_STORE_TAG = Symbol.for("dsh.QueryStore");

/** The cache as one value: every entry, every operation, one tag. */
export interface QueryStore {
	readonly _tag: symbol;
	useQuery<A, E>(spec: QuerySpec<A, E>): Query<A, E>;
	useQuery<A, E>(key: QueryKey, run: () => Safe<A, E>, options?: QueryOptions<A>): Query<A, E>;
	/** Marks every entry under `prefix` (all of them without one) stale and reloads the ones in use. */
	invalidate(prefix?: QueryKey): void;
	/** Loads `key` without a reader, so the page that needs it next paints without a spinner. */
	prefetch<A, E>(key: QueryKey, run: () => Safe<A, E>, options?: QueryOptions<A>): void;
	/** Reads a cached value without subscribing (the optimistic path's previous value). */
	getQueryData<A>(key: QueryKey): A | undefined;
	/** Writes a value into the cache (an optimistic update); the next load overwrites it. */
	setQueryData<A>(key: QueryKey, update: A | ((previous: A | undefined) => A)): void;
	/** Drops a cached entry entirely (a delete, or a key that no longer applies). */
	removeQuery(key: QueryKey): void;
	/** How many entries the cache holds now (the tests' window into it). */
	count(): number;
}

/**
 * The cache factory: the entry map, the load-once guarantee and the reader count are captured
 * here, so a second cache (a test's, a second window's) is a second call, not a second module.
 */
export const createQueryStore = (deps: QueryStoreOptions): QueryStore => {
	const entries = new Map<string, unknown>();

	const hash = (key: QueryKey): string => JSON.stringify(key);

	const isEntryOf = <A, E>(value: unknown): value is Entry<A, E> =>
		typeof value === "object" &&
		value !== null &&
		"state" in value &&
		"source" in value &&
		"run" in value;

	const entryOf = <A, E>(id: string): Entry<A, E> | undefined => {
		const found = entries.get(id);
		return isEntryOf<A, E>(found) ? found : undefined;
	};

	const storeEntry = <A, E>(entry: Entry<A, E>): void => {
		entries.set(entry.id, entry);
	};

	const matches = (key: QueryKey, prefix: QueryKey | undefined): boolean =>
		prefix === undefined || prefix.every((part, index) => key[index] === part);

	const idle = <A, E>(): QueryState<A, E> => ({
		status: "idle",
		data: undefined,
		error: undefined,
		updatedAt: 0,
	});

	const statusOf = <A, E>(mount: Mount<A, E>, hasData: boolean): QueryStatus => {
		switch (mount._tag) {
			case "success":
				return "success";
			case "fail":
			case "die":
				return "error";
			case "pending":
				return hasData ? "success" : "loading";
			default:
				return hasData ? "success" : "idle";
		}
	};

	const settledOf = <A, E>(mount: Mount<A, E>): Outcome<A, E> | undefined =>
		mount._tag === "success" || mount._tag === "fail" || mount._tag === "die" ? mount : undefined;

	const dataOf = <A, E>(mount: Mount<A, E>, previous: A | undefined): A | undefined => {
		if (mount._tag === "success") return mount.value;
		if (mount._tag === "pending" && mount.previous?._tag === "success") return mount.previous.value;
		return previous;
	};

	const errorOf = <A, E>(mount: Mount<A, E>): E | undefined => {
		if (mount._tag === "fail") return mount.error;
		if (mount._tag === "pending" && mount.previous?._tag === "fail") return mount.previous.error;
		return undefined;
	};

	const emplace = <A, E>(
		key: QueryKey,
		run: () => Safe<A, E>,
		options: QueryOptions<A>,
	): Entry<A, E> => {
		const id = hash(key);
		const found = entryOf<A, E>(id);
		if (found !== undefined) return found;

		const program = () => run();
		const source = task(() => program());
		const state = signal<QueryState<A, E>>(idle<A, E>());
		const entry: Entry<A, E> = {
			key,
			id,
			run,
			source,
			state,
			subs: 0,
			settledAt: 0,
			gc: undefined,
			persist: options.persist === true,
			decode: options.decode,
			restore: undefined,
		};

		// The entry owns its subscription: `prefetch` loads with no reader, and a page reads the signal.
		source.subscribe((mount) => {
			const current = state();
			const settled = settledOf(mount);
			if (settled !== undefined) entry.settledAt = Date.now();
			const next: QueryState<A, E> = {
				status: statusOf(mount, current.data !== undefined),
				data: dataOf(mount, current.data),
				error: errorOf(mount),
				updatedAt: settled !== undefined ? entry.settledAt : current.updatedAt,
			};
			state.set(next);
			if (settled?._tag === "success" && entry.persist) {
				deps.device.write(id, settled.value, entry.settledAt);
			}
		});

		const decode = entry.decode;
		if (entry.persist && decode !== undefined) {
			entry.restore = deps.device.read(id, decode).then((outcome) => {
				entry.restore = undefined;
				if (outcome.status !== "hit") return;
				const restored = outcome.entry;
				const current = state();
				if (current.data !== undefined || current.status === "error") return;
				entry.settledAt = restored.updatedAt;
				state.set({
					status: "success",
					data: restored.data,
					error: undefined,
					updatedAt: restored.updatedAt,
				});
			});
		}

		storeEntry(entry);
		return entry;
	};

	const isFresh = <A, E>(entry: Entry<A, E>, options: QueryOptions<A>): boolean => {
		const stale = options.staleTime ?? DEFAULT_STALE;
		return entry.settledAt !== 0 && Date.now() - entry.settledAt < stale;
	};

	/**
	 * Loads when the entry is stale and nothing is in flight. A persisted entry waits for its
	 * restore first, so a relaunch paints from storage instead of racing a request against it.
	 */
	const ensureLoaded = <A, E>(entry: Entry<A, E>, options: QueryOptions<A>): void => {
		if (entry.source.peek()._tag === "pending") return;
		const pendingRestore = entry.restore;
		if (pendingRestore !== undefined) {
			void pendingRestore.then(() => ensureLoaded(entry, options));
			return;
		}
		if (isFresh(entry, options)) return;
		entry.source.call();
	};

	const useQueryEntry = <A, E>(
		key: QueryKey,
		run: () => Safe<A, E>,
		options?: QueryOptions<A>,
	): Query<A, E> => {
		const settings = options ?? {};
		const entry = emplace(key, run, settings);

		entry.subs += 1;
		if (entry.gc !== undefined) {
			clearTimeout(entry.gc);
			entry.gc = undefined;
		}
		ensureLoaded(entry, settings);

		// The page mounts once: this runs when its owner goes away.
		cleanup(() => {
			entry.subs -= 1;
			if (entry.subs > 0) return;
			const gcTime = options?.gcTime ?? DEFAULT_GC;
			entry.gc = setTimeout(() => {
				if (entry.subs !== 0) return;
				entries.delete(entry.id);
				if (entry.persist) deps.device.remove(entry.id);
			}, gcTime);
		});

		const read = (): QueryState<A, E> => entry.state();
		return {
			get: read,
			status: () => read().status,
			data: () => read().data,
			error: () => read().error,
			isFetching: () => entry.source.peek()._tag === "pending",
			refetch: () => entry.source.call(),
		};
	};

	function useQuery<A, E>(spec: QuerySpec<A, E>): Query<A, E>;
	function useQuery<A, E>(
		key: QueryKey,
		run: () => Safe<A, E>,
		options?: QueryOptions<A>,
	): Query<A, E>;
	function useQuery<A, E>(
		keyOrSpec: QueryKey | QuerySpec<A, E>,
		run?: () => Safe<A, E>,
		options?: QueryOptions<A>,
	): Query<A, E> {
		if (isQuerySpec(keyOrSpec)) {
			return useQueryEntry(keyOrSpec.key, keyOrSpec.run, keyOrSpec);
		}
		if (run === undefined) throw new TypeError("useQuery: a key requires its loader");
		return useQueryEntry(keyOrSpec, run, options);
	}

	const invalidate = (prefix?: QueryKey): void => {
		for (const entry of entries.values()) {
			if (!isEntryOf<never, never>(entry)) continue;
			if (!matches(entry.key, prefix)) continue;
			entry.settledAt = 0;
			if (entry.subs > 0) entry.source.call();
		}
	};

	const prefetch = <A, E>(
		key: QueryKey,
		run: () => Safe<A, E>,
		options?: QueryOptions<A>,
	): void => {
		const settings = options ?? {};
		ensureLoaded(emplace(key, run, settings), settings);
	};

	const getQueryData = <A>(key: QueryKey): A | undefined => {
		const entry = entryOf<A, never>(hash(key));
		return entry?.state().data;
	};

	const setQueryData = <A>(key: QueryKey, update: A | ((previous: A | undefined) => A)): void => {
		const entry = entryOf<A, never>(hash(key));
		if (entry === undefined) return;
		const current = entry.state();
		const next = isUpdater(update) ? update(current.data) : update;
		entry.state.set({
			status: "success",
			data: next,
			error: undefined,
			updatedAt: Date.now(),
		});
	};

	const removeQuery = (key: QueryKey): void => {
		const id = hash(key);
		const entry = entries.get(id);
		if (!isEntryOf<never, never>(entry)) return;
		if (entry.gc !== undefined) clearTimeout(entry.gc);
		entries.delete(id);
		if (entry.persist) deps.device.remove(id);
	};

	return {
		_tag: QUERY_STORE_TAG,
		useQuery,
		invalidate,
		prefetch,
		getQueryData,
		setQueryData,
		removeQuery,
		count: (): number => entries.size,
	};
};

/** The one cache this window uses: built once, over the device layer. */
export const queryStore = createQueryStore({ device });
