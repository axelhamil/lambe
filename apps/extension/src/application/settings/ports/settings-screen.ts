export interface SettingsScreen {
  open(): void;
  onReturn(listener: () => void): void;
}
