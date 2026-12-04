import { Errors, type ErrorsOf, Runtime } from "../../src/index.ts";
import { batch, computed, render, Safe, signal, task } from "../../src/ui/index.ts";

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
		</section>
	);
}

const App = Safe.component(function* () {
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
