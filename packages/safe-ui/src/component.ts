import { type Outcome, Safe } from "@gjuoun/safe-ts";
import { drive, type Yieldable, type YieldError } from "@gjuoun/safe-ts/internal";
import type { Child, SlotProps } from "./insert.ts";

export type Component<P, E> =
	Record<string, never> extends P
		? (props?: P & SlotProps<E> & { children?: Child }) => Node & Safe<Node, E>
		: (props: P & SlotProps<E> & { children?: Child }) => Node & Safe<Node, E>;

export function component<P, Y extends Yieldable>(
	body: (props: P) => Generator<Y, Node, any>,
): Component<P, YieldError<Y>> {
	return ((props: P) =>
		new Safe(
			(ctx) =>
				drive(body(props), ctx) as
					| Outcome<Node, YieldError<Y>>
					| Promise<Outcome<Node, YieldError<Y>>>,
		)) as unknown as Component<P, YieldError<Y>>;
}
