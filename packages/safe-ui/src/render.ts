import { Outcome, Safe } from "@gjuoun/safe-ts";
import { popScope, pushScope, setDefectHandler } from "./defer.ts";
import { bindHost, type Host } from "./host.ts";
import { materialize } from "./insert.ts";
import { bindPending } from "./pending.ts";

export type RenderInput = Node | Safe<Node, never> | (() => Node | Safe<Node, never>);

export interface RenderOptions {
	readonly onDefect?: (defect: unknown) => void;
	readonly pending?: Set<Promise<unknown>>;
}

export function render(
	input: RenderInput,
	options?: RenderOptions,
	host?: Host,
): Safe<Node, never> {
	return new Safe((ctx) => {
		pushScope(ctx.scope);
		if (host !== undefined) bindHost(host, ctx.scope);
		if (options?.pending !== undefined) bindPending(options.pending, ctx.scope);
		const restore = setDefectHandler(options?.onDefect);
		try {
			return Outcome.succeed(resolve(input));
		} finally {
			setDefectHandler(restore);
			popScope();
		}
	});
}

function resolve(input: RenderInput): Node {
	if (input instanceof Safe) return materialize(input);
	if (typeof input === "function") return resolve(input());
	return input;
}
