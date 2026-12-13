let fn: (() => string) | null = null;
export const setSnapshotFn = (f: (() => string) | null) => { fn = f; };
export const take3DSnapshot = () => (fn ? fn() : null);
