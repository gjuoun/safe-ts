import { Safe as CoreSafe } from "@gjuoun/safe-ts";
import { type Component, component } from "./component.ts";
import { type ContextKey, contextKey, provide, use } from "./context.ts";
import {
	Match,
	type MatchOptions,
	Show,
	type ShowOptions,
	Switch,
	type SwitchOptions,
} from "./control.ts";
import { defer } from "./defer.ts";
import { uniqueId } from "./id.ts";
import {
	type Child,
	type ChildValue,
	insert,
	materialize,
	type SlotProps,
	toNode,
} from "./insert.ts";
import {
	For,
	type ForProps,
	Index,
	type IndexProps,
	type ItemValue,
	indexArray,
	type ListSource,
	type MapArrayOptions,
	mapArray,
} from "./list.ts";
import { type MountHandle, type MountOptions, mount } from "./mount.ts";
import { setProp, splitProps, type UseDirectiveArg } from "./props.ts";
import { type RenderInput, type RenderOptions, render } from "./render.ts";
import { store, unwrap } from "./store.ts";

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		component: typeof component;
	}
}

export const Safe = Object.assign(CoreSafe, { component });

export type { Computed, Mount, Signal, Task } from "@gjuoun/safe-ts";
export { batch, computed, signal, task, untrack, watch } from "@gjuoun/safe-ts";
export { Fragment, jsx, jsxDEV, jsxs } from "./jsx-runtime.ts";
export type {
	Child,
	ChildValue,
	Component,
	ContextKey,
	ForProps,
	IndexProps,
	ItemValue,
	ListSource,
	MapArrayOptions,
	MatchOptions,
	MountHandle,
	MountOptions,
	RenderInput,
	RenderOptions,
	ShowOptions,
	SlotProps,
	SwitchOptions,
	UseDirectiveArg,
};
export {
	component,
	contextKey,
	defer,
	For,
	Index,
	indexArray,
	insert,
	Match,
	mapArray,
	materialize,
	mount,
	provide,
	render,
	Show,
	Switch,
	setProp,
	splitProps,
	store,
	toNode,
	uniqueId,
	unwrap,
	use,
};
