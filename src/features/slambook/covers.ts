export const covers = {
  woodland: { label: "Woodland friends", symbol: "🍄" },
  starlight: { label: "Starlight", symbol: "🌙" },
  garden: { label: "Flower garden", symbol: "🌼" },
} as const;

export type Cover = keyof typeof covers;

export function readCovers(actorId: string): Record<string, Cover> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(`slambook-covers:${actorId}`) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(Object.entries(saved).filter(([, value]) =>
      typeof value === "string" && Object.hasOwn(covers, value)));
  } catch {
    return {};
  }
}
