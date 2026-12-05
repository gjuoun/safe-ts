import type { Finalizer } from "@gjuoun/safe-ts";
import type { Scope } from "@gjuoun/safe-ts/internal";
import type { Host } from "./host.ts";

type DefectHandler = (defect: unknown) => void;

const scopeStack: Scope[] = [];

const scopeParents = new WeakMap<Scope, Scope | undefined>();

const hostOfScope = new WeakMap<Scope, Host>();

let lastHost: Host | undefined;

export function defer(cleanup: () => void): void {
	const top = scopeStack[scopeStack.length - 1];
	if (top === undefined) {
		throw new Error("safe-ts ui: defer requires an ambient scope");
	}
	const finalizer: Finalizer = () => cleanup();
	top.add(finalizer);
}

export function pushScope(scope: Scope, parent?: Scope): void {
	const previous = scopeStack[scopeStack.length - 1];
	scopeStack.push(scope);
	scopeParents.set(scope, parent ?? previous);
}

export function popScope(): void {
	scopeStack.pop();
}

export function currentScope(): Scope | undefined {
	return scopeStack[scopeStack.length - 1];
}

export function parentScope(scope: Scope): Scope | undefined {
	return scopeParents.get(scope);
}

export function bindHost(host: Host, scope: Scope): void {
	hostOfScope.set(scope, host);
	lastHost = host;
}

export function scopedHost(): Host | undefined {
	let scope = scopeStack[scopeStack.length - 1];
	while (scope !== undefined) {
		const host = hostOfScope.get(scope);
		if (host !== undefined) return host;
		const parent = scopeParents.get(scope);
		if (parent === undefined) return lastHost;
		scope = parent;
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
