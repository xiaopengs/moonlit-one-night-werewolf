export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const CENTER_CARD_COUNT = 3;

export type RoleId =
  | "werewolf"
  | "minion"
  | "mason"
  | "seer"
  | "robber"
  | "troublemaker"
  | "drunk"
  | "insomniac"
  | "villager"
  | "hunter"
  | "tanner";

export type NightRole = Extract<
  RoleId,
  | "werewolf"
  | "minion"
  | "mason"
  | "seer"
  | "robber"
  | "troublemaker"
  | "drunk"
  | "insomniac"
>;

export type Team = "village" | "werewolf" | "independent";
export type Phase = "lobby" | "reveal" | "night" | "discussion" | "voting" | "results";

export interface RoleDefinition {
  id: RoleId;
  name: string;
  english: string;
  team: Team;
  max: number;
  short: string;
  ability: string;
  tip: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: "werewolf",
    name: "狼人",
    english: "WEREWOLF",
    team: "werewolf",
    max: 2,
    short: "藏匿身份，避开处决",
    ability: "夜晚确认狼同伴。若场上只有你一名狼人，可以查看一张中央牌。",
    tip: "只要至少一名狼人在场且没有狼人被处决，狼人阵营就获胜；皮匠被处决时除外。",
  },
  {
    id: "minion",
    name: "爪牙",
    english: "MINION",
    team: "werewolf",
    max: 1,
    short: "暗中保护狼人",
    ability: "夜晚查看所有狼人，但狼人不知道你是谁。",
    tip: "与狼人共同获胜，即使自己被处决也没关系。若场上没有狼人，你需要让自己存活且至少一名其他玩家被处决。",
  },
  {
    id: "mason",
    name: "守夜人",
    english: "MASON",
    team: "village",
    max: 2,
    short: "确认可靠的同伴",
    ability: "夜晚查看另一名守夜人。两张守夜人牌需一起加入牌组。",
    tip: "你属于村庄阵营；同伴信息很可靠，但身份仍可能在之后的夜晚被交换。",
  },
  {
    id: "seer",
    name: "预言家",
    english: "SEER",
    team: "village",
    max: 1,
    short: "窥见一张真实的底牌",
    ability: "查看一名其他玩家的身份，或查看两张中央牌。必须选择一种。",
    tip: "你看到的是行动当时的身份，之后的交换可能改变它。",
  },
  {
    id: "robber",
    name: "强盗",
    english: "ROBBER",
    team: "village",
    max: 1,
    short: "换走身份，也换走阵营",
    ability: "可以与一名其他玩家交换身份牌，并查看自己换到的新身份。",
    tip: "你不执行新身份的夜晚技能，胜负条件以天亮时的身份为准。",
  },
  {
    id: "troublemaker",
    name: "捣蛋鬼",
    english: "TROUBLEMAKER",
    team: "village",
    max: 1,
    short: "让两个人的命运错位",
    ability: "可以交换两名其他玩家的身份牌，不能查看，也不能选择自己。",
    tip: "被交换的人不会收到提示；你的信息可能成为推理关键。",
  },
  {
    id: "drunk",
    name: "酒鬼",
    english: "DRUNK",
    team: "village",
    max: 1,
    short: "把命运交给中央牌",
    ability: "必须用自己的身份牌交换一张中央牌，且不能查看新身份。",
    tip: "直到结算前，你都不会知道自己换到了什么。",
  },
  {
    id: "insomniac",
    name: "失眠者",
    english: "INSOMNIAC",
    team: "village",
    max: 1,
    short: "最后确认自己的身份",
    ability: "夜晚结束前查看自己当前的身份牌，确认是否被交换。",
    tip: "这是私密信息；天亮后是否如实说出，由你决定。",
  },
  {
    id: "villager",
    name: "村民",
    english: "VILLAGER",
    team: "village",
    max: 3,
    short: "用发言和投票找出狼人",
    ability: "没有夜晚技能。观察发言、拼接信息，找出最值得投票的人。",
    tip: "没有技能不代表没有作用，你的票同样决定胜负。",
  },
  {
    id: "hunter",
    name: "猎人",
    english: "HUNTER",
    team: "village",
    max: 1,
    short: "倒下时也能反击",
    ability: "没有夜晚技能。若你被处决，你投票指向的玩家也会一同被处决。",
    tip: "猎人的额外处决与投票处决一样参与胜负判定。",
  },
  {
    id: "tanner",
    name: "皮匠",
    english: "TANNER",
    team: "independent",
    max: 1,
    short: "独自为被处决而战",
    ability: "没有夜晚技能，也不属于任何阵营。你的唯一目标就是被处决。",
    tip: "皮匠被处决且没有狼人同时被处决时，只有皮匠获胜；若同时有狼人被处决，皮匠与村庄阵营共同获胜。",
  },
];

