/** Contextual forms opt in; legacy ActionState continues to serve older forms. */
export type ContextMutationState<T> =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> }
  | { status: "success"; result: T };

export type ContextAction<T> = (
  state: ContextMutationState<T>,
  form: FormData,
) => Promise<ContextMutationState<T>>;
