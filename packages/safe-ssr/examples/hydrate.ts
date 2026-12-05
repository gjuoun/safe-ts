import { hydrate } from "@gjuoun/safe-ssr/hydrate";
import { App, jsonPlaceholder } from "./app.tsx";

const API = "https://jsonplaceholder.typicode.com";
hydrate(() => App(jsonPlaceholder(API)), document.body);
