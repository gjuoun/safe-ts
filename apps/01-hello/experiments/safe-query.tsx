import type { Mount, Policy, Safe, Task } from "@gjuoun/safe-ts";
import { Pipe, task } from "@gjuoun/safe-ts";
import { cleanup, context, type Signal, signal } from "nsh";
import type { JSX } from "nsh/jsx-runtime";

export type QueryKey = readonly unknown[];

export interface Retry {
	attempts: number;
	delayMs?: number;
}

export interface QueryDefaults {
	staleTime?: number;
	gcTime?: number;
	retry?: Retry | Policy<never>;
	refetchInterval?: number;
}

export interface SafeQueryOptions<A, E> extends QueryDefaults {
	key: QueryKey;
	run: () => Safe<A, E>;
	enabled?: boolean;
}

export type QueryStatus = "pending" | "error" | "success";
export type MutationStatus = "idle" | QueryStatus;

export interface SafeQueryResult<A, E> {
	data(): A | undefined;
	error(): E | undefined;
	status(): QueryStatus;
	isPending(): boolean;
	isSuccess(): boolean;
	isError(): boolean;
	isFetching(): boolean;
	refetch(): void;
	get(): Mount<A, E>;
}

const statusOf = <A, E>(mount: Mount<A, E>): QueryStatus => {
	switch (mount._tag) {
		case "success":
			return "success";
		case "fail":
		case "die":
			return "error";
		case "pending":
			if (mount.previous?._tag === "success") return "success";
			if (mount.previous?._tag === "fail" || mount.previous?._tag === "die") return "error";
			return "pending";
		default:
			return "pending";
	}
};

const mutationStatusOf = <A, E>(mount: Mount<A, E>): MutationStatus =>
	mount._tag === "initial" ? "idle" : statusOf(mount);

const dataOf = <A, E>(mount: Mount<A, E>): A | undefined => {
	if (mount._tag === "success") return mount.value;
	if (mount._tag === "pending" && mount.previous?._tag === "success") return mount.previous.value;
	return undefined;
};

const errorOf = <A, E>(mount: Mount<A, E>): E | undefined => {
	if (mount._tag === "fail") return mount.error;
	if (mount._tag === "pending" && mount.previous?._tag === "fail") return mount.previous.error;
	return undefined;
};

interface Entry<A, E> {
	key: QueryKey;
	source: Task<A, E, []>;
	cell: Signal<Mount<A, E>>;
	subs: number;
	settledAt: number;
	gc: ReturnType<typeof setTimeout> | undefined;
	timer: ReturnType<typeof setInterval> | undefined;
}

const hash = (key: QueryKey): string => JSON.stringify(key);

const matches = (key: QueryKey, filter?: QueryKey): boolean =>
	filter === undefined || filter.every((part, index) => key[index] === part);

const isSettled = (mount: Mount<never, never>): boolean =>
	mount._tag === "success" || mount._tag === "fail" || mount._tag === "die";

export interface Snapshot {
	settledAt: number;
	mount: Mount<never, never>;
}

export class QueryClient {
	readonly entries = new Map<string, Entry<never, never>>();
	readonly snapshots = new Map<string, Snapshot>();
	onChange: (() => void) | undefined;

	constructor(readonly defaults: QueryDefaults = {}) {}

	size(): number {
		return this.entries.size;
	}

	clear(): void {
		this.entries.clear();
	}

	invalidateQueries(filter?: { key?: QueryKey }): void {
		for (const entry of this.entries.values()) {
			if (matches(entry.key, filter?.key)) entry.source.call();
		}
	}

	removeQueries(filter?: { key?: QueryKey }): void {
		for (const [id, entry] of this.entries) {
			if (matches(entry.key, filter?.key)) this.entries.delete(id);
		}
	}

	getQueryData<A>(key: QueryKey): A | undefined {
		const entry = this.entries.get(hash(key)) as Entry<A, never> | undefined;
		if (entry !== undefined) {
			const mount = entry.cell();
			if (mount._tag === "success") return mount.value;
		}
		const snapshot = this.snapshots.get(hash(key));
		if (snapshot === undefined) return undefined;
		return snapshot.mount._tag === "success" ? (snapshot.mount.value as A) : undefined;
	}

	setQueryData<A>(key: QueryKey, value: A): void {
		const entry = this.entries.get(hash(key)) as Entry<A, never> | undefined;
		if (entry !== undefined) {
			entry.cell.set({ _tag: "success", value });
			entry.settledAt = Date.now();
			this.onChange?.();
			return;
		}
		this.snapshots.set(hash(key), {
			settledAt: Date.now(),
			mount: { _tag: "success", value } as Mount<never, never>,
		});
	}
}

const fallback = new QueryClient();
const ClientContext = context<QueryClient | null>(null);

export function SafeQueryProvider(props: {
	client?: QueryClient;
	children?: JSX.Element;
}): JSX.Element {
	const client = props.client ?? new QueryClient();
	return <ClientContext.Provider value={client}>{props.children}</ClientContext.Provider>;
}

