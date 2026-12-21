export function createBidReference(): string {
  return `TS-${crypto.randomUUID()}`;
}
