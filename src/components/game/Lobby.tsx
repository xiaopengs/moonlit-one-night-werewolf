import { useMemo, useState } from "react";
import { Check, Copy, Minus, Pencil, Plus, RotateCcw, UsersRound } from "lucide-react";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLE_DEFINITIONS,
  recommendedDeck,
  roleCounts,
  type RoleId,
  type RoomView,
} from "@contracts/game";
import type { VoiceJudgeController } from "@/game/useVoiceJudge";
import { LobbyAmbience } from "./MusicControl";
import { RoleIcon } from "./RoleCard";
import { SeatGrid } from "./Seats";
import { LobbyVoiceJudge } from "./VoiceJudgeControl";

export function Lobby({
  view,
  pending,
  onReady,
  onRename,
  onSettings,
  onDeck,
  onStart,
  onKick,
  onCopy,
  copied,
  voice,
}: {
  view: RoomView;
  voice: VoiceJudgeController;
  pending: { ready: boolean; rename: boolean; settings: boolean; deck: boolean; start: boolean };
  onReady: (ready: boolean) => void;
  onRename: (name: string) => Promise<void>;
  onSettings: (seconds: number) => void;
  onDeck: (deck: RoleId[]) => void;
  onStart: () => void;
  onKick: (id: string) => void;
  onCopy: () => void;
  copied: boolean;
}) {
  const deckKey = JSON.stringify([...view.deck].sort());
  const [draft, setDraft] = useState<RoleId[]>(view.deck);
  const [draftDeckKey, setDraftDeckKey] = useState(deckKey);
  if (draftDeckKey !== deckKey) {
    // 只在服务端牌组内容变化时同步；轮询返回同内容新数组不会覆盖正在编辑的草稿。
    setDraftDeckKey(deckKey);
    setDraft(view.deck);
  }
  const counts = useMemo(() => roleCounts(draft), [draft]);
  const expected = Math.max(MIN_PLAYERS, view.players.length) + 3;
  const valid = draft.length === expected && counts.werewolf === 2 && (counts.mason === 0 || counts.mason === 2);
  const dirty = JSON.stringify([...draft].sort()) !== JSON.stringify([...view.deck].sort());
  const self = view.players.find((player) => player.id === view.selfId);
  const allReady = view.players.every((player) => player.ready);
  const enoughPlayers = view.players.length >= MIN_PLAYERS && view.players.length <= MAX_PLAYERS;

  const adjust = (role: RoleId, delta: number) => {
    const definition = ROLE_DEFINITIONS.find((item) => item.id === role)!;
    if (delta > 0 && counts[role] < definition.max) setDraft((current) => [...current, role]);
    if (delta < 0 && counts[role] > 0) {
      setDraft((current) => {
        const index = current.lastIndexOf(role);
        return current.filter((_, itemIndex) => itemIndex !== index);
      });
    }
  };

  return (
    <main className="game-main lobby-layout">
      <section className="lobby-main">
        <div className="section-heading">
          <div>
            <p className="stage-kicker">房间 {view.code} · 第 {view.round + 1} 局</p>
            <h1>村庄正在集结</h1>
            <p>把房间码告诉朋友，所有人准备后即可开始。</p>
          </div>
          <button className="game-button secondary copy-invite" type="button" onClick={onCopy}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "邀请已复制" : "复制邀请"}
          </button>
        </div>

        <div className="room-code-banner">
          <span>房间码</span>
          <strong>{view.code}</strong>
          <small>{view.players.length} / {MAX_PLAYERS} 人</small>
        </div>

        <NicknameEditor view={view} saving={pending.rename} onRename={onRename} />
        <SeatGrid view={view} showReady onKick={view.isHost ? onKick : undefined} />
        <div className="lobby-ready-row">
          <div className="player-count-note"><UsersRound aria-hidden="true" /><span>{enoughPlayers ? "人数合适，可以开局" : `还需要 ${MIN_PLAYERS - view.players.length} 名玩家`}</span></div>
          {!view.isHost && (
            <button className={`game-button ${self?.ready ? "secondary" : "primary"}`} type="button" disabled={pending.ready} onClick={() => onReady(!self?.ready)}>
              {self?.ready ? "取消准备" : "我准备好了"}
            </button>
          )}
        </div>
      </section>

      <aside className="lobby-settings">
        <LobbyVoiceJudge voice={voice} />
        <LobbyAmbience />
        <section className="settings-section">
          <div className="settings-title"><span>讨论时长</span>{!view.isHost && <small>{Math.floor(view.discussionSeconds / 60)} 分钟</small>}</div>
          {view.isHost ? (
            <div className="segmented-control three">
              {[180, 300, 480].map((seconds) => (
                <button key={seconds} type="button" className={view.discussionSeconds === seconds ? "active" : ""} disabled={pending.settings} onClick={() => onSettings(seconds)}>
                  {seconds / 60} 分钟
                </button>
              ))}
            </div>
          ) : <p className="settings-readonly">讨论结束时自动进入投票，房主也可提前发起。</p>}
        </section>

        <section className="settings-section deck-section">
          <div className="settings-title">
            <span>本局牌组</span>
            <small className={draft.length === expected ? "valid-count" : "invalid-count"}>{draft.length} / {expected}</small>
          </div>
          {view.isHost ? (
            <>
              <div className="deck-editor">
                {ROLE_DEFINITIONS.map((role) => (
                  <div className="deck-role" key={role.id}>
                    <RoleIcon role={role.id} className="size-5" />
                    <span>{role.name}<small>{role.team === "werewolf" ? "狼人阵营" : role.team === "independent" ? "独立" : "村庄"}</small></span>
                    <div className="counter-control">
                      <button type="button" onClick={() => adjust(role.id, -1)} disabled={counts[role.id] === 0 || role.id === "werewolf"} aria-label={`减少${role.name}`}><Minus aria-hidden="true" /></button>
                      <strong>{counts[role.id]}</strong>
                      <button type="button" onClick={() => adjust(role.id, 1)} disabled={counts[role.id] >= role.max} aria-label={`增加${role.name}`}><Plus aria-hidden="true" /></button>
                    </div>
                  </div>
                ))}
              </div>
              {!valid && <p className="form-hint error-text">需正好 {expected} 张牌、两张狼人，守夜人须成对。</p>}
              {dirty && <p className="form-hint">牌组已修改，保存后才能用于开局。</p>}
              <div className="deck-actions">
                <button className="game-button text-button" type="button" onClick={() => setDraft(recommendedDeck(view.players.length))}><RotateCcw aria-hidden="true" />推荐配置</button>
                <button className="game-button secondary small" type="button" disabled={!dirty || !valid || pending.deck} onClick={() => onDeck(draft)}>{pending.deck ? "保存中…" : "保存牌组"}</button>
              </div>
            </>
          ) : (
            <div className="deck-summary">
              {ROLE_DEFINITIONS.filter((role) => counts[role.id] > 0).map((role) => (
                <div key={role.id}><RoleIcon role={role.id} className="size-4" /><span>{role.name}</span><strong>× {counts[role.id]}</strong></div>
              ))}
            </div>
          )}
        </section>

        {view.isHost && (
          <button
            className="game-button primary start-game"
            type="button"
            disabled={!enoughPlayers || !allReady || dirty || pending.start}
            onClick={onStart}
          >
            {pending.start ? "正在发牌…" : allReady ? "开始这一夜" : "等待玩家准备"}
          </button>
        )}
      </aside>
    </main>
  );
}

