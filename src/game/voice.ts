import type { NightRole, RoomView } from "@contracts/game";

export interface VoiceCue {
  id: string;
  title: string;
  text: string;
  src: string;
}

function cue(id: string, title: string, text: string): VoiceCue {
  return { id, title, text, src: `/voice/${id}.mp3` };
}

const LOBBY = cue(
  "lobby",
  "欢迎来到月影村庄",
  "欢迎来到月影村庄，语音法官已就位。请朋友加入房间，所有人准备后，由房主开始游戏。围坐游玩时，一台设备开启语音即可。",
);
const REVEAL = cue(
  "reveal",
  "查看你的起始身份",
  "身份已经秘密发放。请各自查看起始身份，不要让其他玩家看到屏幕。记住后点击确认，所有人确认后进入黑夜。",
);
const VOTING = cue(
  "voting",
  "讨论结束，请投票",
  "讨论结束，请投票。不能投自己，提交后不可更改。最高票相同的玩家将同时被处决。",
);

const NIGHT_CUES: Record<NightRole, VoiceCue> = {
  werewolf: cue("night-werewolf", "狼人请睁眼", "天黑请闭眼。狼人请睁眼，确认狼同伴。如果你是唯一的狼人，可以查看一张中央牌。行动完成后请闭眼。"),
  minion: cue("night-minion", "爪牙请睁眼", "爪牙请睁眼，查看所有狼人。狼人不知道你是谁。记住信息后请闭眼。"),
  mason: cue("night-mason", "守夜人请睁眼", "守夜人请睁眼，确认另一名守夜人。记住同伴后请闭眼。"),
  seer: cue("night-seer", "预言家请睁眼", "预言家请睁眼。你可以查看一名其他玩家的身份，或者查看两张中央牌。完成后请闭眼。"),
  robber: cue("night-robber", "强盗请睁眼", "强盗请睁眼。你可以与一名其他玩家交换身份，并查看自己换到的新身份。也可以选择不交换。完成后请闭眼。"),
  troublemaker: cue("night-troublemaker", "捣蛋鬼请睁眼", "捣蛋鬼请睁眼。你可以选择两名其他玩家，交换他们的身份。不能选择自己，也不能查看牌面。完成后请闭眼。"),
  drunk: cue("night-drunk", "酒鬼请睁眼", "酒鬼请睁眼。请选择一张中央牌，与自己的身份交换。你不能查看新身份。完成后请闭眼。"),
  insomniac: cue("night-insomniac", "失眠者请睁眼", "失眠者请睁眼，查看自己当前的身份。确认后请闭眼。"),
};

const DISCUSSION_CUES: Record<number, VoiceCue> = {
  180: cue("discussion-180", "天亮了 · 三分钟讨论", "天亮了，请大家睁眼。现在开始三分钟自由讨论。不要展示自己的身份页面。讨论结束后进入投票。"),
  300: cue("discussion-300", "天亮了 · 五分钟讨论", "天亮了，请大家睁眼。现在开始五分钟自由讨论。不要展示自己的身份页面。讨论结束后进入投票。"),
  480: cue("discussion-480", "天亮了 · 八分钟讨论", "天亮了，请大家睁眼。现在开始八分钟自由讨论。不要展示自己的身份页面。讨论结束后进入投票。"),
};

const RESULT_CUES: Record<string, VoiceCue> = {
  "村庄阵营获胜": cue("results-village", "村庄阵营获胜", "投票结果揭晓，村庄阵营获胜。请查看最终身份和夜晚行动。房主可以发起下一局。"),
  "狼人阵营获胜": cue("results-werewolf", "狼人阵营获胜", "投票结果揭晓，狼人阵营获胜。请查看最终身份和夜晚行动。房主可以发起下一局。"),
  "皮匠独自获胜": cue("results-tanner", "皮匠独自获胜", "投票结果揭晓，皮匠独自获胜。请查看最终身份和夜晚行动。房主可以发起下一局。"),
  "皮匠与村庄阵营获胜": cue("results-tanner-village", "皮匠与村庄阵营获胜", "投票结果揭晓，皮匠与村庄阵营获胜。请查看最终身份和夜晚行动。房主可以发起下一局。"),
  "爪牙逆转获胜": cue("results-minion", "爪牙逆转获胜", "投票结果揭晓，爪牙逆转获胜。请查看最终身份和夜晚行动。房主可以发起下一局。"),
  "无人获胜": cue("results-none", "本局无人获胜", "投票结果揭晓，本局无人获胜。请查看最终身份和夜晚行动。房主可以发起下一局。"),
};

const GENERIC_RESULT = cue("results", "投票结果揭晓", "投票结果已经揭晓。请查看最终身份、夜晚行动和获胜玩家。房主可以发起下一局。");

export function voiceCueFor(view: RoomView): VoiceCue | null {
  let base: VoiceCue | null;
  if (view.phase === "lobby") base = LOBBY;
  else if (view.phase === "reveal") base = REVEAL;
  else if (view.phase === "night") base = view.currentNightRole ? NIGHT_CUES[view.currentNightRole] : null;
  else if (view.phase === "discussion") base = DISCUSSION_CUES[view.discussionSeconds] ?? DISCUSSION_CUES[300]!;
  else if (view.phase === "voting") base = VOTING;
  else base = (view.result?.headline && RESULT_CUES[view.result.headline]) || GENERIC_RESULT;

  // 同一房间的新一局必须重新播报；音频文件不变，只区分回合计次。
  return base ? { ...base, id: `${view.round}:${base.id}` } : null;
}
