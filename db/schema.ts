import type { RoomState } from "@contracts/game";
import { int, json, mysqlTable, timestamp, varchar } from "drizzle-orm/mysql-core";

export const rooms = mysqlTable("werewolf_rooms", {
  code: varchar("code", { length: 6 }).primaryKey(),
  state: json("state").$type<RoomState>().notNull(),
  version: int("version").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
