export interface TabScripting {
  sendMessage(tabId: number, message: unknown): Promise<unknown>;
  injectFiles(tabId: number, files: string[]): Promise<void>;
}
