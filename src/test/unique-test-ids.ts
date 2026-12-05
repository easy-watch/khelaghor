import { randomUUID } from "node:crypto";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";

export function createUniqueTestKhelaghorId(): string {
  const sequence =
    Number.parseInt(randomUUID().replaceAll("-", "").slice(0, 11), 16) + 1;
  return generateKhelaghorId(sequence);
}
