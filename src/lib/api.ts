import { ZodError } from "zod";

import { UnauthorizedError } from "@/lib/auth";
import { AppError } from "@/lib/services/errors";

export function errorResponse(error: unknown): Response {
  if (error instanceof UnauthorizedError) {
    return Response.json(
      { error: "You need to sign in", code: "signInRequired" },
      { status: 401 },
    );
  }
  // Malformed JSON bodies are client errors, not server crashes.
  if (error instanceof SyntaxError) {
    return Response.json(
      { error: "The request body is not valid JSON", code: "invalidInput" },
      { status: 400 },
    );
  }
  if (error instanceof ZodError) {
    return Response.json(
      {
        error: error.issues[0]?.message ?? "Invalid request",
        code: "invalidInput",
        issues: error.issues,
      },
      { status: 422 },
    );
  }
  if (error instanceof AppError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  console.error(error);
  // A malformed id in the URL surfaces as a database type error. Answer 404 so
  // the endpoint never reveals whether a row exists, and never echo internals.
  const detail = error instanceof Error ? error.message : "";
  if (/invalid input syntax for type uuid/i.test(detail)) {
    return Response.json(
      { error: "Not found", code: "contractNotFound" },
      { status: 404 },
    );
  }
  return Response.json(
    { error: "Unexpected error", code: "unexpected" },
    { status: 500 },
  );
}
