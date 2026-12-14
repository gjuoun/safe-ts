/** Identity for an already-typed value: the typed boundary is the caller's annotation, not a cast here. */
export const cast = <T>(value: T): T => value;
