import { Safe as S, type Safe } from "@gjuoun/safe-ts";
import { signal, Text, View, type ViewRef } from "nsh";
import { NavPage } from "nsh/base";
import { checkState, outcomeOf, useSafe } from "../lib/safe";
import { nav } from "../nav";
import { describeError, postJson } from "../query/http";
import { POSTS_ENDPOINT, POSTS_KEY, type Post } from "../query/posts";
import { invalidate, setQueryData } from "../query/store";
import { useMutation } from "../query/use-mutation";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { AppHeader } from "../ui/header";
import { Icon } from "../ui/icon";
import { Input } from "../ui/input";

interface FormError {
	readonly field: "title" | "body";
	readonly message: string;
}

const MIN_TITLE = 3;
const MIN_BODY = 10;

const validateTitle = (value: string): Safe<string, FormError> =>
	value.trim().length >= MIN_TITLE
		? S.ok(value.trim())
		: S.err({ field: "title", message: `at least ${MIN_TITLE} characters` });

const validateBody = (value: string): Safe<string, FormError> =>
	value.trim().length >= MIN_BODY
		? S.ok(value.trim())
		: S.err({ field: "body", message: `at least ${MIN_BODY} characters` });

const draft = signal("");
const bodyDraft = signal("");

/** The form screen: two fields validated on blur, one submit with its own error surface. */
export function FormPage() {
	const titleCheck = useSafe(() => validateTitle(draft()), { auto: false });
	const bodyCheck = useSafe(() => validateBody(bodyDraft()), { auto: false });

	const titleErrorRef = signal<ViewRef | undefined>(undefined);
	const bodyErrorRef = signal<ViewRef | undefined>(undefined);

	const save = useMutation(
		(vars: { title: string; body: string }) =>
			postJson<Post>(POSTS_ENDPOINT, { ...vars, userId: 1 }),
		{
			onSuccess: (created) => {
				setQueryData<Post[]>(POSTS_KEY, (rows) => [created, ...(rows ?? [])]);
				invalidate(POSTS_KEY);
				nav.pop();
			},
		},
	);

	const publish = (): void => {
		titleCheck.run();
		bodyCheck.run();
		const title = outcomeOf(validateTitle(draft()));
		const body = outcomeOf(validateBody(bodyDraft()));
		if (title._tag !== "success" || body._tag !== "success") return;
		save.mutate({ title: title.value, body: body.value });
	};

	const titleState = () => checkState(titleCheck.get());
	const bodyState = () => checkState(bodyCheck.get());

	return (
		<NavPage title="New post" header={<AppHeader title="New post" back onBack={() => nav.pop()} />}>
			<View class="flex-1 gap-4 bg-background p-4">
				<Card title="Title" description="The headline the list shows.">
					<Input
						testID="title"
						accessibilityLabel="Title"
						placeholder="A title of at least 3 characters"
						invalid={titleState().status === "error"}
						accessibilityDescribedBy={titleErrorRef()}
						value={draft()}
						onChange={(event) => draft.set(event.value)}
						onBlur={() => titleCheck.run()}
						onSubmit={() => bodyCheck.run()}
					/>
					<If when={titleState().status === "error"}>
						<Text class="text-xs text-destructive" ref={(node) => titleErrorRef.set(node)}>
							{titleState().error?.message ?? ""}
						</Text>
					</If>
					<If when={titleState().status === "ok"}>
						<View class="flex-row items-center gap-1">
							<Icon name="check" size="sm" tone="primary" />
							<Text class="text-xs text-theme-green">Title looks good</Text>
						</View>
					</If>
				</Card>

				<Card title="Body" description="What the post says.">
					<Input
						testID="body"
						accessibilityLabel="Body"
						placeholder="At least 10 characters"
						multiline
						invalid={bodyState().status === "error"}
						accessibilityDescribedBy={bodyErrorRef()}
						value={bodyDraft()}
						onChange={(event) => bodyDraft.set(event.value)}
						onBlur={() => bodyCheck.run()}
					/>
					<If when={bodyState().status === "error"}>
						<Text class="text-xs text-destructive" ref={(node) => bodyErrorRef.set(node)}>
							{bodyState().error?.message ?? ""}
						</Text>
					</If>
					<If when={bodyState().status === "ok"}>
						<View class="flex-row items-center gap-1">
							<Icon name="check" size="sm" tone="primary" />
							<Text class="text-xs text-theme-green">Body looks good</Text>
						</View>
					</If>
				</Card>

				<If when={save.error() !== undefined}>
					<View class="flex-row items-center gap-2">
						<Icon name="alert" size="sm" tone="danger" />
						<Text class="text-sm text-destructive">{describeError(save.error())}</Text>
					</View>
				</If>

				<Button
					label={save.pending() ? "Publishing…" : "Publish"}
					disabled={save.pending()}
					onPress={() => publish()}
				/>
			</View>
		</NavPage>
	);
}
