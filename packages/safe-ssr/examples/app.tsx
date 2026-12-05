import { Errors, type ErrorsOf, Runtime, Safe, signal } from "@gjuoun/safe-ts";
import { component, For, render, Show } from "@gjuoun/safe-ui";

export interface Todo {
	readonly userId: number;
	readonly id: number;
	readonly title: string;
	readonly completed: boolean;
}

const errs = Errors.define({
	network: (message: string) => ({ message }),
});
export type FetchErr = ErrorsOf<typeof errs>;

export interface TodoApi {
	readonly list: () => Safe<Todo[], FetchErr>;
	readonly create: (title: string) => Safe<Todo, FetchErr>;
	readonly update: (todo: Todo) => Safe<Todo, FetchErr>;
	readonly remove: (id: number) => Safe<unknown, FetchErr>;
}

const request = <A,>(
	url: string,
	init: RequestInit,
	read: (res: Response) => Promise<A>,
): Safe<A, FetchErr> =>
	Safe.call(
		async () => {
			const res = await fetch(url, init);
			if (!res.ok) throw new Error(`http ${res.status}`);
			return read(res);
		},
		(thrown): FetchErr => errs.network(String(thrown)),
	);

export const jsonPlaceholder = (base: string): TodoApi => ({
	list: () => request<Todo[]>(`${base}/todos?_limit=10`, {}, (res) => res.json()),
	create: (title) =>
		request<Todo>(
			`${base}/todos`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ title, completed: false, userId: 1 }),
			},
			(res) => res.json(),
		),
	update: (todo) =>
		request<Todo>(
			`${base}/todos/${todo.id}`,
			{
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(todo),
			},
			(res) => res.json(),
		),
	remove: (id) =>
		request<unknown>(`${base}/todos/${id}`, { method: "DELETE" }, (res) => res.json()),
});

export const todosSignal = signal<readonly Todo[]>([]);
export const draft = signal("");
const mutationErr = signal("");

const commit = <A,>(safe: Safe<A, FetchErr>, apply: () => void, revert: () => void): void => {
	mutationErr("");
	apply();
	void Runtime.run(safe).then((outcome) => {
		if (outcome._tag === "success") return;
		revert();
		mutationErr(errs.network("request failed").network.message);
	});
};

const inputValue = (event: Event): string | undefined => {
	const target = event.target;
	if (target === null || !("value" in target) || typeof target.value !== "string") {
		return undefined;
	}
	return target.value;
};

const TodoRow = (todo: Todo, api: TodoApi): Node => {
	const title = signal(todo.title);
	const done = signal(todo.completed);
	const editing = signal(false);
	let cancelling = false;

	const save = (raw: string): void => {
		const next = raw.trim();
		editing(false);
		if (next === "" || next === title()) return;
		const previous = title();
		commit(
			api.update({ userId: todo.userId, id: todo.id, title: next, completed: done() }),
			() => title(next),
			() => title(previous),
		);
	};

	const toggle = (event: Event): void => {
		event.preventDefault();
		const previous = done();
		commit(
			api.update({ userId: todo.userId, id: todo.id, title: title(), completed: !previous }),
			() => done(!previous),
			() => done(previous),
		);
	};

	const remove = (): void => {
		const removed = todo;
		commit(
			api.remove(todo.id),
			() => todosSignal(todosSignal().filter((t) => t.id !== removed.id)),
			() => todosSignal([...todosSignal(), removed]),
		);
	};

	const titleKey = (event: KeyboardEvent): void => {
		if (event.key === "Escape") {
			cancelling = true;
			editing(false);
			return;
		}
		if (event.key !== "Enter") return;
		event.preventDefault();
		const value = inputValue(event);
		if (value !== undefined) save(value);
	};

	const titleBlur = (event: Event): void => {
		if (cancelling) return;
		const value = inputValue(event);
		if (value !== undefined) save(value);
	};

	const startEdit = (): void => {
		cancelling = false;
		editing(true);
	};

	return (
		<li data-id={todo.id} class={() => (done() ? "done" : "")}>
			<input type="checkbox" checked={done} onClick={toggle} />
			{Show({
				when: editing,
				children: () => (
					<input data-edit type="text" value={title()} onKeydown={titleKey} onBlur={titleBlur} />
				),
				fallback: () => (
					<button data-title type="button" onClick={startEdit}>
						{title}
					</button>
				),
			})}
			<button data-del type="button" onClick={remove}>
				×
			</button>
		</li>
	);
};

const TodoView = (props: { api: TodoApi; todos: Todo[] }): Node => {
	todosSignal(props.todos);
	mutationErr("");

	const submit = (event: Event): void => {
		event.preventDefault();
		const title = draft().trim();
		if (title === "") return;
		const next: Todo = {
			userId: 1,
			id: Math.max(0, ...todosSignal().map((t) => t.id)) + 1,
			title,
			completed: false,
		};
		commit(
			props.api.create(title),
			() => {
				todosSignal([...todosSignal(), next]);
				draft("");
			},
			() => todosSignal(todosSignal().filter((t) => t.id !== next.id)),
		);
	};

	const input = (event: Event): void => {
		const value = inputValue(event);
		if (value !== undefined) draft(value);
	};

	return (
		<main data-app>
			<h1>todos</h1>
			<form data-form onSubmit={submit}>
				<input data-new type="text" placeholder="new todo" value={draft} onInput={input} />
				<button type="submit">add</button>
			</form>
			{Show({
				when: () => mutationErr() !== "",
				children: () => <p data-mutation-error>{mutationErr}</p>,
			})}
			<ul data-list>
				<For each={todosSignal} fallback={() => <li data-empty>no todos</li>}>
					{(todo: Todo) => TodoRow(todo, props.api)}
				</For>
			</ul>
		</main>
	);
};

const Fetcher = component(function* (props: { api: TodoApi }) {
	const todos = yield* props.api.list();
	return yield* render(() => <TodoView api={props.api} todos={todos} />);
});

export const App = (api: TodoApi): Node => (
	<div data-root>
		<Fetcher
			api={api}
			onSuspense={() => <p data-loading>loading…</p>}
			onFail={(error: FetchErr) => <p data-error>{error.network.message}</p>}
		/>
	</div>
);
