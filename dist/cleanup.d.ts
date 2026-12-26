type Restore = () => void;
/** Runs `restore` on exit or signal. Returns a function that unregisters it. */
export declare function registerCleanup(restore: Restore): () => void;
export {};
