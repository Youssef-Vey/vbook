/** Error with an HTTP status, thrown by the marketplace service. */
export class MarketplaceError extends Error {
  status: number;
  /** Machine-readable code the client maps to a translated message. */
  code: string;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "MarketplaceError";
    this.code = code;
    this.status = status;
  }
}
