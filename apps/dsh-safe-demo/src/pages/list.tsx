import { List, Text, View } from "nsh";
import { NavPage } from "nsh/base";
import { nav } from "../nav";
import { describeError, getJson } from "../query/http";
import { POSTS_KEY, POSTS_URL, type Post, postKey, postUrl } from "../query/posts";
import { prefetch, useQuery } from "../query/store";
import { AsyncView } from "../ui/async-view";
import { AppHeader, IconButton } from "../ui/header";

const rowClass =
	"gap-1 rounded-(--radius) border border-border bg-card px-4 py-3 transition-colors duration-150 motion-reduce:transition-none active:bg-accent";

/** The list screen: one cached query, a virtualized list, pull-to-refresh, a prefetch on press. */
export function ListPage() {
	const posts = useQuery(POSTS_KEY, () => getJson<Post[]>(POSTS_URL), {
		staleTime: 60_000,
		persist: true,
	});
	const rows = () => posts.data() ?? [];
	const refresh = () => posts.refetch();

	const open = (id: number): void => {
		prefetch(postKey(id), () => getJson<Post>(postUrl(id)), { staleTime: 60_000 });
		nav.push({ name: "detail", id });
	};

	return (
		<NavPage
			title="Posts"
			header={
				<AppHeader
					title="Posts"
					right={
						<View class="flex-row items-center gap-1">
							<IconButton name="plus" label="New post" onPress={() => nav.push({ name: "form" })} />
							<IconButton
								name="settings"
								label="Settings"
								onPress={() => nav.push({ name: "settings" })}
							/>
						</View>
					}
				/>
			}
		>
			<AsyncView
				status={posts.status()}
				errorText={describeError(posts.error())}
				empty={posts.data() !== undefined && rows().length === 0}
				emptyText="No posts yet"
				loadingText="Loading posts…"
				onRetry={refresh}
			>
				<List
					each={rows()}
					testID="posts"
					class="flex-1"
					contentClass="gap-3 p-4"
					estimatedItemSize={74}
					keyExtractor={(post) => String(post.id)}
					refreshing={posts.isFetching()}
					onRefresh={refresh}
				>
					{(post) => (
						<View class={rowClass} onPress={() => open(post().id)} role="button">
							<Text class="text-sm font-semibold text-foreground line-clamp-2">{post().title}</Text>
							<Text class="text-xs text-muted-foreground truncate">{post().body}</Text>
						</View>
					)}
				</List>
			</AsyncView>
		</NavPage>
	);
}
