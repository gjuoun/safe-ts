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
		return insertInto(this, this.children.length, node);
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
	readonly attrs = new Map<string, string>();
	readonly listeners: [string, EventListener][] = [];
	readonly refs: unknown[] = [];
	readonly directives: unknown[] = [];
	readonly accessorProps: [string, () => unknown][] = [];

	constructor(readonly tagName: string) {
		super();
	}

	setAttribute(name: string, value: string): void {
		this.attrs.set(name, value);
	}

	removeAttribute(name: string): void {
		this.attrs.delete(name);
	}

	addEventListener(type: string, listener: EventListener): void {
		this.listeners.push([type, listener]);
	}

	removeEventListener(type: string, listener: EventListener): void {
		const index = this.listeners.findIndex(([t, l]) => t === type && l === listener);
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
