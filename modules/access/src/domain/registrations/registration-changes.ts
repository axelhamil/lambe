import type { Registration } from "./registrations";

export interface RegistrationChanges {
  added: Registration[];
  changed: Registration[];
  stale: string[];
}

const sameList = (left: string[], right: string[]): boolean =>
  left.length === right.length && left.every((entry) => right.includes(entry));

function sameRegistration(left: Registration, right: Registration): boolean {
  return (
    sameList(left.js, right.js) &&
    sameList(left.css, right.css) &&
    sameList(left.matches, right.matches) &&
    sameList(left.excludeMatches, right.excludeMatches) &&
    left.world === right.world &&
    left.runAt === right.runAt &&
    left.allFrames === right.allFrames &&
    left.persistAcrossSessions === right.persistAcrossSessions
  );
}

export function registrationChanges(
  registered: Registration[],
  desired: Registration[],
): RegistrationChanges {
  const current = new Map(registered.map((registration) => [registration.id, registration]));
  const kept = new Set(desired.map((registration) => registration.id));

  return {
    added: desired.filter((registration) => !current.has(registration.id)),
    changed: desired.filter((registration) => {
      const existing = current.get(registration.id);

      return existing !== undefined && !sameRegistration(existing, registration);
    }),
    stale: registered.map((registration) => registration.id).filter((id) => !kept.has(id)),
  };
}
