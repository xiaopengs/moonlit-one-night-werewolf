import { useState } from "react";
import { Check, Eye, MoonStar } from "lucide-react";
import { ROLE_MAP, type RoomView } from "@contracts/game";
import { PrivateRoleCard } from "./PrivateRoleCard";
import { CardBack, RoleIcon } from "./RoleCard";

type NightAction = "confirm" | "loneWolf" | "seerPlayer" | "seerCenter" | "robber" | "troublemaker" | "drunk";

export function NightStage({
  view,
  pending,
  onAction,
}: {
  view: RoomView;
  pending: boolean;
  onAction: (action: NightAction, targetIds?: string[], centerIndices?: number[]) => void;
}) {
  const [targets, setTargets] = useState<string[]>([]);
  const [center, setCenter] = useState<number[]>([]);
  const [seerMode, setSeerMode] = useState<"player" | "center">("player");
  const role = view.currentNightRole;

  if (!role) return null;
  const definition = ROLE_MAP[role];
  const active = view.canAct;

  const toggleTarget = (id: string, limit: number) => {
    setTargets((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      return limit === 1 ? [id] : [...current.slice(-(limit - 1)), id];
    });
  };
  const toggleCenter = (index: number, limit: number) => {
    setCenter((current) => {
      if (current.includes(index)) return current.filter((item) => item !== index);
      return limit === 1 ? [index] : [...current.slice(-(limit - 1)), index];
    });
  };

  return (
    <main className="game-main night-layout">
      <section className="night-progress" aria-label="夜晚行动顺序">
        {view.nightOrder.map((item, index) => (
          <div className={`night-step ${index === view.nightIndex ? "is-current" : ""} ${index < view.nightIndex ? "is-complete" : ""}`} key={item}>
            {index < view.nightIndex ? <Check aria-hidden="true" /> : <RoleIcon role={item} className="size-4" />}
            <span>{ROLE_MAP[item].name}</span>
          </div>
        ))}
      </section>

      <section className="night-hero">
        <div className="night-moon" aria-hidden="true"><MoonStar /></div>
        <p className="stage-kicker">
          第 {view.nightIndex + 1} / {view.nightOrder.length} 幕 · 请按主持提示行动
        </p>
        <h1>{definition.name}，请睁眼</h1>
        <p>{definition.ability}</p>
      </section>

      {!active ? (
        <section className="waiting-panel">
          <div className="waiting-orbit" aria-hidden="true"><span /><span /><span /></div>
          <h2>{view.selfReady ? "你的行动已完成" : "请保持安静，等待你的回合"}</h2>
          <p>{view.selfReady ? "身份与信息已记下。天亮前，不要向其他玩家展示页面。" : `当前由${definition.name}行动，其他玩家请闭眼等候。`}</p>
          <KnowledgePanel view={view} />
        </section>
      ) : (
        <section className="night-action-panel">
          {(role === "werewolf" || role === "minion" || role === "mason") && (
            <>
              <KnownPlayers view={view} emptyText={role === "werewolf" ? "没有发现狼同伴，你是场上唯一的狼人" : role === "minion" ? "场上没有狼人" : "你是唯一的守夜人"} />
              {role === "werewolf" && view.knowledge.knownPlayers.length === 0 ? (
                <>
                  <CenterPicker selected={center} onToggle={(index) => toggleCenter(index, 1)} />
                  <div className="action-row">
                    <button className="game-button secondary" type="button" disabled={pending} onClick={() => onAction("confirm")}>不查看，直接闭眼</button>
                    <button className="game-button primary" type="button" disabled={pending || center.length !== 1} onClick={() => onAction("loneWolf", [], center)}>查看所选中央牌</button>
                  </div>
                </>
              ) : (
                <button className="game-button primary" type="button" disabled={pending} onClick={() => onAction("confirm")}>我记住了，闭眼</button>
              )}
            </>
          )}

          {role === "seer" && (
            <>
              <div className="segmented-control" aria-label="预言家查看方式">
                <button type="button" className={seerMode === "player" ? "active" : ""} onClick={() => { setSeerMode("player"); setCenter([]); }}>查看一名玩家</button>
                <button type="button" className={seerMode === "center" ? "active" : ""} onClick={() => { setSeerMode("center"); setTargets([]); }}>查看两张中央牌</button>
              </div>
              {seerMode === "player" ? (
                <TargetPicker view={view} targets={targets} limit={1} onToggle={toggleTarget} />
              ) : (
                <CenterPicker selected={center} onToggle={(index) => toggleCenter(index, 2)} />
              )}
              <button
                className="game-button primary"
                type="button"
                disabled={pending || (seerMode === "player" ? targets.length !== 1 : center.length !== 2)}
                onClick={() => onAction(seerMode === "player" ? "seerPlayer" : "seerCenter", targets, center)}
              >确认查看</button>
            </>
          )}

          {role === "robber" && (
            <>
              <TargetPicker view={view} targets={targets} limit={1} onToggle={toggleTarget} />
              <div className="action-row">
                <button className="game-button secondary" type="button" disabled={pending} onClick={() => onAction("confirm")}>本夜不交换</button>
                <button className="game-button primary" type="button" disabled={pending || targets.length !== 1} onClick={() => onAction("robber", targets)}>交换并查看新身份</button>
              </div>
            </>
          )}

          {role === "troublemaker" && (
            <>
              <p className="selection-hint">选择两名其他玩家，已选 {targets.length} / 2</p>
              <TargetPicker view={view} targets={targets} limit={2} onToggle={toggleTarget} />
              <div className="action-row">
                <button className="game-button secondary" type="button" disabled={pending} onClick={() => onAction("confirm")}>本夜不交换</button>
                <button className="game-button primary" type="button" disabled={pending || targets.length !== 2} onClick={() => onAction("troublemaker", targets)}>交换这两人的身份</button>
              </div>
            </>
          )}

          {role === "drunk" && (
            <>
              <p className="selection-hint">必须选择一张中央牌与自己的身份交换，你不能查看新身份。</p>
              <CenterPicker selected={center} onToggle={(index) => toggleCenter(index, 1)} />
              <button className="game-button primary" type="button" disabled={pending || center.length !== 1} onClick={() => onAction("drunk", [], center)}>交换并闭眼</button>
            </>
          )}

          {role === "insomniac" && (
            <button className="game-button primary" type="button" disabled={pending} onClick={() => onAction("confirm")}>
              <Eye aria-hidden="true" />查看我当前的身份
            </button>
          )}
        </section>
      )}
    </main>
  );
}

