import { Safe as CoreSafe } from "@gjuoun/safe-ts";
import { type Component, component } from "./component.ts";
import { defer } from "./defer.ts";
import {
	type Child,
	type ChildValue,
	insert,
	materialize,
	type SlotProps,
	toNode,
} from "./insert.ts";
import { setProp } from "./props.ts";
import { type RenderInput, type RenderOptions, render } from "./render.ts";

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		component: typeof component;
	}
}

export const Safe = Object.assign(CoreSafe, { component });

export type { Computed, Mount, Signal, Task } from "@gjuoun/safe-ts";
export { batch, computed, signal, task, untrack, watch } from "@gjuoun/safe-ts";
export { Fragment, jsx, jsxs } from "./jsx-runtime.ts";
export type { Child, ChildValue, Component, RenderInput, RenderOptions, SlotProps };
export { component, defer, insert, materialize, render, setProp, toNode };
