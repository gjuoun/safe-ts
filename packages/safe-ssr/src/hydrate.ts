import { Runtime, Safe } from "@gjuoun/safe-ts";
import {
	type MountHandle,
	type MountOptions,
	mount,
	type RenderInput,
	type RenderOptions,
	render,
} from "@gjuoun/safe-ui";
import { createDomHost, type Host } from "@gjuoun/safe-ui/host";
import { readMarker } from "@gjuoun/safe-ui/markers";
import { createStringHost } from "./backend.ts";
import { bind } from "./bind.ts";
import { SComment, SFrag, type SNode, type SParent } from "./snode.ts";

export interface HydrateOptions extends RenderOptions {
	readonly signal?: AbortSignal;
	readonly recover?: boolean;
	readonly onMismatch?: (reason: string) => void;
}

const phased = (descriptor: Host, dom: Host): Host & { useDom(): void } => {
	const phase: { current: Host } = { current: descriptor };
	const forward =
		<K extends keyof Host>(key: K) =>
		(...args: unknown[]) =>
			(phase.current[key] as (...a: unknown[]) => unknown)(...args);
	return {
		markers: true,
		live: true,
		createElement: forward("createElement") as Host["createElement"],
		createText: forward("createText") as Host["createText"],
		createComment: forward("createComment") as Host["createComment"],
		createFragment: forward("createFragment") as Host["createFragment"],
		setProp: forward("setProp") as Host["setProp"],
		bindProp: forward("bindProp") as Host["bindProp"],
		bindListener: forward("bindListener") as Host["bindListener"],
		applyRef: forward("applyRef") as Host["applyRef"],
		applyDirective: forward("applyDirective") as Host["applyDirective"],
		useDom: () => {
			phase.current = dom;
		},
	};
};

const findRootMarker = (target: Element | DocumentFragment): Comment | undefined => {
	let node = target.firstChild;
	while (node !== null) {
		if (node.nodeType === 8 && readMarker((node as Comment).data)?.kind === "root") {
			return node as Comment;
		}
		node = node.nextSibling;
	}
	return undefined;
};

export function hydrate(
	input: RenderInput,
	target: Element | DocumentFragment,
	options?: HydrateOptions,
): MountHandle {
	const document = target.ownerDocument ?? globalThis.document;
	const root = findRootMarker(target);
	if (root === undefined) {
		if (options?.recover === false) {
			throw new Error("hydrate: no <!--[--> root marker found in target");
		}
		return mount(input, target, options as MountOptions);
	}

	const descriptor = createStringHost();
	const dom = createDomHost(document);
	const host = phased(descriptor, dom);

	const controller = new AbortController();
	const signal =
		options?.signal === undefined
			? controller.signal
			: AbortSignal.any([controller.signal, options.signal]);

	const pending = new Set<Promise<unknown>>();
	const app = Safe.try(function* () {
		const node = (yield* render(input, { ...options, pending }, host)) as unknown as SNode;
		yield* Safe.call(async () => {
			while (pending.size > 0) {
				const wave = [...pending];
				pending.clear();
				await Promise.allSettled(wave);
			}
		});
		const tokenRoot = new SFrag() as SParent & { children: SNode[] };
		tokenRoot.appendChild(new SComment("["));
		tokenRoot.appendChild(node as SNode);
		tokenRoot.appendChild(new SComment("]"));
		const bound = bind(tokenRoot, target as unknown as Node, options?.onMismatch);
		host.useDom();
		yield* Safe.defer(() => {
			for (const dispose of bound.disposables) dispose();
		});
		yield* Safe.call((scheduler) => new Promise<void>((resolve) => scheduler.onCancel(resolve)));
	});

	const done = Runtime.run(app as unknown as Safe<void, never>, { signal }).then(() => undefined);
	return {
		done,
		dispose: () => {
			controller.abort();
			return done;
		},
	};
}
