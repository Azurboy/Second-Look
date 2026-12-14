import type { Dataset, RecordInput } from "./catalog";
import samples from "./task-samples.json";
export const sample = (id: string) => (samples as Record<string, string>)[id];
