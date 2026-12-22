export interface NoteAction {
  label: string;
  run(): void;
}

export interface NoteContent {
  role: "alert" | "status";
  message: string;
  actions: NoteAction[];
  brief: boolean;
}
