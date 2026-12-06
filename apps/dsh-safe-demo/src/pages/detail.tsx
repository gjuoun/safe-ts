import { signal, Text, View } from "nsh";
import { NavPage } from "nsh/base";
import { nav } from "../nav";
import { describeError, getJson, postJson } from "../query/http";
import { POSTS_KEY, type Post, postKey, postUrl } from "../query/posts";
import { getQueryData, invalidate, setQueryData, useQuery } from "../query/store";
import { useMutation } from "../query/use-mutation";
import { Button } from "../ui/button";
import { AppHeader } from "../ui/header";
import { Icon } from "../ui/icon";
import { Input } from "../ui/input";

interface SaveVars {
	readonly id: number;
	readonly title: string;
	/** What the cache held before the optimistic write, for the rollback. */
	readonly previous: Post;
	readonly previousRows: Post[] | undefined;
}

const withTitle = (rows: Post[] | undefined, id: number, title: string): Post[] =>
	(rows ?? []).map((row) => (row.id === id ? { ...row, title } : row));

/** One post: prefetched by the press in the list, edited optimistically here. */
export function DetailPage(props: { id: number }) {
	const post = useQuery(postKey(props.id), () => getJson<Post>(postUrl(props.id)), {
		staleTime: 60_000,
	});
	const editing = signal(false);
	const draft = signal("");
	const original = (): string => post.data()?.title ?? "";
	const dirty = (): boolean => editing() && draft() !== original();

	const save = useMutation(
		(vars: SaveVars) => postJson<Post>(postUrl(vars.id), { title: vars.title }),
		{
			onSuccess: (updated, vars) => {
				editing.set(false);
				setQueryData<Post>(postKey(vars.id), { ...updated, title: vars.title });
				invalidate(POSTS_KEY);
			},
			onError: (_error, vars) => {
				setQueryData<Post>(postKey(vars.id), vars.previous);
				if (vars.previousRows !== undefined) {
					setQueryData<Post[]>(POSTS_KEY, vars.previousRows);
				}
			},
		},
	);

	const startEdit = (): void => {
		draft.set(original());
		editing.set(true);
	};

	const submit = (): void => {
		const previous = getQueryData<Post>(postKey(props.id));
		if (previous === undefined) return;
		const previousRows = getQueryData<Post[]>(POSTS_KEY);
		const title = draft();
		const id = props.id;
		setQueryData<Post>(postKey(id), { ...previous, title });
		setQueryData<Post[]>(POSTS_KEY, (rows) => withTitle(rows ?? previousRows, id, title));
		save.mutate({ id, title, previous, previousRows });
	};

	return (
		<NavPage
			title={`Post ${props.id}`}
			popOnBack={!dirty()}
			header={
				<AppHeader
					title={`Post ${props.id}`}
					back
					onBack={() => nav.pop()}
					right={
						<Button
							label={editing() ? "Cancel" : "Edit title"}
							size="sm"
							variant="link"
							onPress={() => {
								if (editing()) editing.set(false);
								else startEdit();
							}}
						/>
					}
				/>
			}
		>
			<View class="flex-1 bg-background">
				<If when={post.status() === "loading" || post.status() === "idle"}>
					<View class="flex-1 items-center justify-center p-6">
						<Text class="text-sm text-muted-foreground">Loading the post…</Text>
					</View>
				</If>
				<If when={post.status() === "error"}>
					<View class="flex-1 items-center justify-center gap-3 p-6">
						<Icon name="alert" size="lg" tone="danger" />
						<Text class="text-sm text-destructive text-center">{describeError(post.error())}</Text>
						<Button label="Retry" size="sm" variant="outline" onPress={() => post.refetch()} />
					</View>
				</If>
				<If when={post.status() === "success"}>
					<View class="gap-4 p-4">
						<If when={editing()}>
							<Input
								testID="title"
								accessibilityLabel="Title"
								value={draft()}
								onChange={(event) => draft.set(event.value)}
								onSubmit={() => submit()}
							/>
						</If>
						<If when={!editing()}>
							<Text class="text-2xl font-semibold text-foreground">{original()}</Text>
						</If>
						<Text class="text-base text-foreground">{post.data()?.body ?? ""}</Text>
						<If when={editing()}>
							<View class="flex-row items-center gap-3">
								<Button
									label={save.pending() ? "Saving…" : "Save"}
									size="sm"
									disabled={save.pending() || draft().trim().length === 0}
									onPress={() => submit()}
								/>
							</View>
						</If>
						<If when={save.error() !== undefined}>
							<View class="flex-row items-center gap-2">
								<Icon name="alert" size="sm" tone="danger" />
								<Text class="text-sm text-destructive">{describeError(save.error())}</Text>
							</View>
						</If>
					</View>
				</If>
			</View>
		</NavPage>
	);
}
