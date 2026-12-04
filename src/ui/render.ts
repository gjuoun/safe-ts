import { Outcome } from "../outcome.ts";
import { Safe } from "../safe.ts";
import { popScope, pushScope, setDefectHandler } from "./defer.ts";
import { materialize } from "./insert.ts";

export type RenderInput = Node | Safe<Node, never> | (() => Node | Safe<Node, never>);

export interface RenderOptions {
	readonly onDefect?: (defect: unknown) => void;
}

export function render(input: RenderInput, options?: RenderOptions): Safe<Node, never> {
	return new Safe((ctx) => {
		pushScope(ctx.scope);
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
