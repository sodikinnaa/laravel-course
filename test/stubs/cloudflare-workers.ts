// Minimal stand-in for `cloudflare:workers` so the Worker module can be imported under Node.
export class DurableObject {
  constructor(
    public ctx: unknown,
    public env: unknown,
  ) {}
}
