import { createStringHost } from "./backend.ts";
import { type RenderToStringResult, renderToString, renderToStringAsync } from "./render.ts";
import { serialize, serializeChildren } from "./serialize.ts";
import { SComment, SElement, SFrag, SNode, SText } from "./snode.ts";

export const version = "0.3.1";

export {
	createStringHost,
	type RenderToStringResult,
	renderToString,
	renderToStringAsync,
	SComment,
	SElement,
	SFrag,
	SNode,
	SText,
	serialize,
	serializeChildren,
};
