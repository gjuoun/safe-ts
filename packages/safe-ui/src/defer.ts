import type { Finalizer } from "@gjuoun/safe-ts";
import { addFinalizer, type Ctx } from "@gjuoun/safe-ts/internal";
import type { Host } from "./host.ts";

type DefectHandler = (defect: unknown) => void;

const ctxStack: Ctx[] = [];

const ctxParents = new WeakMap<Ctx, Ctx | undefined>();

const hostOfCtx = new WeakMap<Ctx, Host>();

let lastHost: Host | undefined;

export function defer(cleanup: () => void): void {
	const top = ctxStack[ctxStack.length - 1];
	if (top === undefined) {
		throw new Error("safe-ts ui: defer requires an ambient ctx");
	}
	const finalizer: Finalizer = () => cleanup();
	addFinalizer(top, finalizer);
}

export function pushCtx(ctx: Ctx, parent?: Ctx): void {
	const previous = ctxStack[ctxStack.length - 1];
	ctxStack.push(ctx);
	ctxParents.set(ctx, parent ?? previous);
}

export function popCtx(): void {
	ctxStack.pop();
}

export function currentCtx(): Ctx | undefined {
	return ctxStack[ctxStack.length - 1];
}

export function parentCtx(ctx: Ctx): Ctx | undefined {
	return ctxParents.get(ctx);
}

export function bindHost(host: Host, ctx: Ctx): void {
	hostOfCtx.set(ctx, host);
	lastHost = host;
}

export function scopedHost(): Host | undefined {
	let ctx = ctxStack[ctxStack.length - 1];
	while (ctx !== undefined) {
		const host = hostOfCtx.get(ctx);
		if (host !== undefined) return host;
		const parent = ctxParents.get(ctx);
		if (parent === undefined) return lastHost;
		ctx = parent;
	}
	return lastHost;
}

export function currentDefectHandler(): DefectHandler | undefined {
	return defectHandler;
}

let defectHandler: DefectHandler | undefined;

export function setDefectHandler(handler: DefectHandler | undefined): DefectHandler | undefined {
	const previous = defectHandler;
	defectHandler = handler;
	return previous;
}

export function fallbackDefectReport(defect: unknown): void {
	console.error("safe-ts ui: component died", defect);
}
