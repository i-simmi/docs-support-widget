import type { ContentfulStatusCode } from "hono/utils/http-status";

/** An error the client is allowed to see. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, "invalid_request", message);
  }
}

export class UnauthorizedError extends AppError {
  constructor() {
    super(401, "unauthorized", "The admin token is missing or wrong.");
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(limit: number) {
    super(413, "payload_too_large", `The request body is larger than ${limit} bytes.`);
  }
}

export class RateLimitedError extends AppError {
  constructor() {
    super(429, "rate_limited", "Too many questions from this address. Please wait a minute and try again.");
  }
}

export class SpendCapError extends AppError {
  constructor() {
    super(
      429,
      "daily_spend_cap",
      "The daily answer budget is used up. Please try again tomorrow, or talk to a person.",
    );
  }
}

export class UpstreamError extends AppError {
  constructor() {
    super(502, "model_unavailable", "The answer service is not responding. Please try again in a moment.");
  }
}
