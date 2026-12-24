import { randomInt, randomUUID } from "node:crypto";
import {
  CENTER_CARD_COUNT,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NIGHT_ORDER,
  ROLE_DEFINITIONS,
  ROLE_MAP,
  recommendedDeck,
  roleCounts,
  type ClientKnowledge,
  type GameResult,
  type NightKnowledge,
  type NightRole,
  type Phase,
  type PublicPlayer,
  type RoleId,
  type RoomPlayer,
  type RoomState,
  type RoomView,
  type SessionCredentials,
} from "@contracts/game";

export class GameError extends Error {}

const fail = (message: string): never => {
  throw new GameError(message);
};

const makePlayer = (name: string, seat: number, isHost: boolean): RoomPlayer => ({
  id: randomUUID(),
  token: randomUUID(),
  name: name.trim(),
  seat,
  isHost,
  ready: isHost,
  lastSeen: Date.now(),
  hasViewedRole: false,
  roleHistory: [],
  nightDone: false,
});

export function credentialsFor(room: RoomState, player: RoomPlayer): SessionCredentials {
  return { code: room.code, playerId: player.id, token: player.token, name: player.name };
}

export function createRoomState(code: string, hostName: string) {
  const host = makePlayer(hostName, 1, true);
  const room: RoomState = {
    code,
    phase: "lobby",
    round: 0,
    players: [host],
    deck: recommendedDeck(MIN_PLAYERS),
    discussionSeconds: 300,
    centerOriginal: [],
    centerCurrent: [],
    nightOrder: [],
    nightIndex: -1,
    nightReady: [],
    knowledge: {},
    nightEvents: [],
    createdAt: Date.now(),
  };
  return { room, player: host };
}

export function authenticate(room: RoomState, playerId: string, token: string): RoomPlayer {
  const player = room.players.find((item) => item.id === playerId);
  if (!player) throw new GameError("座位凭证已失效，请重新加入房间");
  if (player.token !== token) throw new GameError("座位凭证已失效，请重新加入房间");
  return player;
}

