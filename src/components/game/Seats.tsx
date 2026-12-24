import { Check, Crown, Skull, Vote, WifiOff, X } from "lucide-react";
import { ROLE_MAP, type PublicPlayer, type RoomView } from "@contracts/game";
import { RoleIcon } from "./RoleCard";

export function SeatGrid({
  view,
  selectable = false,
  selectedId,
  onSelect,
  showReady = false,
  onKick,
}: {
  view: RoomView;
  selectable?: boolean;
  selectedId?: string;
  onSelect?: (id: string) => void;
  showReady?: boolean;
  onKick?: (id: string) => void;
}) {
  const result = view.result;
  return (
    <div className="seat-grid">
      {view.players.map((player) => {
        const isSelf = player.id === view.selfId;
        const canSelect = selectable && !isSelf;
        const selected = selectedId === player.id;
        const content = (
          <>
            <div className="seat-topline">
              <span className="seat-number">{String(player.seat).padStart(2, "0")}</span>
              <span className="seat-badges">
                {player.isHost && <Crown className="size-4 text-[var(--gold)]" aria-label="房主" />}
                {!player.connected && <WifiOff className="size-4 text-[var(--danger)]" aria-label="暂时离线" />}
                {player.dead && <Skull className="size-4 text-[var(--danger)]" aria-label="被处决" />}
              </span>
            </div>
            <PlayerAvatar player={player} />
            <div className="seat-name-row">
              <strong>{player.name}</strong>{isSelf && <span>你</span>}
            </div>
            {showReady && (
              <span className={`ready-state ${player.ready ? "is-ready" : ""}`}>
                {player.ready ? <Check aria-hidden="true" /> : <span className="ready-dot" />}
                {player.ready ? "已准备" : "未准备"}
              </span>
            )}
            {view.phase === "voting" && (
              <span className={`vote-state ${player.voted ? "is-voted" : ""}`}>
                <Vote aria-hidden="true" />{player.voted ? "已投票" : "思考中"}
              </span>
            )}
            {result && player.currentRole && (
              <div className="revealed-role">
                <RoleIcon role={player.currentRole} className="size-6" />
                <strong>{ROLE_MAP[player.currentRole].name}</strong>
                {player.originalRole !== player.currentRole && player.originalRole && (
                  <small>起始：{ROLE_MAP[player.originalRole].name}</small>
                )}
                <span>{result.voteCounts[player.id] ?? 0} 票{player.winner ? " · 获胜" : ""}</span>
              </div>
            )}
          </>
        );
        return (
          <div className={`seat-wrap ${selected ? "is-selected" : ""} ${player.dead ? "is-dead" : ""}`} key={player.id}>
            {canSelect ? (
              <button className="player-seat player-seat-button" type="button" onClick={() => onSelect?.(player.id)} aria-pressed={selected}>
                {content}
              </button>
            ) : (
              <div className="player-seat">{content}</div>
            )}
            {onKick && view.isHost && !player.isHost && (
              <button className="kick-button" type="button" onClick={() => onKick(player.id)} aria-label={`移除 ${player.name}`} title={`移除 ${player.name}`}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PlayerAvatar({ player }: { player: PublicPlayer }) {
  return (
    <div className={`player-avatar ${player.connected ? "" : "is-offline"}`} aria-hidden="true">
      <span>{player.name.trim().slice(0, 1).toUpperCase()}</span>
    </div>
  );
}
