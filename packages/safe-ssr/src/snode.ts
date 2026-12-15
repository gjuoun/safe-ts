export class SNode {
	parent: SParent | null = null;
	bound: Node | undefined;
	declare readonly nodeType: number;

	get parentNode(): Node | SParent | null {
		return this.bound !== undefined ? this.bound.parentNode : this.parent;
	}

	get nextSibling(): Node | SNode | null {
		if (this.bound !== undefined) return this.bound.nextSibling;
		return siblingOf(this);
	}
}

const siblingOf = (node: SNode): SNode | null => {
	const parent = node.parent;
	if (parent === null) return null;
	const index = parent.children.indexOf(node);
	return index === -1 ? null : (parent.children[index + 1] ?? null);
};

export abstract class SParent extends SNode {
	children: SNode[] = [];

	get firstChild(): SNode | null {
		return this.children[0] ?? null;
	}

	appendChild<T extends SNode>(node: T): T {
		if (node.parent !== null) node.parent.removeChild(node);
		if (node instanceof SFrag) {
			const moved = node.children.splice(0);
			for (const child of moved) {
				child.parent = this;
				this.children.push(child);
			}
			return node;
		}
		node.parent = this;
		this.children.push(node);
		return node;
	}

	insertBefore<T extends SNode>(node: T, marker: SNode | null): T {
		const index = marker === null ? this.children.length : this.children.indexOf(marker);
		return insertInto(this, index === -1 ? this.children.length : index, node);
	}

	removeChild<T extends SNode>(node: T): T {
		const index = this.children.indexOf(node);
		if (index !== -1) {
			this.children.splice(index, 1);
			node.parent = null;
		}
		return node;
	}

	append(...nodes: SNode[]): void {
		for (const node of nodes) this.appendChild(node);
	}
}

function insertInto<T extends SNode>(parent: SParent, index: number, node: T): T {
	if (node.parent !== null) node.parent.removeChild(node);
	if (node instanceof SFrag) {
		const moved = node.children.splice(0);
		for (const child of moved) child.parent = parent;
		parent.children.splice(index, 0, ...moved);
		return node;
	}
	node.parent = parent;
	parent.children.splice(index, 0, node);
	return node;
}

export class SElement extends SParent {
	readonly nodeType = 1;
	private _attrs: Map<string, string> | undefined;
	private _listeners: [string, EventListener][] | undefined;
	private _refs: unknown[] | undefined;
	private _directives: unknown[] | undefined;
	private _accessorProps: [string, () => unknown][] | undefined;

	get attrs(): Map<string, string> {
		let attrs = this._attrs;
		if (attrs === undefined) {
			attrs = new Map();
			this._attrs = attrs;
		}
		return attrs;
	}

	get listeners(): [string, EventListener][] {
		let listeners = this._listeners;
		if (listeners === undefined) {
			listeners = [];
			this._listeners = listeners;
		}
		return listeners;
	}

	get refs(): unknown[] {
		let refs = this._refs;
		if (refs === undefined) {
			refs = [];
			this._refs = refs;
		}
		return refs;
	}

	get directives(): unknown[] {
		let directives = this._directives;
		if (directives === undefined) {
			directives = [];
			this._directives = directives;
		}
		return directives;
	}

	get accessorProps(): [string, () => unknown][] {
		let accessorProps = this._accessorProps;
		if (accessorProps === undefined) {
			accessorProps = [];
			this._accessorProps = accessorProps;
		}
		return accessorProps;
	}

	peekAttrs(): Map<string, string> | undefined {
		return this._attrs;
	}

	peekListeners(): [string, EventListener][] | undefined {
		return this._listeners;
	}

	peekRefs(): unknown[] | undefined {
		return this._refs;
	}

	peekDirectives(): unknown[] | undefined {
		return this._directives;
	}

	peekAccessorProps(): [string, () => unknown][] | undefined {
		return this._accessorProps;
	}

	constructor(readonly tagName: string) {
		super();
	}

	setAttribute(name: string, value: string): void {
		this.attrs.set(name, value);
	}

	removeAttribute(name: string): void {
		this._attrs?.delete(name);
	}

	addEventListener(type: string, listener: EventListener): void {
		this.listeners.push([type, listener]);
	}

	removeEventListener(type: string, listener: EventListener): void {
		if (this._listeners === undefined) return;
		const index = this._listeners.findIndex(([t, l]) => t === type && l === listener);
		if (index !== -1) this.listeners.splice(index, 1);
	}
}

export class SText extends SNode {
	readonly nodeType = 3;

	constructor(private raw: string) {
		super();
	}

	get data(): string {
		return this.bound !== undefined ? (this.bound as CharacterData).data : this.raw;
	}

	set data(value: string) {
		if (this.bound !== undefined) (this.bound as CharacterData).data = value;
		else this.raw = value;
	}
}

export class SRawText extends SNode {
	readonly nodeType = 3;
	__rawHtml: string;

	constructor(raw: string) {
		super();
		this.__rawHtml = raw;
	}

	get data(): string {
		return this.bound !== undefined ? (this.bound as CharacterData).data : this.__rawHtml;
	}

	set data(value: string) {
		if (this.bound !== undefined) (this.bound as CharacterData).data = value;
		else this.__rawHtml = value;
	}
}

export class SComment extends SNode {
	readonly nodeType = 8;

	constructor(private raw: string) {
		super();
	}

	get data(): string {
		return this.bound !== undefined ? (this.bound as Comment).data : this.raw;
	}

	set data(value: string) {
		if (this.bound !== undefined) (this.bound as Comment).data = value;
		else this.raw = value;
	}
}

export class SFrag extends SParent {
	readonly nodeType = 11;
}
