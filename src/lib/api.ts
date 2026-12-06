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
  // Never echo internal error messages (database, SDK, filesystem) back to the
  // client: they leak implementation details and schema names.
  return Response.json(
    { error: "Unexpected error", code: "unexpected" },
    { status: 500 },
  );
}
