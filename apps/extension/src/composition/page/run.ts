export function run(action: Promise<unknown>, failure: string): void {
  void action.catch((cause: unknown) => console.error(failure, cause));
}
