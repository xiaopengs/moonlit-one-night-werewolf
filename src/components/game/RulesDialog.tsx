import { BookOpen, Eye, MessageCircle, Vote } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROLE_DEFINITIONS, TEAM_LABEL } from "@contracts/game";
import { RoleIcon } from "./RoleCard";

export function RulesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rules-dialog" showCloseButton>
        <DialogHeader className="pr-8 text-left">
          <div className="mb-2 flex items-center gap-2 text-[var(--gold)]">
            <BookOpen className="size-5" aria-hidden="true" />
            <span className="text-sm tracking-[0.2em]">村庄规则手册</span>
          </div>
          <DialogTitle className="font-serif text-3xl font-medium text-[var(--ink)]">一夜之后，只投一次</DialogTitle>
          <DialogDescription className="text-base leading-7 text-[var(--muted-ink)]">
            支持 3–10 人，无需法官。身份可能在夜晚改变，胜负以天亮后的最终身份为准。
          </DialogDescription>
        </DialogHeader>

        <div className="rules-scroll">
          <section className="rules-section">
            <h3>一局怎么走</h3>
            <div className="rules-steps">
              <div><Eye aria-hidden="true" /><strong>查看身份</strong><p>牌组为玩家人数加三张中央牌。每人私密查看自己的起始身份。</p></div>
              <div><MessageCircle aria-hidden="true" /><strong>夜晚与讨论</strong><p>牌组包含的夜晚角色全部按顺序主持，即使角色留在中央也不例外。完成行动后自由讨论，不要展示自己的页面。</p></div>
              <div><Vote aria-hidden="true" /><strong>同时投票</strong><p>每人投一名其他玩家，提交后不可更改。得票最多且超过一票的玩家被处决。</p></div>
            </div>
          </section>

          <section className="rules-section">
            <h3>胜负与特殊情况</h3>
            <ul className="rules-list">
              <li>至少一名狼人被处决，村庄阵营获胜；皮匠同时被处决时，两者共同获胜。</li>
              <li>场上有狼人且没有狼人被处决，狼人阵营获胜；但皮匠被处决时狼人阵营不获胜。</li>
              <li>若所有狼人牌都在中央，村庄必须在无人被处决时才获胜。</li>
              <li>最高票平票时，并列者都被处决；若没有人获得超过一票，则无人被处决。</li>
              <li>猎人被处决时，其投票目标也被处决。爪牙即使被处决，仍可与狼人共同获胜。</li>
              <li>无狼人在场时，爪牙需存活且至少一名其他玩家被处决才能单独逆转获胜。</li>
            </ul>
          </section>

          <section className="rules-section">
            <h3>角色图鉴</h3>
            <div className="rules-roles">
              {ROLE_DEFINITIONS.map((role) => (
                <details key={role.id} className="role-rule">
                  <summary>
                    <RoleIcon role={role.id} className="size-5" />
                    <span>{role.name}</span>
                    <small className={`team-${role.team}`}>{TEAM_LABEL[role.team]}</small>
                  </summary>
                  <p>{role.ability}</p>
                  <p className="text-[var(--muted-ink)]">{role.tip}</p>
                </details>
              ))}
            </div>
          </section>
          <p className="rules-footnote">采用经典基础角色规则；为保证节奏清晰，本版本未加入化身角色与扩展包。</p>
          <p className="rules-footnote music-credit">
            氛围音乐：<a href="https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100162&amp;Search=Search" target="_blank" rel="noreferrer">Meditation Impromptu 02</a> · Kevin MacLeod（incompetech.com）· <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>。已调整播放响度。
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
