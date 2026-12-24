import {
  ArrowLeftRight,
  Crosshair,
  Eye,
  House,
  Moon,
  MoonStar,
  Repeat2,
  Shield,
  Skull,
  UsersRound,
  Wine,
} from "lucide-react";
import { ROLE_MAP, TEAM_LABEL, type RoleId } from "@contracts/game";

const icons = {
  werewolf: MoonStar,
  minion: Shield,
  mason: UsersRound,
  seer: Eye,
  robber: Repeat2,
  troublemaker: ArrowLeftRight,
  drunk: Wine,
  insomniac: Moon,
  villager: House,
  hunter: Crosshair,
  tanner: Skull,
} satisfies Record<RoleId, typeof Moon>;

export function RoleIcon({ role, className = "size-6" }: { role: RoleId; className?: string }) {
  const Icon = icons[role];
  return <Icon className={className} strokeWidth={1.5} aria-hidden="true" />;
}

export function RoleCard({
  role,
  compact = false,
  className = "",
}: {
  role: RoleId;
  compact?: boolean;
  className?: string;
}) {
  const definition = ROLE_MAP[role];
  return (
    <article className={`role-card role-${definition.team} ${compact ? "role-card-compact" : ""} ${className}`}>
      <div className="role-card-ornament" aria-hidden="true">✦</div>
      <RoleIcon role={role} className={compact ? "size-8" : "size-12"} />
      <div className="min-w-0 text-center">
        <p className="role-english">{definition.english}</p>
        <h3 className={compact ? "role-name-compact" : "role-name"}>{definition.name}</h3>
        <p className={`team-label team-${definition.team}`}>{TEAM_LABEL[definition.team]}</p>
      </div>
      {!compact && (
        <>
          <div className="role-divider" aria-hidden="true" />
          <p className="role-ability">{definition.ability}</p>
        </>
      )}
    </article>
  );
}

export function CardBack({ index, selected = false }: { index: number; selected?: boolean }) {
  return (
    <div className={`card-back ${selected ? "card-back-selected" : ""}`}>
      <MoonStar className="size-8" strokeWidth={1.2} aria-hidden="true" />
      <span>中央 {index + 1}</span>
    </div>
  );
}
