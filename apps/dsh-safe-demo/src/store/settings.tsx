import { type Accessor, cleanup, context, setColorScheme, signal } from "nsh";
import type { JSX } from "nsh/jsx-runtime";
import { device } from "../query/device";

export type Appearance = "system" | "light" | "dark";

const APPEARANCE = "appearance";
const COUNT = "count";
const KEY_APPEARANCE = device.scalarKey(APPEARANCE);
const KEY_COUNT = device.scalarKey(COUNT);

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
		const parsed = device.parseNumber(value);
		if (parsed !== undefined) countValue.set(parsed);
	}
};

export const settings: Settings = {
	appearance: appearanceValue,
	count: countValue,
	setAppearance(next) {
		show(next);
		device.writeScalar(APPEARANCE, next);
	},
	increment() {
		const next = countValue() + 1;
		countValue.set(next);
		device.writeNumber(COUNT, next);
	},
	reset() {
		countValue.set(0);
		device.writeNumber(COUNT, 0);
	},
};

/** Reads what the last launch stored, once, and follows other windows from then on. */
export function hydrate(): void {
	if (started) return;
	started = true;
	void (async () => {
		const [storedAppearance, storedCount] = await Promise.all([
			device.readScalar(APPEARANCE),
			device.readNumber(COUNT),
		]);
		if (isAppearance(storedAppearance)) show(storedAppearance);
		if (storedCount !== undefined) countValue.set(storedCount);
	})();
	stopFollowing = device.onChange(applyChange);
}

let stopFollowing: (() => void) | undefined;

/** Stops following other windows; the store hands back the platform's own disposer. */
const release = (): void => {
	stopFollowing?.();
	stopFollowing = undefined;
	started = false;
};

const SettingsContext = context<Settings | null>(null);

export function SettingsProvider(props: { children?: JSX.Element }): JSX.Element {
	hydrate();
	cleanup(release);
	return <SettingsContext.Provider value={settings}>{props.children}</SettingsContext.Provider>;
}

export function useSettings(): Settings {
	const found = SettingsContext();
	if (found === null) throw new Error("useSettings outside SettingsProvider");
	return found;
}
