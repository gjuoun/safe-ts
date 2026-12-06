import { Errors } from "@gjuoun/safe-ts";

export const HttpError = Errors.define({
	OBJECT_NOT_FOUND: (args: { id: string }) => ({
		status: 404 as const,
		message: `no board ${args.id}`,
		id: args.id,
	}),
	ROUTE_NOT_FOUND: (args: { path: string }) => ({
		status: 404 as const,
		message: `no route matches ${args.path}`,
		path: args.path,
	}),
	PRECONDITION_FAILED: (args: { id: string; ifMatch: string }) => ({
		status: 409 as const,
		message: `board ${args.id} moved on: if-match was ${args.ifMatch}`,
		id: args.id,
		ifMatch: args.ifMatch,
	}),
	PRECONDITION_REQUIRED: (args: { id: string }) => ({
		status: 428 as const,
		message: `board ${args.id} needs an if-match version`,
		id: args.id,
	}),
	INTERNAL_ERROR: (args: { cause: string }) => ({
		status: 500 as const,
		message: "An unexpected error occurred",
		cause: args.cause,
	}),
});

export type ObjectNotFound = ReturnType<typeof HttpError.OBJECT_NOT_FOUND>;
export type PreconditionFailed = ReturnType<typeof HttpError.PRECONDITION_FAILED>;
export type PreconditionRequired = ReturnType<typeof HttpError.PRECONDITION_REQUIRED>;
