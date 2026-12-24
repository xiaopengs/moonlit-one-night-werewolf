import { describe, expect, it, vi } from "vitest";
import { NIGHT_ORDER, type RoleId, type RoomState } from "@contracts/game";
import { voiceCueFor } from "../../src/game/voice";
import {
  NIGHT_STAGE_MIN_MS,
  acknowledgeRole,
  beginVoting,
  castVote,
  createRoomState,
  joinRoom,
  performNightAction,
  projectRoom,
  rematch,
  renamePlayer,
  resetRoom,
  setReady,
  startGame,
  touchPlayer,
} from "./engine";

function roomWithRoles(roles: RoleId[], phase: RoomState["phase"] = "voting"): RoomState {
  const { room } = createRoomState("TEST42", "玩家一");
  joinRoom(room, "玩家二");
  joinRoom(room, "玩家三");
  while (room.players.length < roles.length) joinRoom(room, `玩家${room.players.length + 1}`);
  room.phase = phase;
  room.players.forEach((player, index) => {
    player.originalRole = roles[index];
    player.currentRole = roles[index];
  });
  room.centerOriginal = ["villager", "villager", "werewolf"];
  room.centerCurrent = [...room.centerOriginal];
  return room;
}

function finishNarration(room: RoomState) {
  const role = room.nightOrder[room.nightIndex];
  if (!role || room.phase !== "night") return;
  room.nightStageStartedAt = Date.now() - NIGHT_STAGE_MIN_MS[role];
  touchPlayer(room, room.players[0]!);
}

function vote(room: RoomState, playerIndex: number, targetIndex: number) {
  castVote(room, room.players[playerIndex]!, room.players[targetIndex]!.id);
}

describe("投票与胜负", () => {
  it("处决狼人时村庄获胜", () => {
    const room = roomWithRoles(["werewolf", "villager", "seer"]);
    vote(room, 0, 1);
    vote(room, 1, 0);
    vote(room, 2, 0);
    expect(room.phase).toBe("results");
    expect(room.result?.deadPlayerIds).toEqual([room.players[0]!.id]);
    expect(room.result?.winnerIds).toEqual([room.players[1]!.id, room.players[2]!.id]);
  });

  it("无人超过一票时无人死亡，无狼局村庄获胜", () => {
    const room = roomWithRoles(["villager", "seer", "robber"]);
    vote(room, 0, 1);
    vote(room, 1, 2);
    vote(room, 2, 0);
    expect(room.result?.deadPlayerIds).toEqual([]);
    expect(room.result?.winnerIds).toHaveLength(3);
    expect(room.result?.headline).toBe("村庄阵营获胜");
  });

  it("皮匠与狼人同时死亡时共同获胜", () => {
    const room = roomWithRoles(["werewolf", "tanner", "villager", "seer"]);
    vote(room, 0, 1);
    vote(room, 1, 0);
    vote(room, 2, 1);
    vote(room, 3, 0);
    expect(room.result?.deadPlayerIds).toHaveLength(2);
    expect(room.result?.headline).toBe("皮匠与村庄阵营获胜");
    expect(room.result?.winnerIds).toEqual([room.players[1]!.id, room.players[2]!.id, room.players[3]!.id]);
  });

  it("猎人被处决会带走投票目标", () => {
    const room = roomWithRoles(["hunter", "werewolf", "villager", "seer"]);
    vote(room, 0, 1);
    vote(room, 1, 0);
    vote(room, 2, 0);
    vote(room, 3, 2);
    expect(room.result?.deadPlayerIds).toContain(room.players[0]!.id);
    expect(room.result?.deadPlayerIds).toContain(room.players[1]!.id);
    expect(room.result?.headline).toBe("村庄阵营获胜");
  });

  it("无狼时爪牙存活且有其他玩家死亡可逆转", () => {
    const room = roomWithRoles(["minion", "villager", "seer"]);
    vote(room, 0, 1);
    vote(room, 1, 2);
    vote(room, 2, 1);
    expect(room.result?.winnerIds).toEqual([room.players[0]!.id]);
    expect(room.result?.headline).toBe("爪牙逆转获胜");
  });
});