export function useQueryClient(): QueryClient {
	return ClientContext() ?? fallback;
}

function entryOf<A, E>(client: QueryClient, options: SafeQueryOptions<A, E>): Entry<A, E> {
	const id = hash(options.key);
	const found = client.entries.get(id) as Entry<A, E> | undefined;
	if (found !== undefined) return found;
	const retry = options.retry ?? client.defaults.retry;
	const program =
		retry === undefined ? undefined : (options.run().pipe(Pipe.retry(retry)) as Safe<A, E>);
	const source = task(program === undefined ? options.run : () => program);
	const entry: Entry<A, E> = {
		key: options.key,
		source,
		cell: signal<Mount<A, E>>(source.peek()),
		subs: 0,
		settledAt: 0,
		gc: undefined,
		timer: undefined,
	};
	client.entries.set(id, entry as unknown as Entry<never, never>);
	return entry;
}

export function safeQuery<A, E>(options: SafeQueryOptions<A, E>): SafeQueryResult<A, E> {
	const client = useQueryClient();
	const staleTime = options.staleTime ?? client.defaults.staleTime ?? 0;
	const gcTime = options.gcTime ?? client.defaults.gcTime ?? 30_000;
	const interval = options.refetchInterval ?? client.defaults.refetchInterval;
	const entry = entryOf(client, options);
	const id = hash(options.key);

	entry.subs += 1;
	if (entry.gc !== undefined) {
		clearTimeout(entry.gc);
		entry.gc = undefined;
	}

	const stop = entry.source.subscribe((mount) => {
		entry.cell.set(mount);
		if (isSettled(mount as Mount<never, never>)) entry.settledAt = Date.now();
	});

	const inFlight = entry.source.peek()._tag === "pending";
	const fresh = entry.settledAt !== 0 && Date.now() - entry.settledAt < staleTime;
	if (options.enabled !== false && !inFlight && !fresh) entry.source.call();
	if (options.enabled !== false && interval !== undefined && entry.timer === undefined) {
		entry.timer = setInterval(() => entry.source.call(), interval);
	}

	cleanup(() => {
		stop();
		entry.subs -= 1;
		if (entry.subs > 0) return;
		if (entry.timer !== undefined) {
			clearInterval(entry.timer);
			entry.timer = undefined;
		}
		entry.gc = setTimeout(() => {
			if (entry.subs === 0) client.entries.delete(id);
		}, gcTime);
	});

	return {
		data() {
			return dataOf(entry.cell());
		},
		error() {
			return errorOf(entry.cell());
		},
		status() {
			return statusOf(entry.cell());
		},
		isPending() {
			return statusOf(entry.cell()) === "pending";
		},
		isSuccess() {
			return statusOf(entry.cell()) === "success";
		},
		isError() {
			return statusOf(entry.cell()) === "error";
		},
		isFetching() {
			return entry.cell()._tag === "pending";
		},
		refetch() {
			entry.source.call();
		},
		get() {
			return entry.cell();
		},
	};
}

export interface SafeMutationOptions<A, E, V> {
	run: (vars: V) => Safe<A, E>;
	onSuccess?: (value: A, vars: V) => void;
	onError?: (error: E, vars: V) => void;
	onSettled?: (mount: Mount<A, E>, vars: V) => void;
}

export interface SafeMutationResult<A, E, V> {
	mutate(vars: V): void;
	data(): A | undefined;
	error(): E | undefined;
	status(): MutationStatus;
	isPending(): boolean;
	isSuccess(): boolean;
	isError(): boolean;
	reset(): void;
	get(): Mount<A, E>;
}

export function safeMutation<A, E, V>(
	options: SafeMutationOptions<A, E, V>,
): SafeMutationResult<A, E, V> {
	const source = task(options.run);
	const cell = signal<Mount<A, E>>(source.peek());
	let last: V | undefined;

	const stop = source.subscribe((mount) => {
		cell.set(mount);
		const vars = last as V;
		if (mount._tag === "success") options.onSuccess?.(mount.value, vars);
		else if (mount._tag === "fail") options.onError?.(mount.error, vars);
		if (isSettled(mount as Mount<never, never>)) options.onSettled?.(mount, vars);
	});
	cleanup(stop);

	return {
		mutate(vars) {
			last = vars;
			source.call(vars);
		},
		data() {
			return dataOf(cell());
		},
		error() {
			return errorOf(cell());
		},
		status() {
			return mutationStatusOf(cell());
		},
		isPending() {
			return mutationStatusOf(cell()) === "pending";
		},
		isSuccess() {
			return mutationStatusOf(cell()) === "success";
		},
		isError() {
			return mutationStatusOf(cell()) === "error";
		},
		get() {
			return cell();
		},
		reset() {
			cell.set({ _tag: "initial" });
		},
	};
}