export const ROLE_MAP = Object.fromEntries(
  ROLE_DEFINITIONS.map((role) => [role.id, role]),
) as Record<RoleId, RoleDefinition>;

export const NIGHT_ORDER: NightRole[] = [
  "werewolf",
  "minion",
  "mason",
  "seer",
  "robber",
  "troublemaker",
  "drunk",
  "insomniac",
];

export const TEAM_LABEL: Record<Team, string> = {
  village: "村庄阵营",
  werewolf: "狼人阵营",
  independent: "独立阵营",
};

export interface RoomPlayer {
  id: string;
  token: string;
  name: string;
  seat: number;
  isHost: boolean;
  ready: boolean;
  lastSeen: number;
  hasViewedRole: boolean;
  originalRole?: RoleId;
  currentRole?: RoleId;
  /** 仅服务端使用：跨局起始身份，用于减少连续重复。 */
  roleHistory?: RoleId[];
  nightDone: boolean;
  voteFor?: string;
}

export interface NightKnowledge {
  knownPlayerIds?: string[];
  viewedPlayerId?: string;
  viewedRole?: RoleId;
  viewedCenter?: { index: number; role: RoleId }[];
  finalRole?: RoleId;
  note?: string;
}

export interface GameResult {
  deadPlayerIds: string[];
  winnerIds: string[];
  headline: string;
  actionLog: string[];
  voteCounts: Record<string, number>;
}

export interface RoomState {
  code: string;
  phase: Phase;
  round: number;
  players: RoomPlayer[];
  deck: RoleId[];
  discussionSeconds: number;
  centerOriginal: RoleId[];
  centerCurrent: RoleId[];
  nightOrder: NightRole[];
  nightIndex: number;
  nightReady: string[];
  /** 仅服务端使用：统一每幕最短时长，避免从空回合或推进速度推断中央牌。 */
  nightStageStartedAt?: number;
  knowledge: Record<string, NightKnowledge>;
  nightEvents: string[];
  discussionEndsAt?: number;
  result?: GameResult;
  createdAt: number;
}

export interface SessionCredentials {
  code: string;
  playerId: string;
  token: string;
  name: string;
}

export interface PublicPlayer {
  id: string;
  name: string;
  seat: number;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  hasViewedRole: boolean;
  nightDone: boolean;
  voted: boolean;
  originalRole?: RoleId;
  currentRole?: RoleId;
  voteFor?: string;
  dead: boolean;
  winner: boolean;
}

export interface ClientKnowledge {
  knownPlayers: { id: string; name: string }[];
  viewedPlayer?: { id: string; name: string; role: RoleId };
  viewedCenter: { index: number; role: RoleId }[];
  seerResolution?: {
    player?: { id: string; name: string; viewedRole: RoleId; finalRole: RoleId };
    center: { index: number; viewedRole: RoleId; finalRole: RoleId }[];
  };
  finalRole?: RoleId;
  note?: string;
}

export interface RoomView {
  code: string;
  phase: Phase;
  round: number;
  version: number;
  serverNow: number;
  selfId: string;
  isHost: boolean;
  players: PublicPlayer[];
  deck: RoleId[];
  discussionSeconds: number;
  discussionEndsAt?: number;
  centerRoles?: RoleId[];
  nightOrder: NightRole[];
  nightIndex: number;
  currentNightRole?: NightRole;
  canAct: boolean;
  selfReady: boolean;
  activeCount: number;
  readyCount: number;
  selfOriginalRole?: RoleId;
  knowledge: ClientKnowledge;
  result?: GameResult;
}

export interface RoomMutationResult {
  session: SessionCredentials;
  view: RoomView;
}

export function recommendedDeck(count: number): RoleId[] {
  const safeCount = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, count));
  const starter: RoleId[] = ["werewolf", "werewolf", "seer", "robber", "troublemaker"];
  const byCount: Record<number, RoleId[]> = {
    3: [...starter, "villager"],
    4: [...starter, "villager", "villager"],
    5: [...starter, "villager", "villager", "villager"],
    6: [...starter, "villager", "villager", "villager", "minion"],
    7: [...starter, "villager", "villager", "villager", "minion", "drunk"],
    8: [...starter, "villager", "villager", "villager", "minion", "drunk", "insomniac"],
    9: [...starter, "villager", "villager", "minion", "drunk", "insomniac", "mason", "mason"],
    10: [...starter, "villager", "villager", "minion", "drunk", "insomniac", "mason", "mason", "hunter"],
  };
  return byCount[safeCount];
}

export function roleCounts(deck: RoleId[]): Record<RoleId, number> {
  const counts = Object.fromEntries(ROLE_DEFINITIONS.map((role) => [role.id, 0])) as Record<RoleId, number>;
  deck.forEach((role) => {
    counts[role] += 1;
  });
  return counts;
}
