import { Errors, type ErrorsOf, Runtime } from "@gjuoun/safe-ts";
import {
	batch,
	computed,
	contextKey,
	For,
	Index,
	provide,
	render,
	Safe,
	Show,
	signal,
	store,
	task,
	uniqueId,
	unwrap,
	use,
} from "../../src/index.ts";

const errs = Errors.define({
	network: (message: string, url: string) => ({ message, url }),
});
type ApiErr = ErrorsOf<typeof errs>;

const userId = signal(1);
const theme = signal<"dark" | "light">("dark");

const fetchUser = (id: number, ms: number) =>
	Safe.call(
		(): Promise<{ name: string }> =>
			new Promise((resolve, reject) => {
				setTimeout(() => {
					if (id % 2 === 0) reject(new Error("user service down"));
					else resolve({ name: `user-${id}` });
				}, ms);
			}),
		(thrown): ApiErr => errs.network(String(thrown), `/api/user/${id}`),
	);

const user = task(() => fetchUser(userId(), 200));

const details = signal(false);

const rosterKey = contextKey<{ title: string }>();

const players = signal<readonly { id: number; name: string }[]>([
	{ id: 1, name: "ada" },
	{ id: 2, name: "linus" },
	{ id: 3, name: "grace" },
]);
let nextPlayerId = 4;

const Roster = Safe.component(function* () {
	const roster = use(rosterKey);
	return (
		<section class="roster">
			<h3>{roster.title}</h3>
			<ul>
				<For each={players} fallback={() => <li>no players</li>}>
					{(player, index) => (
						<li data-player>
							#{index} {player.name}
						</li>
					)}
				</For>
			</ul>
			<button
				type="button"
				onClick={() => {
					const list = [...players()];
					list.push({ id: nextPlayerId, name: `p-${nextPlayerId}` });
					nextPlayerId++;
					players(list);
				}}
			>
				add
			</button>
			<button type="button" onClick={() => players(players().slice(1))}>
				remove first
			</button>
			<button type="button" onClick={() => players([...players()].reverse())}>
				reverse
			</button>
			<button type="button" onClick={() => players([])}>
				clear
			</button>
		</section>
	);
});

const failText = (error: ApiErr): string => error.network.message;

const UserCard = Safe.component(function* () {
	const data = yield* fetchUser(2, 50);
	return <p class="card">card: {data.name}</p>;
});

const Counter = Safe.component(function* () {
	const count = signal(0);
	const double = computed(() => count() * 2);
	yield* Safe.defer(() => console.log("Counter unmounted"));

	return (
		<div class="counter">
			<h1 data-count>
				{count} ×2 = {double}
			</h1>
			<button type="button" data-counter-plus onClick={() => count(count() + 1)}>
				+1
			</button>
			<button type="button" data-counter-minus onClick={() => count(count() - 1)}>
				-1
			</button>
			<button
				type="button"
				onClick={() => {
					batch(() => {
						count(0);
						userId(userId() + 1);
					});
				}}
			>
				reset & next user
			</button>
		</div>
	);
});

function UserPanel() {
	const doubled = computed(() => userId() * 2);
	const card = computed(() => {
		const mount = user();
		switch (mount._tag) {
			case "initial":
				return <p data-task>idle</p>;
			case "pending":
				return <p data-task>loading…</p>;
			case "success":
				return <p data-task>{mount.value.name}</p>;
			case "fail":
				return <p data-task>failed: {failText(mount.error)}</p>;
			default:
				return <p data-task>—</p>;
		}
	});

	return (
		<section class="panel">
			<h2>
				User #{userId} (id×2 = {doubled})
			</h2>
			{card}
			<button type="button" onClick={() => userId(userId() + 1)}>
				next user
			</button>
			<button type="button" onClick={() => theme(theme() === "dark" ? "light" : "dark")}>
				toggle theme
			</button>
			<button type="button" onClick={() => details(!details())}>
				toggle details
			</button>
			{Show({
				when: () => details(),
				fallback: () => <small>details hidden</small>,
				children: () => <p class="details">user id: {userId}</p>,
			})}
		</section>
	);
}

const form = store({
	user: { name: "ada", email: "ada@example.com" },
	tags: ["eng"],
});

const nameLabel = uniqueId();
const emailLabel = uniqueId();

function ProfileForm() {
	return (
		<section class="profile">
			<h3>profile (store)</h3>
			<label for={nameLabel}>name</label>
			<input
				id={nameLabel}
				value={form.user.name}
				onInput={(event: Event) => {
					const input = event.target;
					if (input instanceof HTMLInputElement) form.user.name = input.value;
				}}
			/>
			<label for={emailLabel}>email</label>
			<input
				id={emailLabel}
				value={form.user.email}
				onInput={(event: Event) => {
					const input = event.target;
					if (input instanceof HTMLInputElement) form.user.email = input.value;
				}}
			/>
			<p data-echo>{() => `editing ${form.user.name} <${form.user.email}>`}</p>
			<button type="button" onClick={() => console.log(unwrap(form))}>
				snapshot
			</button>
		</section>
	);
}

const letters = signal<readonly string[]>(["a", "b", "a"]);

function PositionalList() {
	return (
		<section class="positional">
			<h3>positional list (Index)</h3>
			<ul>
				<Index each={letters} fallback={() => <li>empty</li>}>
					{(letter, index) => (
						<li>
							{index} {letter}
						</li>
					)}
				</Index>
			</ul>
			<button type="button" onClick={() => letters(["b", "b", "b"])}>
				dupes
			</button>
			<button type="button" onClick={() => letters(["a", "b", "a", "c"])}>
				grow
			</button>
			<button type="button" onClick={() => letters(["a"])}>
				shrink
			</button>
		</section>
	);
}

const App = Safe.component(function* () {
	provide(rosterKey, { title: "Roster" });
	return (
		<main data-app class={theme}>
			<h1>safe-ts ui</h1>
			<Counter />
			<Counter />
			<UserPanel />
			<UserCard
				onSuspense={() => <p class="card">loading card…</p>}
				onFail={(error) => <p class="card">card failed: {failText(error)}</p>}
			/>
			<Roster />
			<ProfileForm />
			<PositionalList />
		</main>
	);
});

const app = Safe.try(function* () {
	const node = yield* render(App());
	document.body.appendChild(node);
	yield* Safe.defer(() => {
		node.parentNode?.removeChild(node);
	});
	yield* Safe.call(() => new Promise<never>(() => {}));
});

Runtime.run(app);
