import { Runtime, Safe } from "@gjuoun/safe-ts";
import { type RenderInput, type RenderOptions, render } from "@gjuoun/safe-ui";
import { createServerStringHost } from "./backend.ts";
import { serialize } from "./serialize.ts";
import { SComment, SFrag } from "./snode.ts";

export interface RenderToStringResult {
	readonly html: string;
}

const drain = (pending: Set<Promise<unknown>>): Promise<void> => {
	const loop = async (): Promise<void> => {
		while (pending.size > 0) {
			const wave = [...pending];
			pending.clear();
			await Promise.allSettled(wave);
		}
	};
	return loop();
};

export function renderToString(
	input: RenderInput,
	options?: RenderOptions,
): Promise<RenderToStringResult> {
	return renderToStringAsync(input, options);
}

export async function renderToStringAsync(
	input: RenderInput,
	options?: RenderOptions,
): Promise<RenderToStringResult> {
	const host = createServerStringHost();
	const pending = new Set<Promise<unknown>>();
	const app = Safe.try(function* () {
		const node = yield* render(input, { ...options, pending }, host);
		yield* Safe.call(() => drain(pending));
		const root = new SFrag();
		root.appendChild(new SComment("["));
		root.appendChild(node as never);
		root.appendChild(new SComment("]"));
		return root;
	});
	const outcome = await Runtime.run(app as unknown as Safe<SFrag, never>);
	if (outcome._tag !== "success") {
		throw new Error("renderToString: render did not succeed", { cause: outcome });
	}
	return { html: serialize(outcome.value) };
}
