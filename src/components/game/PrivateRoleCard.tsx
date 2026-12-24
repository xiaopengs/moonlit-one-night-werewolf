import { useState } from "react";
import { Eye, EyeOff, MoonStar } from "lucide-react";
import type { RoleId } from "@contracts/game";
import { RoleCard } from "./RoleCard";

interface CardState {
  key?: string | number;
  role: RoleId;
  concealed: boolean;
  covered: boolean;
}

export function PrivateRoleCard({
  role,
  compact = false,
  concealed = false,
  coverKey,
  onRevealRequest,
}: {
  role: RoleId;
  compact?: boolean;
  concealed?: boolean;
  coverKey?: string | number;
  onRevealRequest?: () => boolean;
}) {
  const [state, setState] = useState<CardState>({ key: coverKey, role, concealed, covered: true });
  const [hasFlipped, setHasFlipped] = useState(false);
  let current = state;
  if (state.key !== coverKey || state.role !== role) {
    current = { key: coverKey, role, concealed, covered: true };
    setState(current);
  } else if (concealed && !state.concealed) {
    current = { ...state, concealed: true, covered: true };
    setState(current);
  } else if (state.concealed !== concealed) {
    current = { ...state, concealed };
    setState(current);
  }
  const covered = current.covered;
  const toggleCard = () => {
    if (covered && onRevealRequest && !onRevealRequest()) return;
    setHasFlipped(true);
    setState({ ...current, covered: !covered });
  };
  const toggleLabel = covered ? "翻开身份牌" : "隐藏身份";

  return (
    <div className={`private-role ${compact ? "is-compact" : ""} ${covered ? "is-covered" : "is-revealed"} ${hasFlipped ? "has-flipped" : ""}`}>
      <button
        className="private-role-scene private-role-card-toggle"
        type="button"
        onClick={toggleCard}
        aria-label={`${toggleLabel}（点击牌面）`}
        aria-pressed={!covered}
        title={covered ? "点击查看自己的身份" : "点击隐藏，避免别人看到"}
      >
        <span className="private-role-inner">
          <span className="private-role-face private-role-front">
            <RoleCard role={role} compact={compact} />
          </span>
          <span className="private-role-face private-role-back">
            <span className="private-card-back" aria-hidden="true">
              <span className="private-card-star">✦</span>
              <MoonStar />
              <strong>月影</strong>
              <span>身份已隐藏</span>
            </span>
          </span>
        </span>
      </button>
      <button
        className="game-button secondary private-role-toggle"
        type="button"
        onClick={toggleCard}
        aria-label={toggleLabel}
        aria-pressed={!covered}
      >
        {covered ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
        {toggleLabel}
      </button>
    </div>
  );
}
