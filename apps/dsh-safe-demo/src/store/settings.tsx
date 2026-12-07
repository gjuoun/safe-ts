import { type Accessor, cleanup, context, setColorScheme, signal } from "nsh";
import type { JSX } from "nsh/jsx-runtime";
import { device } from "../query/device";
import type { DeviceStore } from "../query/device.store";

export type Appearance = "system" | "light" | "dark";

const APPEARANCE = "appearance";
const COUNT = "count";

export interface SettingsStoreOptions {
	/** Injected: the store persists through the device layer, never `Storage` directly. */
	readonly device: DeviceStore;
}

/** Registered, so two copies of this module still agree on identity. */
export const SETTINGS_STORE_TAG = Symbol.for("dsh.SettingsStore");

/** The app's own settings: two signals, their writers, and the follow-other-windows lifecycle. */
export interface SettingsStore {
	readonly _tag: symbol;
	readonly appearance: Accessor<Appearance>;
	readonly count: Accessor<number>;
	setAppearance(next: Appearance): void;
	increment(): void;
	reset(): void;
	/** Reads what the last launch stored, once, and follows other windows from then on. */
	hydrate(): void;
	/** Stops following other windows; the platform hands back its own disposer. */
	release(): void;
}

const isAppearance = (value: string | null): value is Appearance =>
	value === "system" || value === "light" || value === "dark";

export const createSettingsStore = (deps: SettingsStoreOptions): SettingsStore => {
	const keyAppearance = deps.device.scalarKey(APPEARANCE);
	const keyCount = deps.device.scalarKey(COUNT);

	const appearanceValue = signal<Appearance>("system");
	const countValue = signal(0);
	let started = false;
	let stopFollowing: (() => void) | undefined;

	const show = (next: Appearance): void => {
		appearanceValue.set(next);
		setColorScheme(next);
	};

	/** Another window's (or another tab's) write, pulled into this one's signals. */
	const applyChange = (change: { key?: string | null; value?: string | null }): void => {
		const value = change.value ?? null;
		if (change.key === keyAppearance && isAppearance(value)) {
			show(value);
			return;
		}
		if (change.key === keyCount) {
			const parsed = deps.device.parseNumber(value);
			if (parsed !== undefined) countValue.set(parsed);
		}
	};

	const hydrate = (): void => {
		if (started) return;
		started = true;
		void (async () => {
			const [storedAppearance, storedCount] = await Promise.all([
				deps.device.readScalar(APPEARANCE),
				deps.device.readNumber(COUNT),
			]);
			if (isAppearance(storedAppearance)) show(storedAppearance);
			if (storedCount !== undefined) countValue.set(storedCount);
		})();
		stopFollowing = deps.device.onChange(applyChange);
	};

	const release = (): void => {
		stopFollowing?.();
		stopFollowing = undefined;
		started = false;
	};

	return {
		_tag: SETTINGS_STORE_TAG,
		appearance: appearanceValue,
		count: countValue,
		setAppearance(next) {
			show(next);
			deps.device.writeScalar(APPEARANCE, next);
		},
		increment() {
			const next = countValue() + 1;
			countValue.set(next);
			deps.device.writeNumber(COUNT, next);
		},
		reset() {
			countValue.set(0);
			deps.device.writeNumber(COUNT, 0);
		},
		hydrate,
		release,
	};
};

/** The settings a page reads: the factory's product, tag included. */
export type Settings = SettingsStore;

/** One construction at module scope: the provider hydrates it, every page reads it. */
export const settingsStore = createSettingsStore({ device });

const SettingsContext = context<Settings | null>(null);

export function SettingsProvider(props: { children?: JSX.Element }): JSX.Element {
	settingsStore.hydrate();
	cleanup(settingsStore.release);
	return (
		<SettingsContext.Provider value={settingsStore}>{props.children}</SettingsContext.Provider>
	);
}

export function useSettings(): Settings {
	const found = SettingsContext();
	if (found === null) throw new Error("useSettings outside SettingsProvider");
	return found;
}
