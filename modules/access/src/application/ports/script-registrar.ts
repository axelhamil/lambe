import type { Registration } from "../../domain/registrations/registrations";

export interface ScriptRegistrar {
  registered(): Promise<Registration[]>;
  register(registrations: Registration[]): Promise<void>;
  update(registrations: Registration[]): Promise<void>;
  unregister(ids: string[]): Promise<void>;
}