describe("夜晚行动", () => {
  it("强盗换牌后获得新阵营，失眠者确认最终身份", () => {
    const room = roomWithRoles(["robber", "werewolf", "insomniac"], "night");
    room.nightOrder = ["robber", "insomniac"];
    room.nightIndex = 0;
    performNightAction(room, room.players[0]!, "robber", [room.players[1]!.id]);
    expect(room.players[0]!.currentRole).toBe("werewolf");
    expect(room.players[1]!.currentRole).toBe("robber");
    expect(room.phase).toBe("night");
    finishNarration(room);
    expect(room.nightOrder[room.nightIndex]).toBe("insomniac");
    performNightAction(room, room.players[2]!, "confirm");
    expect(room.knowledge[room.players[2]!.id]?.finalRole).toBe("insomniac");
    finishNarration(room);
    expect(room.phase).toBe("discussion");
  });

  it("酒鬼与中央牌交换但不能看到新身份", () => {
    const room = roomWithRoles(["drunk", "werewolf", "villager"], "night");
    room.nightOrder = ["drunk"];
    room.nightIndex = 0;
    const oldCenter = room.centerCurrent[1];
    performNightAction(room, room.players[0]!, "drunk", [], [1]);
    expect(room.players[0]!.currentRole).toBe(oldCenter);
    expect(room.centerCurrent[1]).toBe("drunk");
    expect(room.knowledge[room.players[0]!.id]?.finalRole).toBeUndefined();
  });

  it("预言家保留验到的牌，结算时才展示同一张牌的最终身份", () => {
    const room = roomWithRoles(["seer", "robber", "troublemaker", "villager", "villager"], "night");
    room.centerOriginal = ["werewolf", "drunk", "villager"];
    room.centerCurrent = [...room.centerOriginal];
    room.nightOrder = ["seer", "robber", "troublemaker"];
    room.nightIndex = 0;
    performNightAction(room, room.players[0]!, "seerPlayer", [room.players[3]!.id]);
    expect(projectRoom(room, room.players[0]!, 1).knowledge.viewedPlayer?.role).toBe("villager");
    expect(projectRoom(room, room.players[0]!, 1).knowledge.seerResolution).toBeUndefined();
    finishNarration(room);
    performNightAction(room, room.players[1]!, "confirm");
    expect(projectRoom(room, room.players[0]!, 1).knowledge.seerResolution).toBeUndefined();
    finishNarration(room);
    performNightAction(room, room.players[2]!, "troublemaker", [room.players[0]!.id, room.players[3]!.id]);
    finishNarration(room);
    expect(room.players[3]!.currentRole).toBe("seer");
    beginVoting(room);
    vote(room, 0, 1);
    vote(room, 1, 0);
    vote(room, 2, 0);
    vote(room, 3, 0);
    vote(room, 4, 0);
    const resolution = projectRoom(room, room.players[0]!, 1).knowledge.seerResolution;
    expect(resolution?.player).toEqual({ id: room.players[3]!.id, name: room.players[3]!.name, viewedRole: "villager", finalRole: "seer" });
    expect(resolution?.center).toEqual([]);
  });

  it("预言家验过的中央牌被酒鬼换掉后显示验到与最后的对照", () => {
    const room = roomWithRoles(["seer", "robber", "troublemaker", "drunk", "villager"], "night");
    room.centerOriginal = ["werewolf", "minion", "villager"];
    room.centerCurrent = [...room.centerOriginal];
    room.nightOrder = ["seer", "robber", "troublemaker", "drunk"];
    room.nightIndex = 0;
    performNightAction(room, room.players[0]!, "seerCenter", [], [0, 1]);
    finishNarration(room);
    performNightAction(room, room.players[1]!, "confirm");
    finishNarration(room);
    performNightAction(room, room.players[2]!, "confirm");
    finishNarration(room);
    performNightAction(room, room.players[3]!, "drunk", [], [0]);
    finishNarration(room);
    expect(room.centerCurrent[0]).toBe("drunk");
    beginVoting(room);
    vote(room, 0, 1);
    vote(room, 1, 0);
    vote(room, 2, 0);
    vote(room, 3, 0);
    vote(room, 4, 0);
    const resolution = projectRoom(room, room.players[0]!, 1).knowledge.seerResolution;
    expect(resolution?.player).toBeUndefined();
    expect(resolution?.center).toEqual([
      { index: 0, viewedRole: "werewolf", finalRole: "drunk" },
      { index: 1, viewedRole: "minion", finalRole: "minion" },
    ]);
  });

  it("有狼时也保持相同最短狼人幕，避免从推进速度推断是否空狼", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1_000_000);
      const room = roomWithRoles(["werewolf", "werewolf", "seer"], "night");
      room.nightOrder = ["werewolf", "seer"];
      room.nightIndex = 0;
      room.nightStageStartedAt = Date.now();

      performNightAction(room, room.players[0]!, "confirm");
      const spectatorView = projectRoom(room, room.players[2]!, 1);
      expect(spectatorView.activeCount).toBe(1);
      expect(spectatorView.readyCount).toBe(0);
      expect(spectatorView.players.every((player) => !player.nightDone)).toBe(true);
      performNightAction(room, room.players[1]!, "confirm");
      expect(room.nightOrder[room.nightIndex]).toBe("werewolf");
      expect(room.phase).toBe("night");

      vi.advanceTimersByTime(NIGHT_STAGE_MIN_MS.werewolf - 1);
      touchPlayer(room, room.players[1]!);
      expect(room.nightOrder[room.nightIndex]).toBe("werewolf");
      vi.advanceTimersByTime(1);
      touchPlayer(room, room.players[1]!);
      expect(room.nightOrder[room.nightIndex]).toBe("seer");
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["minion", "mason", "seer", "robber", "troublemaker", "drunk", "insomniac"] as const)("%s 无人行动时保留完整时长，有人完成行动时也遵循相同下限", (role) => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(2_000_000);
      const emptyRoom = roomWithRoles(["villager", "villager", "villager"], "night");
      emptyRoom.nightOrder = [role];
      emptyRoom.nightIndex = 0;
      emptyRoom.nightStageStartedAt = Date.now();
      expect(projectRoom(emptyRoom, emptyRoom.players[0]!, 1).activeCount).toBe(1);

      vi.advanceTimersByTime(NIGHT_STAGE_MIN_MS[role] - 1);
      touchPlayer(emptyRoom, emptyRoom.players[0]!);
      expect(emptyRoom.phase).toBe("night");
      expect(emptyRoom.nightOrder[emptyRoom.nightIndex]).toBe(role);
      vi.advanceTimersByTime(1);
      touchPlayer(emptyRoom, emptyRoom.players[0]!);
      expect(emptyRoom.phase).toBe("discussion");

      const occupiedRoom = roomWithRoles([role, "villager", "villager"], "night");
      occupiedRoom.nightOrder = [role];
      occupiedRoom.nightIndex = 0;
      occupiedRoom.nightStageStartedAt = Date.now();
      if (role === "seer") {
        performNightAction(occupiedRoom, occupiedRoom.players[0]!, "seerPlayer", [occupiedRoom.players[1]!.id]);
      } else if (role === "drunk") {
        performNightAction(occupiedRoom, occupiedRoom.players[0]!, "drunk", [], [0]);
      } else {
        performNightAction(occupiedRoom, occupiedRoom.players[0]!, "confirm");
      }
      expect(occupiedRoom.phase).toBe("night");
      vi.advanceTimersByTime(NIGHT_STAGE_MIN_MS[role] - 1);
      touchPlayer(occupiedRoom, occupiedRoom.players[1]!);
      expect(occupiedRoom.phase).toBe("night");
      vi.advanceTimersByTime(1);
      touchPlayer(occupiedRoom, occupiedRoom.players[1]!);
      expect(occupiedRoom.phase).toBe("discussion");
    } finally {
      vi.useRealTimers();
    }
  });

  it("私密视角不向其他玩家泄露身份", () => {
    const room = roomWithRoles(["werewolf", "seer", "villager"], "night");
    room.nightOrder = ["werewolf"];
    room.nightIndex = 0;
    const view = projectRoom(room, room.players[1]!, 1);
    expect(view.players.every((player) => !player.currentRole && !player.originalRole)).toBe(true);
    expect(view.selfOriginalRole).toBe("seer");
    expect(view.players[0] && "token" in view.players[0]).toBe(false);
  });
});

