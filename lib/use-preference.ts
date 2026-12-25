import { useSyncExternalStore } from "react";

import { type Preference, type PreferenceName, readPreference, subscribePreferences } from "./preferences";

/**
 * A preference (lib/preferences.ts) in a client component. Null on the server and while hydrating: style the first
 * paint from <html>'s attribute in CSS instead.
 */
export function usePreference<N extends PreferenceName>(name: N): Preference<N> | null {
  return useSyncExternalStore(
    subscribePreferences,
    () => readPreference(name),
    () => null,
  );
}
