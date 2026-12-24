import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { rooms } from "@db/schema";
import { getDb } from "../queries/connection";
import { GameError, createRoomState } from "./engine";
import type { RoomPlayer, RoomState } from "@contracts/game";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode(): string {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export async function createRoomRecord(hostName: string) {
  const db = getDb();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = makeCode();
    const existing = await db.select({ code: rooms.code }).from(rooms).where(eq(rooms.code, code)).limit(1);
    if (existing.length > 0) continue;
    const { room, player } = createRoomState(code, hostName);
    try {
      await db.insert(rooms).values({ code, state: room, version: 1 });
      return { room, player, version: 1 };
    } catch (error) {
      if (attempt === 7) throw error;
    }
  }
  throw new GameError("暂时无法创建房间，请再试一次");
}

export async function withRoom<T>(
  code: string,
  handler: (room: RoomState) => T | Promise<T>,
): Promise<{ data: T; room: RoomState; version: number }> {
  return getDb().transaction(async (tx) => {
    const rows = await tx.select().from(rooms).where(eq(rooms.code, code)).limit(1).for("update");
    const row = rows[0];
    if (!row) throw new GameError("房间不存在或已经关闭");
    const room = row.state;
    const data = await handler(room);
    const version = row.version + 1;
    if (room.players.length === 0) {
      await tx.delete(rooms).where(eq(rooms.code, code));
    } else {
      await tx
        .update(rooms)
        .set({ state: room, version, updatedAt: new Date() })
        .where(eq(rooms.code, code));
    }
    return { data, room, version };
  });
}

export function sessionOf(room: RoomState, player: RoomPlayer) {
  return { code: room.code, playerId: player.id, token: player.token, name: player.name };
}