function NicknameEditor({ view, saving, onRename }: { view: RoomView; saving: boolean; onRename: (name: string) => Promise<void> }) {
  const self = view.players.find((player) => player.id === view.selfId);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(self?.name ?? "");
  const [formError, setFormError] = useState("");

  const openEditor = () => {
    setDraftName(self?.name ?? "");
    setFormError("");
    setEditing(true);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName) return setFormError("请输入昵称");
    if (cleanName.length > 12) return setFormError("昵称最多 12 个字符");
    const duplicate = view.players.some((player) =>
      player.id !== view.selfId && player.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase(),
    );
    if (duplicate) return setFormError("这个昵称已被使用，请换一个");
    if (cleanName === self?.name) {
      setEditing(false);
      return;
    }
    try {
      await onRename(cleanName);
      setFormError("");
      setEditing(false);
    } catch {
      // The room controller displays connection and server validation errors.
    }
  };

  if (!editing) {
    return (
      <div className="nickname-editor">
        <div><span>我的昵称</span><strong>{self?.name}</strong></div>
        <button className="game-button text-button nickname-edit-button" type="button" onClick={openEditor}>
          <Pencil aria-hidden="true" />修改昵称
        </button>
      </div>
    );
  }

  return (
    <form className="nickname-editor is-editing" onSubmit={submit} noValidate>
      <label htmlFor="lobby-nickname">我的昵称</label>
      <div className="nickname-form-fields">
        <input
          id="lobby-nickname"
          className="game-input"
          value={draftName}
          onChange={(event) => { setDraftName(event.target.value); setFormError(""); }}
          maxLength={12}
          autoComplete="nickname"
          autoFocus
          disabled={saving}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !saving) setEditing(false);
          }}
        />
        <button className="game-button primary small" type="submit" disabled={saving}>{saving ? "保存中…" : "保存"}</button>
        <button className="game-button text-button" type="button" disabled={saving} onClick={() => setEditing(false)}>取消</button>
      </div>
      {formError ? <p className="form-error" role="alert">{formError}</p> : <p className="form-hint">1–12 个字符，不能与其他玩家重名；开局后不可修改。</p>}
    </form>
  );
}