describe("跨局随机发牌", () => {
  it.each([3, 6, 10])("%i 人房间连续重开时避开上一局身份，并保持牌组不多不少", (playerCount) => {
    const { room, player: host } = createRoomState("RANDOM", "房主");
    while (room.players.length < playerCount) {
      const player = joinRoom(room, `玩家${room.players.length + 1}`);
      setReady(room, player, true);
    }
    startGame(room, host);

    const dealSignatures = new Set<string>();
    for (let round = 1; round <= 24; round += 1) {
      const previousRoles = new Map(room.players.map((player) => [player.id, player.roleHistory?.at(-2)]));
      room.players.forEach((player) => {
        expect(player.originalRole).toBeDefined();
        if (round > 1) expect(player.originalRole).not.toBe(previousRoles.get(player.id));
        expect(player.roleHistory).toHaveLength(Math.min(round, 12));
        expect(player.roleHistory?.at(-1)).toBe(player.originalRole);
      });
      const dealtCards = [...room.players.map((player) => player.originalRole!), ...room.centerOriginal];
      expect([...dealtCards].sort()).toEqual([...room.deck].sort());
      expect(room.centerOriginal).toHaveLength(3);
      expect(room.nightOrder).toEqual(NIGHT_ORDER.filter((role) => room.deck.includes(role)));
      dealSignatures.add(room.players.map((player) => player.originalRole).join("|"));

      if (round < 24) {
        room.phase = "results";
        rematch(room, host);
      }
    }
    expect(dealSignatures.size).toBeGreaterThan(12);
  });

  it("重开后主持按新局重新播放，同时继续复用已有音频", () => {
    const { room, player: host } = createRoomState("RANDOM", "房主");
    const second = joinRoom(room, "二号");
    const third = joinRoom(room, "三号");
    setReady(room, second, true);
    setReady(room, third, true);
    startGame(room, host);
    const first = voiceCueFor(projectRoom(room, host, 1));
    room.phase = "results";
    rematch(room, host);
    const next = voiceCueFor(projectRoom(room, host, 2));

    expect(first?.id).toBe("1:reveal");
    expect(next?.id).toBe("2:reveal");
    expect(next?.src).toBe("/voice/reveal.mp3");
  });

  it("房主重置后仍保留跨局避让记录，但公开视角不会泄露身份历史", () => {
    const { room, player: host } = createRoomState("RANDOM", "房主");
    const second = joinRoom(room, "二号");
    const third = joinRoom(room, "三号");
    setReady(room, second, true);
    setReady(room, third, true);
    startGame(room, host);
    const firstRoles = room.players.map((player) => player.originalRole);
    const firstHistory = room.players.map((player) => [...(player.roleHistory ?? [])]);

    resetRoom(room, host);
    expect(room.players.map((player) => player.roleHistory)).toEqual(firstHistory);
    const publicView = projectRoom(room, second, 1);
    expect(publicView.players.every((player) => !("roleHistory" in player))).toBe(true);

    setReady(room, second, true);
    setReady(room, third, true);
    startGame(room, host);
    room.players.forEach((player, index) => {
      expect(player.originalRole).not.toBe(firstRoles[index]);
      expect(player.roleHistory).toHaveLength(2);
    });
  });
});

