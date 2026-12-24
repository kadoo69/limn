import "server-only";

import { z } from "zod";
import { nameProblem, roomProblem, tidy } from "@/lib/citadel/rooms";
import type { JoinCitadel, Lamp, Lamps, MakeCitadel, PutLamps, PutRoom, Room, Rooms } from "@/lib/citadel/types";
import { BookIdSchema, MAX_NODES_PER_BOOK } from "../validate";

/** More than one person can put in a citadel, and little enough to read without a thought. */
export const MAX_BODY_BYTES = 128 * 1024;
/** Text is tidied before it is measured, so this only stops a flood of spaces. */
const MAX_RAW_CHARS = 2_000;
/** The end of the century. A lamp belongs to its reader, so a clock that runs wrong hurts nobody else. */
const MAX_MOMENT = 4_102_444_800_000;

const NodeIdSchema = z.string().min(1).max(120);

// The page and the server measure a room with the same function, so what the browser kept is not refused here.
const RoomSchema = z
  .object({ object: z.string().max(64), words: z.string().max(MAX_RAW_CHARS).transform(tidy) })
  .superRefine((room, ctx) => {
    const problem = roomProblem(room);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  }) satisfies z.ZodType<Room>;

const LampSchema = z.object({
  gap: z.union([z.literal(1), z.literal(3), z.literal(7), z.literal(21)]),
  due: z.number().int().min(0).max(MAX_MOMENT),
  glow: z.enum(["bright", "dim", "out"]),
}) satisfies z.ZodType<Lamp>;

const fewEnough = (record: object) => Object.keys(record).length <= MAX_NODES_PER_BOOK;
const RoomsSchema = z.record(NodeIdSchema, RoomSchema).refine(fewEnough, "Too many rooms.") satisfies z.ZodType<Rooms>;
const LampsSchema = z.record(NodeIdSchema, LampSchema).refine(fewEnough, "Too many lamps.") satisfies z.ZodType<Lamps>;

export const MakeCitadelSchema = z.object({ bookId: BookIdSchema }) satisfies z.ZodType<MakeCitadel>;

export const JoinCitadelSchema = z.object({
  bookId: BookIdSchema,
  name: z.string().max(MAX_RAW_CHARS).transform(tidy).superRefine((name, ctx) => {
    const problem = nameProblem(name);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  }),
  rooms: RoomsSchema,
  lamps: LampsSchema,
}) satisfies z.ZodType<JoinCitadel>;

export const PutRoomSchema = z.object({ nodeId: NodeIdSchema, room: RoomSchema }) satisfies z.ZodType<PutRoom>;
export const PutLampsSchema = z.object({ lamps: LampsSchema }) satisfies z.ZodType<PutLamps>;
