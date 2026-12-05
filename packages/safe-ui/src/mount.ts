import { Runtime, Safe } from "@gjuoun/safe-ts";
import { createDomHost } from "./host.ts";
import { type RenderInput, type RenderOptions, render } from "./render.ts";

export interface MountOptions extends RenderOptions {
	readonly signal?: AbortSignal;
}

export interface MountHandle {
	readonly done: Promise<void>;
	dispose(): Promise<void>;
}

export function mount(
	input: RenderInput,
	target: Element | DocumentFragment,
	options?: MountOptions,
): MountHandle {
	const controller = new AbortController();
	const signal =
		options?.signal === undefined
			? controller.signal
			: AbortSignal.any([controller.signal, options.signal]);

	const app = Safe.try(function* () {
		const document = target.ownerDocument ?? globalThis.document;
		const host = createDomHost(document);
		const start = host.createComment("safe-ui:mount");
		const end = host.createComment("safe-ui:mount");
		target.appendChild(start);
		target.appendChild(end);

		const node = yield* render(input, options, host);
		target.insertBefore(node, end);

		yield* Safe.defer(() => {
			let child = start.nextSibling;
			while (child !== null && child !== end) {
				const next = child.nextSibling;
				target.removeChild(child);
				child = next;
			}
			target.removeChild(start);
			target.removeChild(end);
		});

		yield* Safe.call((scheduler) => new Promise<void>((resolve) => scheduler.onCancel(resolve)));
	});

	const done = Runtime.run(app, { signal }).then(() => undefined);
	return {
		done,
		dispose: () => {
			controller.abort();
			return done;
		},
	};
}
