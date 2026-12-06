import type { QueryKey } from "./store";

/** The demo's one host (declared in nsh.json `capabilities.network.hosts`). */
const BASE = "https://jsonplaceholder.typicode.com";

export interface Post {
	readonly id: number;
	readonly userId: number;
	readonly title: string;
	readonly body: string;
}

export const POSTS_KEY: QueryKey = ["posts"];
export const POSTS_URL = `${BASE}/posts?_limit=20`;

export const postKey = (id: number): QueryKey => ["post", id];
export const POSTS_ENDPOINT = `${BASE}/posts`;

/** A row's own address: the list carries the body already, so the detail re-reads just one post. */
export const postUrl = (id: number): string => `${BASE}/posts/${id}`;
