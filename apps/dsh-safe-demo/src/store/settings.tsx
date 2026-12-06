import { type Accessor, context, Storage, setColorScheme, signal } from "nsh";
import type { JSX } from "nsh/jsx-runtime";

export type Appearance = "system" | "light" | "dark";

const KEY_APPEARANCE = "dsh-safe-demo:appearance";
const KEY_COUNT = "dsh-safe-demo:count";

export interface Settings {
	appearance: Accessor<Appearance>;
	count: Accessor<number>;
	setAppearance(next: Appearance): void;
	increment(): void;
	reset(): void;
}

const appearanceValue = signal<Appearance>("system");
const countValue = signal(0);
let started = false;

const isAppearance = (value: string | null): value is Appearance =>
	value === "system" || value === "light" || value === "dark";

const asNumber = (value: string | null): number | undefined => {
	if (value === null) return undefined;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : undefined;
};

const persist = (key: string, value: string): void => {
	void Storage.setItem(key, value).catch((error: unknown) => {
		console.warn(`settings: could not store ${key}: ${String(error)}`);
	});
};

const show = (next: Appearance): void => {
	appearanceValue.set(next);
	setColorScheme(next);
};

/** Another window's (or another tab's) write, pulled into this one's signals. */
export const applyChange = (change: { key?: string | null; value?: string | null }): void => {
	const value = change.value ?? null;
	if (change.key === KEY_APPEARANCE && isAppearance(value)) {
		show(value);
		return;
	}
	if (change.key === KEY_COUNT) {
		const parsed = asNumber(value);
		if (parsed !== undefined) countValue.set(parsed);
	}
};

export const settings: Settings = {
	appearance: appearanceValue,
	count: countValue,
	setAppearance(next) {
		show(next);
		persist(KEY_APPEARANCE, next);
	},
	increment() {
		const next = countValue() + 1;
		countValue.set(next);
		persist(KEY_COUNT, String(next));
	},
	reset() {
		countValue.set(0);
		persist(KEY_COUNT, "0");
	},
};

/** Reads what the last launch stored, once, and follows other windows from then on. */
export function hydrate(): void {
	if (started) return;
	started = true;
	void (async () => {
		const [storedAppearance, storedCount] = await Promise.all([
			Storage.getItem(KEY_APPEARANCE),
			Storage.getItem(KEY_COUNT),
		]);
		if (isAppearance(storedAppearance)) show(storedAppearance);
		const restored = asNumber(storedCount);
		if (restored !== undefined) countValue.set(restored);
	})();
	Storage.on("change", applyChange);
}

const SettingsContext = context<Settings | null>(null);

export function SettingsProvider(props: { children?: JSX.Element }): JSX.Element {
	hydrate();
	return <SettingsContext.Provider value={settings}>{props.children}</SettingsContext.Provider>;
}

export function useSettings(): Settings {
	const found = SettingsContext();
	if (found === null) throw new Error("useSettings outside SettingsProvider");
	return found;
}
