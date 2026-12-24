import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, publicQuery } from "./middleware";
import { createRoomRecord, sessionOf, withRoom } from "./game/store";
import {
  GameError,
  acknowledgeRole,
  authenticate,
  backToLobby,
  castVote,
  joinRoom,
  leaveRoom,
  performNightAction,
  projectRoom,
  rematch,
  removePlayer,
  renamePlayer,
  resetRoom,
  setDeck,
  setDiscussionSeconds,
  setReady,
  startGame,
  startVoting,
  touchPlayer,
} from "./game/engine";

const roleSchema = z.enum([
  "werewolf",
  "minion",
  "mason",
  "seer",
  "robber",
  "troublemaker",
  "drunk",
  "insomniac",
  "villager",
  "hunter",
  "tanner",
]);
const nameSchema = z.string().trim().min(1, "请输入昵称").max(12, "昵称最多 12 个字符");
const codeSchema = z.string().trim().toUpperCase().regex(/^[A-Z2-9]{6}$/, "请输入 6 位房间码");
const sessionSchema = z.object({
  code: codeSchema,
  playerId: z.string().uuid(),
  token: z.string().uuid(),
});
const nightActionSchema = z.enum([
  "confirm",
  "loneWolf",
  "seerPlayer",
  "seerCenter",
  "robber",
  "troublemaker",
  "drunk",
]);

async function run<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof GameError) {
      throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
    }
    throw error;
  }
}

function roomAndPlayer(room: Parameters<typeof authenticate>[0], input: z.infer<typeof sessionSchema>) {
  return authenticate(room, input.playerId, input.token);
}

export const roomRouter = createRouter({
  create: publicQuery.input(z.object({ name: nameSchema })).mutation(({ input }) =>
    run(async () => {
      const { room, player, version } = await createRoomRecord(input.name);
      return { session: sessionOf(room, player), view: projectRoom(room, player, version) };
    }),
  ),

  join: publicQuery.input(z.object({ code: codeSchema, name: nameSchema })).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => joinRoom(state, input.name));
      return { session: sessionOf(room, player), view: projectRoom(room, player, version) };
    }),
  ),

  sync: publicQuery.input(sessionSchema).query(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        touchPlayer(state, player);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  rename: publicQuery.input(sessionSchema.extend({ name: nameSchema })).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        renamePlayer(state, player, input.name);
        return player;
      });
      return { session: sessionOf(room, player), view: projectRoom(room, player, version) };
    }),
  ),

  ready: publicQuery.input(sessionSchema.extend({ ready: z.boolean() })).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        setReady(state, player, input.ready);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  settings: publicQuery
    .input(sessionSchema.extend({ discussionSeconds: z.number().int() }))
    .mutation(({ input }) =>
      run(async () => {
        const { data: player, room, version } = await withRoom(input.code, (state) => {
          const player = roomAndPlayer(state, input);
          setDiscussionSeconds(state, player, input.discussionSeconds);
          return player;
        });
        return projectRoom(room, player, version);
      }),
    ),

  deck: publicQuery.input(sessionSchema.extend({ deck: z.array(roleSchema).min(6).max(13) })).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        setDeck(state, player, input.deck);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  kick: publicQuery.input(sessionSchema.extend({ targetId: z.string().uuid() })).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        removePlayer(state, player, input.targetId);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  start: publicQuery.input(sessionSchema).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        startGame(state, player);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  acknowledge: publicQuery.input(sessionSchema).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        acknowledgeRole(state, player);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  night: publicQuery
    .input(
      sessionSchema.extend({
        action: nightActionSchema,
        targetIds: z.array(z.string().uuid()).max(2).default([]),
        centerIndices: z.array(z.number().int().min(0).max(2)).max(2).default([]),
      }),
    )
    .mutation(({ input }) =>
      run(async () => {
        const { data: player, room, version } = await withRoom(input.code, (state) => {
          const player = roomAndPlayer(state, input);
          performNightAction(state, player, input.action, input.targetIds, input.centerIndices);
          return player;
        });
        return projectRoom(room, player, version);
      }),
    ),

  startVote: publicQuery.input(sessionSchema).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        startVoting(state, player);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  vote: publicQuery.input(sessionSchema.extend({ targetId: z.string().uuid() })).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        castVote(state, player, input.targetId);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  reset: publicQuery.input(sessionSchema).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        resetRoom(state, player);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  rematch: publicQuery.input(sessionSchema).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        rematch(state, player);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  lobby: publicQuery.input(sessionSchema).mutation(({ input }) =>
    run(async () => {
      const { data: player, room, version } = await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        backToLobby(state, player);
        return player;
      });
      return projectRoom(room, player, version);
    }),
  ),

  leave: publicQuery.input(sessionSchema).mutation(({ input }) =>
    run(async () => {
      await withRoom(input.code, (state) => {
        const player = roomAndPlayer(state, input);
        leaveRoom(state, player);
      });
      return { ok: true };
    }),
  ),
});
