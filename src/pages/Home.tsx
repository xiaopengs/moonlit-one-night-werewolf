import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Eye,
  Copy,
  LogOut,
  MoonStar,
  RotateCcw,
  Sparkles,
  UsersRound,
  Vote,
  X,
} from "lucide-react";
import "../App.css";
import { HostResetControl } from "@/components/game/HostResetControl";
import { Lobby } from "@/components/game/Lobby";
import { MusicControl } from "@/components/game/MusicControl";
import { PrivateRoleCard } from "@/components/game/PrivateRoleCard";
import { KnowledgePanel, NightStage } from "@/components/game/NightStage";
import { RoleCard, RoleIcon } from "@/components/game/RoleCard";
import { RulesDialog } from "@/components/game/RulesDialog";
import { SeatGrid } from "@/components/game/Seats";
import { VoiceJudgeControl } from "@/components/game/VoiceJudgeControl";
import { audio } from "@/game/audio";
import { inviteCodeFromHash, useRoom } from "@/game/useRoom";
import { useVoiceJudge, type VoiceJudgeController } from "@/game/useVoiceJudge";
import { ROLE_MAP, type RoleId, type RoomView } from "@contracts/game";

export default function Home() {
  const room = useRoom();
  const [rulesOpen, setRulesOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const voice = useVoiceJudge(room.homeVisible ? null : room.view);
  const currentPhase = room.view?.phase;
  const previousPhase = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (room.session && !room.homeVisible) {
      window.history.replaceState(null, "", `${window.location.pathname}#room=${room.session.code}`);
    } else if (room.homeVisible) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [room.session, room.homeVisible]);

  useEffect(() => {
    if (!currentPhase) return;
    audio.setPhase(currentPhase);
    if (previousPhase.current && previousPhase.current !== currentPhase) {
      if (currentPhase === "night" || currentPhase === "reveal") audio.sfx("night");
      else if (currentPhase === "results") audio.sfx("win");
      else audio.sfx("card");
    }
    previousPhase.current = currentPhase;
  }, [currentPhase]);

  const copyInvite = async () => {
    if (!room.view) return;
    const link = `${window.location.origin}${window.location.pathname}#room=${room.view.code}`;
    const text = `来和我玩《月影一夜狼人》！房间码 ${room.view.code}\n${link}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`app-shell phase-${room.view?.phase ?? "home"}`}>
      <div className="ambient-sky" aria-hidden="true"><span className="sky-moon" /><span className="star-field" /><span className="village-silhouette" /></div>
      <SiteHeader
        view={room.homeVisible ? null : room.view}
        voice={voice}
        onRules={() => setRulesOpen(true)}
        onExit={() => room.actions.exit()}
        exiting={room.pending.exit}
      />

      {!room.homeVisible && room.reconnecting ? (
        <main className="reconnect-screen"><MoonStar aria-hidden="true" /><h1>正在找回你的座位</h1><p>月光还记得你的名字。</p></main>
      ) : room.homeVisible || !room.view ? (
        <Landing
          pending={room.pending.entry}
          retrying={room.entryRetrying}
          error={room.error}
          resumeName={room.homeVisible ? room.session?.name : undefined}
          onResume={() => { void audio.start(); room.actions.resume(); }}
          onCreate={(name) => { room.clearError(); audio.setPhase("lobby"); void audio.start(); room.actions.create(name); }}
          onJoin={(code, name) => { room.clearError(); audio.setPhase("lobby"); void audio.start(); room.actions.join(code, name); }}
        />
      ) : (
        <GameScreen view={room.view} room={room} voice={voice} copied={copied} onCopy={copyInvite} />
      )}

      {!room.homeVisible && room.offline && room.view && <div className="connection-banner" role="status">连接不稳定，正在尝试重新同步房间…</div>}
      {!room.homeVisible && room.error && room.view && (
        <div className="error-toast" role="alert"><span>{room.error}</span><button type="button" onClick={room.clearError} aria-label="关闭提示"><X aria-hidden="true" /></button></div>
      )}
      <RulesDialog open={rulesOpen} onOpenChange={setRulesOpen} />
    </div>
  );
}

function SiteHeader({ view, voice, onRules, onExit, exiting }: { view: RoomView | null; voice: VoiceJudgeController; onRules: () => void; onExit: () => void; exiting: boolean }) {
  const canLeave = view?.phase === "lobby" || view?.phase === "results";
  const exitLabel = canLeave ? "退出房间" : "暂离房间";
  return (
    <header className="site-header">
      <div className="brand" aria-label="月影一夜狼人">
        <span className="brand-mark"><MoonStar aria-hidden="true" /></span>
        <span><strong>月影</strong><small>ONE NIGHT</small></span>
      </div>
      <div className="header-actions">
        {view && <span className={`phase-pill phase-${view.phase}`}>{phaseLabel(view)}</span>}
        {view && <VoiceJudgeControl voice={voice} />}
        <MusicControl />
        <button className="icon-button" type="button" onClick={onRules} aria-label="查看规则" title="查看规则"><BookOpen aria-hidden="true" /></button>
        {view && <button className="exit-button" type="button" onClick={onExit} disabled={exiting} aria-label={exitLabel} title={canLeave ? "退出当前房间并清除本设备座位" : "暂时返回首页，可从本设备重新进入"}><LogOut aria-hidden="true" /><span>{exiting ? "退出中" : exitLabel}</span></button>}
      </div>
    </header>
  );
}

function phaseLabel(view: RoomView) {
  const labels = { lobby: "等待开局", reveal: "查看身份", night: "夜晚", discussion: "讨论", voting: "投票", results: "结算" };
  return `${labels[view.phase]} · ${view.code}`;
}

function Landing({ pending, retrying, error, resumeName, onResume, onCreate, onJoin }: { pending: boolean; retrying: boolean; error: string; resumeName?: string; onResume: () => void; onCreate: (name: string) => void; onJoin: (code: string, name: string) => void }) {
  const [mode, setMode] = useState<"create" | "join">(inviteCodeFromHash() ? "join" : "create");
  const [name, setName] = useState("");
  const [code, setCode] = useState(inviteCodeFromHash);
  const [formError, setFormError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return setFormError("先给自己起一个村庄昵称");
    if (cleanName.length > 12) return setFormError("昵称最多 12 个字符");
    if (mode === "join" && !/^[A-Z2-9]{6}$/.test(code)) return setFormError("请输入 6 位房间码");
    setFormError("");
    if (mode === "create") onCreate(cleanName);
    else onJoin(code, cleanName);
  };

  return (
    <main className="landing">
      <section className="landing-copy">
        <div className="landing-meta"><span>3–10 人</span><i /><span>无需法官</span><i /><span>约 10 分钟</span></div>
        <h1>只此一夜，<br /><em>谁在说谎？</em></h1>
        <p className="landing-lead">身份会在黑夜里悄然交换。天亮以后，你只有一段讨论、一次投票，找出藏在村庄里的狼人。</p>
        <div className="landing-features">
          <div><MoonStar aria-hidden="true" /><span><strong>完整夜晚引导</strong><small>每个身份单独行动</small></span></div>
          <div><UsersRound aria-hidden="true" /><span><strong>房间码联机</strong><small>手机电脑都能加入</small></span></div>
          <div><Sparkles aria-hidden="true" /><span><strong>氛围音乐</strong><small>不盖住发言与讨论</small></span></div>
        </div>
      </section>

      <section className="entry-panel">
        <div className="entry-moon" aria-hidden="true"><MoonStar /></div>
        <div className="entry-heading"><span>今夜入村</span><h2>{mode === "create" ? "创建一场新游戏" : "加入朋友的村庄"}</h2><p>无需注册，昵称就是你的座位。</p></div>
        {resumeName && (
          <button className="game-button secondary resume-button" type="button" onClick={onResume}>
            回到本局 · {resumeName}<ArrowRight aria-hidden="true" />
          </button>
        )}
        <div className="entry-tabs" role="tablist" aria-label="创建或加入房间">
          <button type="button" role="tab" aria-selected={mode === "create"} className={mode === "create" ? "active" : ""} onClick={() => { setMode("create"); setFormError(""); }}>创建房间</button>
          <button type="button" role="tab" aria-selected={mode === "join"} className={mode === "join" ? "active" : ""} onClick={() => { setMode("join"); setFormError(""); }}>加入房间</button>
        </div>
        <form onSubmit={submit} noValidate>
          <label className="field-label" htmlFor="nickname">你的昵称</label>
          <input id="nickname" className="game-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={12} placeholder="例如：北巷" autoComplete="nickname" />
          {mode === "join" && (
            <>
              <label className="field-label" htmlFor="room-code">房间码</label>
              <input id="room-code" className="game-input room-code-input" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6))} placeholder="输入 6 位房间码" autoCapitalize="characters" />
            </>
          )}
          {(formError || error) && <p className="form-error" role="alert">{formError || error}</p>}
          <button className="game-button primary entry-submit" type="submit" disabled={pending}>
            {pending ? retrying ? "服务唤醒中，正在重试…" : "正在进入村庄…" : error ? mode === "create" ? "重新连接并创建" : "重新连接并加入" : mode === "create" ? "创建村庄" : "加入村庄"}
            {!pending && <ArrowRight aria-hidden="true" />}
          </button>
        </form>
        <p className="entry-note"><Check aria-hidden="true" />断线后可从原设备回到座位</p>
      </section>
      <p className="landing-footnote">建议围坐在一起，或通过语音通话进行讨论</p>
    </main>
  );
}

type RoomController = ReturnType<typeof useRoom>;

function GameScreen({ view, room, voice, copied, onCopy }: { view: RoomView; room: RoomController; voice: VoiceJudgeController; copied: boolean; onCopy: () => void }) {
  let screen: React.ReactNode;
  if (view.phase === "lobby") {
    screen = <Lobby view={view} voice={voice} pending={room.pending} onReady={room.actions.ready} onRename={room.actions.rename} onSettings={room.actions.settings} onDeck={room.actions.deck} onStart={room.actions.start} onKick={room.actions.kick} onCopy={onCopy} copied={copied} />;
  } else if (view.phase === "reveal") {
    screen = <RevealScreen key={view.round} view={view} voice={voice} pending={room.pending.acknowledge} onAcknowledge={room.actions.acknowledge} />;
  } else if (view.phase === "night") {
    screen = <NightStage key={`${view.round}-${view.nightIndex}`} view={view} pending={room.pending.night} onAction={room.actions.night} />;
  } else if (view.phase === "discussion") {
    screen = <DiscussionScreen view={view} pending={room.pending.vote} onStartVote={room.actions.startVote} />;
  } else if (view.phase === "voting") {
    screen = <VotingScreen view={view} pending={room.pending.vote} onVote={room.actions.vote} />;
  } else {
    screen = <ResultsScreen view={view} pending={room.pending.end} onRematch={room.actions.rematch} onLobby={room.actions.lobby} onCopy={onCopy} copied={copied} />;
  }
  return (
    <>
      {view.isHost && view.phase !== "lobby" && view.phase !== "results" && (
        <div className="host-reset-bar">
          <span>房主控制 · 重置后所有人保留座位</span>
          <HostResetControl pending={room.pending.reset} onReset={room.actions.reset} />
        </div>
      )}
      {screen}
    </>
  );
}

function RevealScreen({ view, voice, pending, onAcknowledge }: { view: RoomView; voice: VoiceJudgeController; pending: boolean; onAcknowledge: () => void }) {
  const self = view.players.find((player) => player.id === view.selfId);
  const confirmed = view.players.filter((player) => player.hasViewedRole).length;
  const [hasRevealed, setHasRevealed] = useState(false);
  if (!view.selfOriginalRole) return null;
  const narrationFinished = voice.status === "ended";
  const requestReveal = () => {
    if (voice.status === "playing" || narrationFinished) {
      setHasRevealed(true);
      return true;
    }
    void voice.toggle();
    return false;
  };
  const acknowledge = () => {
    if (!hasRevealed || !narrationFinished || pending) return;
    audio.sfx("card");
    onAcknowledge();
  };
  const primaryLabel = narrationFinished
    ? hasRevealed ? "确认已记住，盖上身份" : "先翻开身份牌"
    : voice.status === "playing" ? "主持播报中，请听完"
      : voice.status === "paused" ? "继续主持语音"
        : voice.status === "waiting" ? `立即播放主持 · ${voice.waitSeconds} 秒等待可跳过`
          : voice.status === "error" ? "重试主持语音" : "播放主持语音";
  const guidance = narrationFinished
    ? hasRevealed ? "主持播报已完成，确认后会自动隐藏身份" : "主持播报已完成，点击牌面翻开自己的身份"
    : voice.status === "playing" ? "可以边听边翻牌，播完后才能确认进入下一步"
      : "盖牌时不能直接跳过；请先播放并听完主持提示";
  return (
    <main className="game-main reveal-layout">
      <section className="reveal-copy">
        <p className="stage-kicker">第 {view.round} 局 · {view.round > 1 ? "已优先避开近期身份" : "身份已秘密发放"}</p>
        <h1>天亮之前，<br />记住你是谁</h1>
        <p>这张牌是你的<strong>起始身份</strong>。先听主持播报，再翻牌查看；最终胜负以天亮时的身份为准。</p>
        <div className="reveal-progress"><span style={{ width: `${confirmed / view.players.length * 100}%` }} /><small>{confirmed} / {view.players.length} 人已确认</small></div>
      </section>
      <section className="reveal-card-area">
        <PrivateRoleCard
          role={view.selfOriginalRole}
          concealed={self?.hasViewedRole}
          coverKey={`${view.round}-${view.selfId}`}
          onRevealRequest={requestReveal}
        />
        {self?.hasViewedRole ? (
          <div className="confirmed-message"><Check aria-hidden="true" /><span>已确认并盖牌，等待其他玩家</span></div>
        ) : (
          <button
            className="game-button primary"
            type="button"
            disabled={pending || (narrationFinished ? !hasRevealed : voice.status === "playing")}
            onClick={narrationFinished ? acknowledge : () => void voice.toggle()}
          >{pending ? "正在确认…" : primaryLabel}</button>
        )}
        <p className={`privacy-note ${voice.error ? "reveal-voice-error" : ""}`} role="status">{voice.error || guidance}</p>
      </section>
    </main>
  );
}

function useRemaining(endsAt?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [endsAt]);
  return endsAt ? Math.max(0, endsAt - now) : 0;
}

function DiscussionScreen({ view, pending, onStartVote }: { view: RoomView; pending: boolean; onStartVote: () => void }) {
  const remaining = useRemaining(view.discussionEndsAt);
  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return (
    <main className="game-main discussion-layout">
      <section className="discussion-main">
        <p className="stage-kicker">天亮了 · 自由讨论</p>
        <h1>回忆这一夜，<br />谁的故事对不上？</h1>
        <div className="countdown" aria-label={`剩余 ${minutes} 分 ${seconds} 秒`}><Clock3 aria-hidden="true" /><strong>{String(minutes).padStart(2, "0")}<i>:</i>{String(seconds).padStart(2, "0")}</strong><span>剩余讨论时间</span></div>
        <p className="discussion-tip">可以坦白、试探或撒谎，但不要展示自己的身份页面。倒计时结束会自动进入投票。</p>
        {view.isHost ? (
          <button className="game-button primary" type="button" disabled={pending} onClick={() => { audio.sfx("vote"); onStartVote(); }}><Vote aria-hidden="true" />提前结束讨论，发起投票</button>
        ) : <p className="host-waiting">房主可提前发起投票</p>}
      </section>
      <aside className="discussion-side"><KnowledgePanel view={view} /></aside>
      <section className="discussion-seats"><SeatGrid view={view} /></section>
    </main>
  );
}

function VotingScreen({ view, pending, onVote }: { view: RoomView; pending: boolean; onVote: (id: string) => void }) {
  const [selected, setSelected] = useState<string>();
  const self = view.players.find((player) => player.id === view.selfId);
  const votedCount = view.players.filter((player) => player.voted).length;
  return (
    <main className="game-main voting-layout">
      <section className="voting-heading">
        <p className="stage-kicker">最终投票 · {votedCount} / {view.players.length} 已提交</p>
        <h1>{self?.voted ? "你的票已封存" : "这一票，投给谁？"}</h1>
        <p>{self?.voted ? "所有玩家提交后，将自动揭晓身份与胜负。" : "不能投自己，提交后不可更改。最高票相同则并列处决。"}</p>
      </section>
      <SeatGrid view={view} selectable={!self?.voted} selectedId={selected} onSelect={setSelected} />
      {!self?.voted && (
        <div className="vote-submit-bar">
          <span>{selected ? `投票给 ${view.players.find((player) => player.id === selected)?.name}` : "先选择一名玩家"}</span>
          <button className="game-button primary" type="button" disabled={!selected || pending} onClick={() => { if (selected) { audio.sfx("vote"); onVote(selected); } }}>确认投票<ChevronRight aria-hidden="true" /></button>
        </div>
      )}
      {self?.voted && <div className="voted-seal"><Check aria-hidden="true" /><span>已投票 · 等待其他玩家</span></div>}
    </main>
  );
}

function ResultsScreen({ view, pending, onRematch, onLobby, onCopy, copied }: { view: RoomView; pending: boolean; onRematch: () => void; onLobby: () => void; onCopy: () => void; copied: boolean }) {
  const result = view.result;
  if (!result) return null;
  const selfWon = result.winnerIds.includes(view.selfId);
  return (
    <main className="game-main results-layout">
      <section className="results-heading">
        <p className="stage-kicker">第 {view.round} 局 · 胜负揭晓</p>
        <h1>{result.headline}</h1>
        <p className={selfWon ? "personal-result is-winner" : "personal-result"}>{selfWon ? "你在获胜之列，漂亮的一夜。" : "这一夜不属于你，下局再换一种说法。"}</p>
      </section>
      <SeatGrid view={view} />
      {view.knowledge.seerResolution && (
        <section className="seer-resolution" aria-label="预言家验牌结果">
          <div className="seer-resolution-heading">
            <Eye aria-hidden="true" />
            <div><h2>预言家验牌结果</h2><p>验到的是查看当时的牌，最后是夜晚所有交换完成后的身份。</p></div>
          </div>
          <div className="seer-resolution-grid">
            {view.knowledge.seerResolution.player && (
              <SeerResolutionCard
                label={`${view.knowledge.seerResolution.player.name}的身份`}
                viewedRole={view.knowledge.seerResolution.player.viewedRole}
                finalRole={view.knowledge.seerResolution.player.finalRole}
              />
            )}
            {view.knowledge.seerResolution.center.map((card) => (
              <SeerResolutionCard key={card.index} label={`中央 ${card.index + 1} 号位`} viewedRole={card.viewedRole} finalRole={card.finalRole} />
            ))}
          </div>
        </section>
      )}
      <section className="center-reveal">
        <h2>中央身份牌</h2>
        <div>{view.centerRoles?.map((role, index) => <div key={`${role}-${index}`}><span>中央 {index + 1}</span><RoleCard role={role} compact /></div>)}</div>
      </section>
      <section className="result-log">
        <h2>这一夜发生了什么</h2>
        {result.actionLog.length > 0 ? <ol>{result.actionLog.map((line, index) => <li key={`${line}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><p>{line}</p></li>)}</ol> : <p>这是一个平静的夜晚，没有额外行动记录。</p>}
        <div className="vote-breakdown">{view.players.map((player) => <span key={player.id}>{player.name} → {player.voteFor ? view.players.find((target) => target.id === player.voteFor)?.name : "未投票"}</span>)}</div>
      </section>
      <div className="results-actions">
        {view.isHost ? (
          <>
            <button className="game-button primary" type="button" disabled={pending} onClick={onRematch}><RotateCcw aria-hidden="true" />原班人马，换身份再来一局</button>
            <button className="game-button secondary" type="button" disabled={pending} onClick={onLobby}>返回房间调整牌组</button>
          </>
        ) : <p className="host-waiting">等待房主发起下一局</p>}
        <button className="game-button text-button" type="button" onClick={onCopy}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? "邀请已复制" : "邀请新朋友"}</button>
      </div>
    </main>
  );
}

function SeerResolutionCard({ label, viewedRole, finalRole }: { label: string; viewedRole: RoleId; finalRole: RoleId }) {
  return (
    <article className="seer-resolution-card">
      <h3>{label}</h3>
      <div className="seer-role-comparison">
        <div><RoleIcon role={viewedRole} className="size-6" /><span>验到</span><strong>{ROLE_MAP[viewedRole].name}</strong></div>
        <ChevronRight aria-hidden="true" />
        <div><RoleIcon role={finalRole} className="size-6" /><span>最后</span><strong>{ROLE_MAP[finalRole].name}</strong></div>
      </div>
      <p>{viewedRole === finalRole ? "这张牌之后没有再变化。" : "这张牌在你查看后被交换了。"}</p>
    </article>
  );
}