export function joinRoom(room: RoomState, name: string): RoomPlayer {
  if (room.phase !== "lobby") fail("这一局已经开始，请等下一局再加入");
  if (room.players.length >= MAX_PLAYERS) fail("房间已满，最多支持 10 人");
  const cleanName = name.trim();
  if (room.players.some((player) => player.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) {
    fail("这个昵称已被使用，请换一个");
  }
  const usedSeats = new Set(room.players.map((player) => player.seat));
  let seat = 1;
  while (usedSeats.has(seat)) seat += 1;
  const player = makePlayer(cleanName, seat, false);
  room.players.push(player);
  room.players.sort((a, b) => a.seat - b.seat);
  room.deck = recommendedDeck(room.players.length);
  return player;
}

export function renamePlayer(room: RoomState, player: RoomPlayer, name: string) {
  if (room.phase !== "lobby") fail("开局后不能修改昵称");
  const cleanName = name.trim();
  if (!cleanName) fail("请输入昵称");
  if (cleanName.length > 12) fail("昵称最多 12 个字符");
  const duplicate = room.players.some((item) =>
    item.id !== player.id && item.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase(),
  );
  if (duplicate) fail("这个昵称已被使用，请换一个");
  player.name = cleanName;
}

export function touchPlayer(room: RoomState, player: RoomPlayer) {
  const now = Date.now();
  player.lastSeen = now;
  if (room.phase === "night") advanceNight(room, now);
  if (room.phase === "discussion" && room.discussionEndsAt && now >= room.discussionEndsAt) {
    beginVoting(room);
  }
}

export function setReady(room: RoomState, player: RoomPlayer, ready: boolean) {
  if (room.phase !== "lobby") fail("当前阶段不能更改准备状态");
  player.ready = player.isHost ? true : ready;
}

export function setDiscussionSeconds(room: RoomState, player: RoomPlayer, seconds: number) {
  requireHost(room, player);
  if (room.phase !== "lobby") fail("开局后不能修改讨论时长");
  if (![180, 300, 480].includes(seconds)) fail("请选择 3、5 或 8 分钟");
  room.discussionSeconds = seconds;
}

export function setDeck(room: RoomState, player: RoomPlayer, deck: RoleId[]) {
  requireHost(room, player);
  if (room.phase !== "lobby") fail("开局后不能修改牌组");
  validateDeck(room, deck);
  room.deck = [...deck];
}

function validateDeck(room: RoomState, deck: RoleId[]) {
  const expectedCount = Math.max(MIN_PLAYERS, room.players.length) + CENTER_CARD_COUNT;
  if (deck.length !== expectedCount) {
    fail(`需要 ${expectedCount} 张牌：玩家人数加三张中央牌`);
  }
  const counts = roleCounts(deck);
  if (counts.werewolf !== 2) fail("牌组必须包含两张狼人牌");
  if (counts.mason !== 0 && counts.mason !== 2) fail("守夜人需要成对加入");
  for (const role of ROLE_DEFINITIONS) {
    if (counts[role.id] > role.max) fail(`${role.name}最多加入 ${role.max} 张`);
  }
}

export function removePlayer(room: RoomState, host: RoomPlayer, targetId: string) {
  requireHost(room, host);
  if (room.phase !== "lobby") fail("游戏中不能移除玩家");
  if (host.id === targetId) fail("房主不能移除自己");
  const index = room.players.findIndex((player) => player.id === targetId);
  if (index < 0) fail("玩家不在房间中");
  room.players.splice(index, 1);
  room.deck = recommendedDeck(room.players.length);
}

export function leaveRoom(room: RoomState, player: RoomPlayer) {
  if (room.phase !== "lobby" && room.phase !== "results") {
    fail("对局进行中不能直接退出座位；关闭页面后可凭原设备重新进入");
  }
  room.players = room.players.filter((item) => item.id !== player.id);
  if (room.players.length > 0 && !room.players.some((item) => item.isHost)) {
    room.players[0].isHost = true;
    room.players[0].ready = true;
  }
  room.players.forEach((item) => {
    if (!item.isHost) item.ready = false;
  });
  room.phase = "lobby";
  clearRound(room);
  room.deck = recommendedDeck(room.players.length);
}

function requireHost(room: RoomState, player: RoomPlayer) {
  const currentHost = room.players.find((item) => item.isHost);
  if (!player.isHost || currentHost?.id !== player.id) fail("只有房主可以执行这个操作");
}

function clearRound(room: RoomState) {
  room.centerOriginal = [];
  room.centerCurrent = [];
  room.nightOrder = [];
  room.nightIndex = -1;
  room.nightReady = [];
  room.nightStageStartedAt = undefined;
  room.knowledge = {};
  room.nightEvents = [];
  room.discussionEndsAt = undefined;
  room.result = undefined;
  room.players.forEach((player) => {
    player.hasViewedRole = false;
    player.originalRole = undefined;
    player.currentRole = undefined;
    player.nightDone = false;
    player.voteFor = undefined;
  });
}

function shuffled<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

const DEAL_CANDIDATE_COUNT = 256;
const ROLE_HISTORY_LIMIT = 12;

function repetitionScore(cards: RoleId[], players: RoomPlayer[]) {
  return players.reduce((total, player, playerIndex) => {
    const role = cards[playerIndex];
    const history = player.roleHistory ?? [];
    history.forEach((previousRole, index) => {
      if (previousRole !== role) return;
      const roundsAgo = history.length - index;
      if (roundsAgo === 1) total.immediate += 1;
      else total.recent += Math.max(1, 64 / 2 ** (roundsAgo - 2));
    });
    return total;
  }, { immediate: 0, recent: 0 });
}

function chooseRoundCards(room: RoomState): RoleId[] {
  let best = shuffled(room.deck);
  let bestImmediateRepeats = Number.POSITIVE_INFINITY;
  let totalWeight = 0;

  for (let attempt = 0; attempt < DEAL_CANDIDATE_COUNT; attempt += 1) {
    const candidate = attempt === 0 ? best : shuffled(room.deck);
    const score = repetitionScore(candidate, room.players);
    // 近期身份只影响抽取权重，不锁死最优解，避免固定在少量组合里循环。
    const weight = Math.max(1, 256 - Math.min(255, score.recent));
    if (score.immediate < bestImmediateRepeats) {
      best = candidate;
      bestImmediateRepeats = score.immediate;
      totalWeight = weight;
    } else if (score.immediate === bestImmediateRepeats) {
      totalWeight += weight;
      if (randomInt(totalWeight) < weight) best = candidate;
    }
  }
  return best;
}

export function startGame(room: RoomState, player: RoomPlayer) {
  requireHost(room, player);
  if (room.phase !== "lobby") fail("当前阶段不能开始游戏");
  if (room.players.length < MIN_PLAYERS || room.players.length > MAX_PLAYERS) {
    fail("需要 3–10 名玩家才能开局");
  }
  if (room.players.some((item) => !item.ready)) fail("还有玩家没有准备");
  validateDeck(room, room.deck);
  dealRound(room);
}

function dealRound(room: RoomState) {
  const cards = chooseRoundCards(room);
  room.round += 1;
  room.phase = "reveal";
  room.result = undefined;
  room.knowledge = {};
  room.nightEvents = [];
  room.nightReady = [];
  room.nightIndex = -1;
  room.nightStageStartedAt = undefined;
  room.discussionEndsAt = undefined;
  room.players.forEach((player, index) => {
    player.originalRole = cards[index];
    player.currentRole = cards[index];
    player.roleHistory = [...(player.roleHistory ?? []), cards[index]!].slice(-ROLE_HISTORY_LIMIT);
    player.hasViewedRole = false;
    player.nightDone = false;
    player.voteFor = undefined;
  });
  room.centerOriginal = cards.slice(room.players.length, room.players.length + CENTER_CARD_COUNT);
  room.centerCurrent = [...room.centerOriginal];
  // 主持顺序由本局牌组决定，而非玩家抽到的身份；中央牌角色也必须照常主持。
  room.nightOrder = NIGHT_ORDER.filter((role) => room.deck.includes(role));
}

export function rematch(room: RoomState, player: RoomPlayer) {
  requireHost(room, player);
  if (room.phase !== "results") fail("本局尚未结束");
  if (room.players.length < MIN_PLAYERS) fail("至少需要三名玩家");
  validateDeck(room, room.deck);
  dealRound(room);
}

function resetToLobby(room: RoomState) {
  room.phase = "lobby";
  clearRound(room);
  room.players.forEach((item) => {
    item.ready = item.isHost;
  });
}

export function resetRoom(room: RoomState, player: RoomPlayer) {
  requireHost(room, player);
  resetToLobby(room);
}

export function backToLobby(room: RoomState, player: RoomPlayer) {
  requireHost(room, player);
  if (room.phase !== "results") fail("当前不能返回房间");
  resetToLobby(room);
}

export function acknowledgeRole(room: RoomState, player: RoomPlayer) {
  if (room.phase !== "reveal") fail("当前不是确认身份阶段");
  player.hasViewedRole = true;
  if (room.players.every((item) => item.hasViewedRole)) {
    room.phase = "night";
    room.nightIndex = 0;
    room.nightReady = [];
    room.nightStageStartedAt = Date.now();
    advanceNight(room);
  }
}

function currentRole(room: RoomState): NightRole | undefined {
  return room.phase === "night" ? room.nightOrder[room.nightIndex] : undefined;
}

function activePlayers(room: RoomState): RoomPlayer[] {
  const role = currentRole(room);
  return role ? room.players.filter((player) => player.originalRole === role) : [];
}

function knowledgeFor(room: RoomState, playerId: string): NightKnowledge {
  room.knowledge[playerId] ??= {};
  return room.knowledge[playerId];
}

function capturePassiveKnowledge(room: RoomState, player: RoomPlayer) {
  const knowledge = knowledgeFor(room, player.id);
  if (player.originalRole === "werewolf") {
    knowledge.knownPlayerIds = room.players
      .filter((item) => item.originalRole === "werewolf" && item.id !== player.id)
      .map((item) => item.id);
  } else if (player.originalRole === "minion") {
    knowledge.knownPlayerIds = room.players
      .filter((item) => item.originalRole === "werewolf")
      .map((item) => item.id);
    if (knowledge.knownPlayerIds.length === 0) {
      knowledge.note = "场上没有狼人。你需要存活，并让至少一名其他玩家被处决。";
    }
  } else if (player.originalRole === "mason") {
    knowledge.knownPlayerIds = room.players
      .filter((item) => item.originalRole === "mason" && item.id !== player.id)
      .map((item) => item.id);
  }
}

export type NightActionType =
  | "confirm"
  | "loneWolf"
  | "seerPlayer"
  | "seerCenter"
  | "robber"
  | "troublemaker"
  | "drunk";

export function performNightAction(
  room: RoomState,
  player: RoomPlayer,
  action: NightActionType,
  targetIds: string[] = [],
  centerIndices: number[] = [],
) {
  if (room.phase !== "night") fail("当前不是夜晚行动阶段");
  const stage = currentRole(room);
  if (!stage || player.originalRole !== stage) throw new GameError("还没轮到你行动");
  if (room.nightReady.includes(player.id)) fail("你本阶段的行动已经完成");
  const knowledge = knowledgeFor(room, player.id);
  const otherTargets = targetIds.map((id) => {
    const target = room.players.find((item) => item.id === id);
    if (!target) throw new GameError("目标玩家不存在");
    return target;
  });

  if (action === "confirm") {
    if (["seer", "drunk"].includes(stage)) fail("这个角色必须完成夜晚行动");
    capturePassiveKnowledge(room, player);
    if (stage === "insomniac") {
      knowledge.finalRole = player.currentRole;
    } else if (stage === "robber" || stage === "troublemaker") {
      room.nightEvents.push(`${player.name}（${ROLE_MAP[stage].name}）选择不交换身份`);
    }
  } else if (action === "loneWolf") {
    if (stage !== "werewolf") fail("当前不能查看中央牌");
    const wolfCount = room.players.filter((item) => item.originalRole === "werewolf").length;
    if (wolfCount !== 1) fail("只有场上唯一的狼人可以查看中央牌");
    const center = validateCenterIndices(centerIndices, 1)[0]!;
    capturePassiveKnowledge(room, player);
    knowledge.viewedCenter = [{ index: center, role: room.centerCurrent[center]! }];
    room.nightEvents.push(`${player.name}（孤狼）查看了中央 ${center + 1} 号位`);
  } else if (action === "seerPlayer") {
    if (stage !== "seer" || targetIds.length !== 1 || targetIds[0] === player.id) {
      fail("预言家需要选择一名其他玩家");
    }
    knowledge.viewedPlayerId = targetIds[0];
    knowledge.viewedRole = otherTargets[0]!.currentRole!;
    room.nightEvents.push(`${player.name}（预言家）验到 ${otherTargets[0]!.name} 当时是${ROLE_MAP[knowledge.viewedRole].name}`);
  } else if (action === "seerCenter") {
    if (stage !== "seer") fail("当前不能查看中央牌");
    const indices = validateCenterIndices(centerIndices, 2);
    knowledge.viewedCenter = indices.map((index) => ({ index, role: room.centerCurrent[index]! }));
    room.nightEvents.push(
      `${player.name}（预言家）验到中央 ${indices.map((index) => `${index + 1} 号位是${ROLE_MAP[room.centerCurrent[index]!].name}`).join("、")}`,
    );
  } else if (action === "robber") {
    if (stage !== "robber" || targetIds.length !== 1 || targetIds[0] === player.id) {
      fail("强盗需要选择一名其他玩家");
    }
    const target = otherTargets[0]!;
    [player.currentRole, target.currentRole] = [target.currentRole, player.currentRole];
    knowledge.finalRole = player.currentRole;
    knowledge.viewedPlayerId = target.id;
    room.nightEvents.push(`${player.name}（强盗）与 ${target.name} 交换了身份`);
  } else if (action === "troublemaker") {
    if (
      stage !== "troublemaker" ||
      targetIds.length !== 2 ||
      new Set(targetIds).size !== 2 ||
      targetIds.includes(player.id)
    ) {
      fail("捣蛋鬼需要选择两名不同的其他玩家");
    }
    const first = otherTargets[0]!;
    const second = otherTargets[1]!;
    [first.currentRole, second.currentRole] = [second.currentRole, first.currentRole];
    room.nightEvents.push(`${player.name}（捣蛋鬼）交换了 ${first.name} 与 ${second.name} 的身份`);
  } else if (action === "drunk") {
    if (stage !== "drunk") fail("当前不能与中央牌交换");
    const center = validateCenterIndices(centerIndices, 1)[0]!;
    [player.currentRole, room.centerCurrent[center]] = [room.centerCurrent[center]!, player.currentRole!];
    room.nightEvents.push(`${player.name}（酒鬼）与中央 ${center + 1} 号位交换了身份`);
  } else {
    fail("未知的夜晚行动");
  }

  room.nightReady.push(player.id);
  player.nightDone = true;
  advanceNight(room);
}

function validateCenterIndices(indices: number[], count: number): number[] {
  if (
    indices.length !== count ||
    new Set(indices).size !== count ||
    indices.some((index) => !Number.isInteger(index) || index < 0 || index >= CENTER_CARD_COUNT)
  ) {
    fail(`请选择 ${count} 张不同的中央牌`);
  }
  return indices;
}

// 所有角色统一为 5 秒换段倒计时、完整主持和少量操作余量。
export const NIGHT_STAGE_MIN_MS: Record<NightRole, number> = {
  werewolf: 20_000,
  minion: 17_000,
  mason: 17_000,
  seer: 17_000,
  robber: 20_000,
  troublemaker: 20_000,
  drunk: 17_000,
  insomniac: 17_000,
};

function advanceNight(room: RoomState, now = Date.now()) {
  let stage = currentRole(room);
  while (stage) {
    const active = activePlayers(room);
    const actorsFinished = active.every((player) => room.nightReady.includes(player.id));
    if (!actorsFinished) return;

    room.nightStageStartedAt ??= now;
    // 有无该角色都遵循相同最短时长；有人行动时，未完成操作不会到点强跳。
    if (now - room.nightStageStartedAt < NIGHT_STAGE_MIN_MS[stage]) return;

    room.nightIndex += 1;
    room.nightReady = [];
    room.nightStageStartedAt = now;
    room.players.forEach((player) => {
      player.nightDone = false;
    });
    stage = currentRole(room);
  }
  room.phase = "discussion";
  room.nightStageStartedAt = undefined;
  room.discussionEndsAt = now + room.discussionSeconds * 1000;
}

export function beginVoting(room: RoomState) {
  if (room.phase !== "discussion") return;
  room.phase = "voting";
  room.discussionEndsAt = undefined;
  room.players.forEach((player) => {
    player.voteFor = undefined;
  });
}

export function startVoting(room: RoomState, player: RoomPlayer) {
  requireHost(room, player);
  if (room.phase !== "discussion") fail("当前不能发起投票");
  beginVoting(room);
}

export function castVote(room: RoomState, player: RoomPlayer, targetId: string) {
  if (room.phase !== "voting") fail("当前不是投票阶段");
  if (player.voteFor) fail("你的票已经提交，不能更改");
  if (targetId === player.id) fail("不能投票给自己");
  const target = room.players.find((item) => item.id === targetId);
  if (!target) fail("投票目标不存在");
  player.voteFor = targetId;
  if (room.players.every((item) => item.voteFor)) settleGame(room);
}

function settleGame(room: RoomState) {
  const voteCounts: Record<string, number> = {};
  room.players.forEach((player) => {
    voteCounts[player.id] = 0;
  });
  room.players.forEach((player) => {
    if (player.voteFor) voteCounts[player.voteFor] += 1;
  });
  const highest = Math.max(...Object.values(voteCounts));
  const dead = new Set<string>();
  if (highest > 1) {
    Object.entries(voteCounts).forEach(([id, count]) => {
      if (count === highest) dead.add(id);
    });
  }

  room.players
    .filter((player) => player.currentRole === "hunter" && dead.has(player.id))
    .forEach((hunter) => {
      if (hunter.voteFor) dead.add(hunter.voteFor);
    });

  const deadIds = [...dead];
  const wolves = room.players.filter((player) => player.currentRole === "werewolf");
  const werewolfDead = room.players.some(
    (player) => player.currentRole === "werewolf" && dead.has(player.id),
  );
  const tannerDead = room.players.some(
    (player) => player.currentRole === "tanner" && dead.has(player.id),
  );
  const villageWins = werewolfDead || (wolves.length === 0 && dead.size === 0);
  const werewolfTeamWins = wolves.length > 0 && !werewolfDead && !tannerDead;
  const winnerIds = room.players
    .filter((player) => {
      if (player.currentRole === "tanner") return tannerDead;
      if (player.currentRole === "minion") {
        if (wolves.length > 0) return werewolfTeamWins;
        const anotherPlayerDied = deadIds.some((id) => {
          const other = room.players.find((item) => item.id === id);
          return other && other.currentRole !== "minion";
        });
        return !tannerDead && !dead.has(player.id) && anotherPlayerDied;
      }
      if (player.currentRole === "werewolf") return werewolfTeamWins;
      return villageWins;
    })
    .map((player) => player.id);

  let headline = "无人获胜";
  if (tannerDead && villageWins) headline = "皮匠与村庄阵营获胜";
  else if (tannerDead) headline = "皮匠独自获胜";
  else if (villageWins) headline = "村庄阵营获胜";
  else if (werewolfTeamWins) headline = "狼人阵营获胜";
  else if (winnerIds.some((id) => room.players.find((player) => player.id === id)?.currentRole === "minion")) {
    headline = "爪牙逆转获胜";
  }

  const actionLog = buildActionLog(room, deadIds, highest);
  const result: GameResult = {
    deadPlayerIds: deadIds,
    winnerIds,
    headline,
    actionLog,
    voteCounts,
  };
  room.result = result;
  room.phase = "results";
}

function buildActionLog(room: RoomState, deadIds: string[], highest: number): string[] {
  const lines = [...room.nightEvents];
  if (highest <= 1) lines.push("没有人获得超过一票，因此无人被票决");
  if (deadIds.length > 0) {
    lines.push(
      `被处决：${deadIds.map((id) => room.players.find((player) => player.id === id)?.name).filter(Boolean).join("、")}`,
    );
  }
  return lines;
}

function clientKnowledge(room: RoomState, player: RoomPlayer): ClientKnowledge {
  const stored = room.knowledge[player.id] ?? {};
  const active = currentRole(room) === player.originalRole && !room.nightReady.includes(player.id);
  const preview: NightKnowledge = { ...stored };
  if (active && ["werewolf", "minion", "mason"].includes(player.originalRole ?? "")) {
    // Passive allies are visible only to the relevant role at its own stage.
    if (player.originalRole === "werewolf") {
      preview.knownPlayerIds = room.players
        .filter((item) => item.originalRole === "werewolf" && item.id !== player.id)
        .map((item) => item.id);
    } else if (player.originalRole === "minion") {
      preview.knownPlayerIds = room.players
        .filter((item) => item.originalRole === "werewolf")
        .map((item) => item.id);
      if (preview.knownPlayerIds.length === 0) {
        preview.note = "场上没有狼人。你需要存活，并让至少一名其他玩家被处决。";
      }
    } else if (player.originalRole === "mason") {
      preview.knownPlayerIds = room.players
        .filter((item) => item.originalRole === "mason" && item.id !== player.id)
        .map((item) => item.id);
    }
  }
  const viewedPlayer = preview.viewedPlayerId
    ? room.players.find((item) => item.id === preview.viewedPlayerId)
    : undefined;
  return {
    knownPlayers: (preview.knownPlayerIds ?? [])
      .map((id) => room.players.find((item) => item.id === id))
      .filter((item): item is RoomPlayer => Boolean(item))
      .map((item) => ({ id: item.id, name: item.name })),
    viewedPlayer:
      viewedPlayer && preview.viewedRole
        ? { id: viewedPlayer.id, name: viewedPlayer.name, role: preview.viewedRole }
        : undefined,
    viewedCenter: preview.viewedCenter ?? [],
    seerResolution: room.phase === "results" && player.originalRole === "seer" && (preview.viewedPlayerId || preview.viewedCenter?.length)
      ? {
          player: viewedPlayer && preview.viewedRole && viewedPlayer.currentRole
            ? { id: viewedPlayer.id, name: viewedPlayer.name, viewedRole: preview.viewedRole, finalRole: viewedPlayer.currentRole }
            : undefined,
          center: (preview.viewedCenter ?? []).map((card) => ({
            index: card.index,
            viewedRole: card.role,
            finalRole: room.centerCurrent[card.index]!,
          })),
        }
      : undefined,
    finalRole: preview.finalRole,
    note: preview.note,
  };
}

export function projectRoom(room: RoomState, self: RoomPlayer, version: number): RoomView {
  const now = Date.now();
  const revealed = room.phase === "results";
  const result = room.result;
  const players: PublicPlayer[] = room.players.map((player) => ({
    id: player.id,
    name: player.name,
    seat: player.seat,
    isHost: player.isHost,
    ready: player.ready,
    connected: now - player.lastSeen < 25_000,
    hasViewedRole: player.hasViewedRole,
    // 夜晚中不公开具体座位的完成状态，否则等同于暴露当前行动角色。
    nightDone: room.phase !== "night" && room.nightReady.includes(player.id),
    voted: Boolean(player.voteFor),
    originalRole: revealed ? player.originalRole : undefined,
    currentRole: revealed ? player.currentRole : undefined,
    voteFor: revealed ? player.voteFor : undefined,
    dead: revealed ? Boolean(result?.deadPlayerIds.includes(player.id)) : false,
    winner: revealed ? Boolean(result?.winnerIds.includes(player.id)) : false,
  }));
  const active = activePlayers(room);
  const nightStage = room.phase === "night";
  const canAct = Boolean(
    room.phase === "night" &&
      self.originalRole === currentRole(room) &&
      !room.nightReady.includes(self.id),
  );
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    version,
    serverNow: now,
    selfId: self.id,
    isHost: self.isHost,
    players,
    deck: room.deck,
    discussionSeconds: room.discussionSeconds,
    discussionEndsAt: room.discussionEndsAt,
    centerRoles: revealed ? room.centerCurrent : undefined,
    nightOrder: room.nightOrder,
    nightIndex: room.nightIndex,
    currentNightRole: currentRole(room),
    canAct,
    selfReady: room.phase === "lobby" ? self.ready : room.nightReady.includes(self.id),
    // 夜晚不下发真实行动人数，避免角色数量和完成进度泄露中央牌信息。
    activeCount: nightStage ? 1 : active.length,
    readyCount: nightStage ? 0 : active.filter((player) => room.nightReady.includes(player.id)).length,
    selfOriginalRole: room.phase === "lobby" ? undefined : self.originalRole,
    knowledge: clientKnowledge(room, self),
    result,
  };
}

export function phaseName(phase: Phase): string {
  const names: Record<Phase, string> = {
    lobby: "等待开局",
    reveal: "查看身份",
    night: "夜晚行动",
    discussion: "自由讨论",
    voting: "同时投票",
    results: "胜负揭晓",
  };
  return names[phase];
}

export function describeRole(role?: RoleId): string {
  return role ? ROLE_MAP[role].name : "未知";
}