function TargetPicker({
  view,
  targets,
  limit,
  onToggle,
}: {
  view: RoomView;
  targets: string[];
  limit: number;
  onToggle: (id: string, limit: number) => void;
}) {
  return (
    <div className="target-grid">
      {view.players.filter((player) => player.id !== view.selfId).map((player) => (
        <button
          key={player.id}
          type="button"
          className={`target-player ${targets.includes(player.id) ? "is-selected" : ""}`}
          aria-pressed={targets.includes(player.id)}
          onClick={() => onToggle(player.id, limit)}
        >
          <span>{player.name.slice(0, 1).toUpperCase()}</span>
          <strong>{player.name}</strong>
          {targets.includes(player.id) && <Check aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

function CenterPicker({ selected, onToggle }: { selected: number[]; onToggle: (index: number) => void }) {
  return (
    <div className="center-picker">
      {[0, 1, 2].map((index) => (
        <button key={index} type="button" onClick={() => onToggle(index)} aria-pressed={selected.includes(index)} aria-label={`选择中央 ${index + 1} 号位`}>
          <CardBack index={index} selected={selected.includes(index)} />
        </button>
      ))}
    </div>
  );
}

function KnownPlayers({ view, emptyText }: { view: RoomView; emptyText: string }) {
  return (
    <div className="known-players">
      <span>你看到的玩家</span>
      {view.knowledge.knownPlayers.length > 0 ? (
        <div>{view.knowledge.knownPlayers.map((player) => <strong key={player.id}>{player.name}</strong>)}</div>
      ) : (
        <p>{emptyText}</p>
      )}
      {view.knowledge.note && <p>{view.knowledge.note}</p>}
    </div>
  );
}

export function KnowledgePanel({ view }: { view: RoomView }) {
  const { knowledge } = view;
  const hasKnowledge = knowledge.knownPlayers.length > 0 || knowledge.viewedPlayer || knowledge.viewedCenter.length > 0 || knowledge.finalRole || knowledge.note;
  return (
    <div className="knowledge-panel">
      <div className="knowledge-heading"><Eye aria-hidden="true" /><h3>只有你知道的信息</h3></div>
      {view.selfOriginalRole && (
        <div className="knowledge-origin">
          <PrivateRoleCard role={view.selfOriginalRole} compact coverKey={`${view.round}-${view.selfId}-${view.phase}`} />
          <p><strong>你的起始身份</strong><span>可翻牌确认，离开后请盖上</span><span>最终阵营以天亮后的身份为准</span></p>
        </div>
      )}
      {!hasKnowledge ? (
        <p className="knowledge-empty">你没有额外夜晚信息。仔细听每个人的发言。</p>
      ) : (
        <div className="knowledge-facts">
          {knowledge.knownPlayers.length > 0 && <p><span>你已确认</span><strong>{knowledge.knownPlayers.map((player) => player.name).join("、")}</strong></p>}
          {knowledge.viewedPlayer && <p><span>{knowledge.viewedPlayer.name} · 预言家验到</span><strong>当时：{ROLE_MAP[knowledge.viewedPlayer.role].name}</strong></p>}
          {knowledge.viewedCenter.map((card) => <p key={card.index}><span>中央 {card.index + 1} 号位 · 预言家验到</span><strong>当时：{ROLE_MAP[card.role].name}</strong></p>)}
          {knowledge.finalRole && <p><span>你确认的新身份</span><strong>{ROLE_MAP[knowledge.finalRole].name}</strong></p>}
          {knowledge.note && <p className="knowledge-note">{knowledge.note}</p>}
        </div>
      )}
    </div>
  );
}
