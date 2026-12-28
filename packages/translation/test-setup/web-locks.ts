const turns = new Map<string, Promise<unknown>>();

Object.defineProperty(navigator, "locks", {
  configurable: true,
  value: {
    request: (name: string, work: () => Promise<unknown>) => {
      const turn = (turns.get(name) ?? Promise.resolve()).then(work);

      turns.set(
        name,
        turn.catch(() => undefined),
      );

      return turn;
    },
  },
});