describe("房间流程", () => {
  it("大厅内可改名且保持座位，拒绝重名并在开局后锁定", () => {
    const { room, player: host } = createRoomState("RENAME", "房主");
    const guest = joinRoom(room, "来客");
    const originalId = guest.id;
    const originalSeat = guest.seat;
    renamePlayer(room, guest, " 新月 ");
    expect(guest.name).toBe("新月");
    expect(guest.id).toBe(originalId);
    expect(guest.seat).toBe(originalSeat);
    expect(() => renamePlayer(room, host, "新月")).toThrow("这个昵称已被使用，请换一个");
    expect(() => renamePlayer(room, guest, "")).toThrow("请输入昵称");
    room.phase = "reveal";
    expect(() => renamePlayer(room, guest, "又一个名字")).toThrow("开局后不能修改昵称");
    expect(guest.name).toBe("新月");
  });

  it("准备、发牌、确认身份并自动进入夜晚", () => {
    const { room, player: host } = createRoomState("READY2", "房主");
    const second = joinRoom(room, "二号");
    const third = joinRoom(room, "三号");
    setReady(room, second, true);
    setReady(room, third, true);
    startGame(room, host);
    expect(room.players.every((player) => player.originalRole)).toBe(true);
    expect(room.centerCurrent).toHaveLength(3);
    room.players.forEach((player) => acknowledgeRole(room, player));
    expect(room.phase).toBe("night");
  });

  it("发牌主持顺序覆盖牌组中的全部夜晚角色，包括中央牌角色", () => {
    const { room, player: host } = createRoomState("ORDER1", "房主");
    const second = joinRoom(room, "二号");
    const third = joinRoom(room, "三号");
    setReady(room, second, true);
    setReady(room, third, true);
    room.deck = ["drunk", "insomniac", "mason", "mason", "werewolf", "werewolf"];
    startGame(room, host);
    expect(room.nightOrder).toEqual(["werewolf", "mason", "drunk", "insomniac"]);
    room.players.forEach((player) => acknowledgeRole(room, player));
    expect(room.phase).toBe("night");
    expect(room.nightOrder[room.nightIndex]).toBe("werewolf");
  });

  it("双狼都在中央时仍完整保留狼人主持，随后自动进入下一幕", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1_000_000);
      const room = roomWithRoles(["villager", "seer", "robber"], "reveal");
      room.centerOriginal = ["werewolf", "werewolf", "villager"];
      room.centerCurrent = [...room.centerOriginal];
      room.nightOrder = ["werewolf", "seer", "robber"];
      room.nightIndex = -1;
      room.nightStageStartedAt = undefined;
      room.players.forEach((player) => acknowledgeRole(room, player));

      expect(room.phase).toBe("night");
      expect(room.nightOrder[room.nightIndex]).toBe("werewolf");
      const publicViews = room.players.map((player) => projectRoom(room, player, 1));
      publicViews.forEach((view) => {
        expect(view.currentNightRole).toBe("werewolf");
        expect(view.canAct).toBe(false);
        expect(view.activeCount).toBe(1);
        expect(view.readyCount).toBe(0);
        expect(view).not.toHaveProperty("nightStageStartedAt");
        expect(voiceCueFor(view)?.src).toBe("/voice/night-werewolf.mp3");
      });

      vi.advanceTimersByTime(NIGHT_STAGE_MIN_MS.werewolf - 1);
      touchPlayer(room, room.players[0]!);
      expect(room.nightOrder[room.nightIndex]).toBe("werewolf");
      vi.advanceTimersByTime(1);
      touchPlayer(room, room.players[0]!);
      expect(room.nightOrder[room.nightIndex]).toBe("seer");

      performNightAction(room, room.players[1]!, "seerPlayer", [room.players[0]!.id]);
      vi.advanceTimersByTime(NIGHT_STAGE_MIN_MS.seer);
      touchPlayer(room, room.players[1]!);
      expect(room.nightOrder[room.nightIndex]).toBe("robber");
      performNightAction(room, room.players[2]!, "confirm");
      vi.advanceTimersByTime(NIGHT_STAGE_MIN_MS.robber);
      touchPlayer(room, room.players[2]!);
      expect(room.phase).toBe("discussion");
      expect(room.discussionEndsAt).toBeGreaterThan(Date.now());
      expect(room.nightStageStartedAt).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("讨论倒计时结束自动进入投票", () => {
    const room = roomWithRoles(["werewolf", "villager", "seer"], "discussion");
    room.discussionEndsAt = Date.now() - 1;
    touchPlayer(room, room.players[0]!);
    expect(room.phase).toBe("voting");
  });

  it.each(["reveal", "night", "discussion", "voting", "results"] as const)("房主可在%s阶段重置并保留房间与座位", (phase) => {
    const room = roomWithRoles(["werewolf", "seer", "robber"], phase);
    const originalPlayers = room.players.map((player) => ({ id: player.id, token: player.token, name: player.name, seat: player.seat }));
    const originalDeck = [...room.deck];
    room.round = 4;
    room.discussionSeconds = 480;
    room.nightOrder = ["werewolf", "seer", "robber"];
    room.nightIndex = 1;
    room.nightReady = [room.players[0]!.id];
    room.nightStageStartedAt = Date.now();
    room.knowledge[room.players[1]!.id] = { viewedPlayerId: room.players[0]!.id, viewedRole: "werewolf" };
    room.nightEvents = ["已有夜晚行动"];
    room.discussionEndsAt = Date.now() + 100_000;
    room.players[0]!.voteFor = room.players[1]!.id;
    room.result = { deadPlayerIds: [room.players[1]!.id], winnerIds: [], headline: "待清空", actionLog: ["已有记录"], voteCounts: {} };

    resetRoom(room, room.players[0]!);

    expect(room.code).toBe("TEST42");
    expect(room.phase).toBe("lobby");
    expect(room.round).toBe(4);
    expect(room.deck).toEqual(originalDeck);
    expect(room.discussionSeconds).toBe(480);
    expect(room.players.map((player) => ({ id: player.id, token: player.token, name: player.name, seat: player.seat }))).toEqual(originalPlayers);
    expect(room.players.map((player) => player.ready)).toEqual([true, false, false]);
    expect(room.centerOriginal).toEqual([]);
    expect(room.centerCurrent).toEqual([]);
    expect(room.nightOrder).toEqual([]);
    expect(room.nightReady).toEqual([]);
    expect(room.nightStageStartedAt).toBeUndefined();
    expect(room.knowledge).toEqual({});
    expect(room.nightEvents).toEqual([]);
    expect(room.discussionEndsAt).toBeUndefined();
    expect(room.result).toBeUndefined();
    expect(room.players.every((player) => !player.originalRole && !player.currentRole && !player.voteFor && !player.hasViewedRole)).toBe(true);
    expect(projectRoom(room, room.players[1]!, 1).knowledge).toMatchObject({ knownPlayers: [], viewedCenter: [] });
    expect(projectRoom(room, room.players[1]!, 1).knowledge.seerResolution).toBeUndefined();
  });

  it("非房主不能重置，重置后无需退出即可重新开局", () => {
    const room = roomWithRoles(["werewolf", "seer", "robber"], "voting");
    expect(() => resetRoom(room, room.players[1]!)).toThrow("只有房主可以执行这个操作");
    expect(room.phase).toBe("voting");
    resetRoom(room, room.players[0]!);
    setReady(room, room.players[1]!, true);
    setReady(room, room.players[2]!, true);
    startGame(room, room.players[0]!);
    expect(room.phase).toBe("reveal");
    expect(room.players).toHaveLength(3);
    expect(room.centerCurrent).toHaveLength(3);
  });
});
