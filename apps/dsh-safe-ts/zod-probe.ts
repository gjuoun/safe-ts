import { z } from "zod";

export const Todo = z.object({
	id: z.number(),
	title: z.string().min(1),
	completed: z.boolean(),
});

export const parseTodos = (input: unknown): number => Todo.array().parse(input).length;

export const safeParseOk = (input: unknown): boolean => Todo.safeParse(input).success;
