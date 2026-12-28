export interface HostAccess {
  granted(): Promise<string[]>;
  request(origins: string[]): Promise<boolean>;
  remove(origins: string[]): Promise<boolean>;
}
