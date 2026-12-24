import { useCallback, useEffect, useMemo, useState } from "react";
import { trpc } from "@/providers/trpc";
import type { RoomView, SessionCredentials } from "@contracts/game";

const STORAGE_KEY = "moonlit-onuw-session-v1";

function loadSession(): SessionCredentials | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as SessionCredentials;
    if (!value.code || !value.playerId || !value.token || !value.name) return null;
    return value;
  } catch {
    return null;
  }
}

export function inviteCodeFromHash(): string {
  const match = window.location.hash.match(/room=([A-Z2-9]{6})/i);
  return match?.[1]?.toUpperCase() ?? "";
}

type RequestError = {
  message: string;
  data?: { httpStatus?: number } | null;
};

function canRetryConnection(error: RequestError) {
  const status = error.data?.httpStatus;
  return status === undefined || status >= 500;
}

function readableError(error: RequestError) {
  const status = error.data?.httpStatus;
  if (status === undefined) return "暂时连不上房间服务。请检查网络；若页面刚打开，服务可能正在唤醒，请稍后重试。";
  if (status >= 500) return "房间服务暂时不可用，请稍后重试。";
  return /[\u3400-\u9fff]/.test(error.message) ? error.message : "操作未完成，请刷新页面后重试。";
}

const entryRetry = {
  retry: (failureCount: number, error: RequestError) => failureCount < 2 && canRetryConnection(error),
  retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 4000),
};

export function useRoom() {
  const [session, setSession] = useState<SessionCredentials | null>(loadSession);
  const [view, setView] = useState<RoomView | null>(null);
  const [homeVisible, setHomeVisible] = useState(false);
  const [error, setError] = useState("");
  const utils = trpc.useUtils();

  const acceptSession = useCallback((credentials: SessionCredentials, nextView: RoomView) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(credentials));
    setSession(credentials);
    setView(nextView);
    setHomeVisible(false);
    setError("");
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setView(null);
    setHomeVisible(false);
    setError("");
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const sync = trpc.room.sync.useQuery(session as SessionCredentials, {
    enabled: Boolean(session),
    refetchInterval: 1500,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  /* eslint-disable react-hooks/set-state-in-effect --
     React Query 是外部订阅；这里仅在响应或错误到达后同步房间与提示状态。 */
  useEffect(() => {
    if (sync.data) {
      setView(sync.data);
      setError("");
    }
  }, [sync.data]);

  useEffect(() => {
    if (!sync.error) return;
    const message = sync.error.message;
    if (message.includes("座位凭证已失效") || message.includes("房间不存在")) {
      clearSession();
      setError(message);
      return;
    }
    setError(readableError(sync.error));
  }, [sync.error, clearSession]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const refresh = useCallback(() => {
    void utils.room.sync.invalidate();
  }, [utils]);

  const mutationOptions = {
    onSuccess: (nextView: RoomView) => {
      setView(nextView);
      setError("");
      refresh();
    },
    onError: (cause: RequestError) => setError(readableError(cause)),
  };

  const createMutation = trpc.room.create.useMutation({
    ...entryRetry,
    onSuccess: ({ session: credentials, view: nextView }) => acceptSession(credentials, nextView),
    onError: (cause) => setError(readableError(cause)),
  });
  const joinMutation = trpc.room.join.useMutation({
    ...entryRetry,
    onSuccess: ({ session: credentials, view: nextView }) => acceptSession(credentials, nextView),
    onError: (cause) => setError(readableError(cause)),
  });
  const renameMutation = trpc.room.rename.useMutation({
    ...entryRetry,
    onSuccess: ({ session: credentials, view: nextView }) => acceptSession(credentials, nextView),
    onError: (cause) => setError(readableError(cause)),
  });
  const readyMutation = trpc.room.ready.useMutation(mutationOptions);
  const settingsMutation = trpc.room.settings.useMutation(mutationOptions);
  const deckMutation = trpc.room.deck.useMutation(mutationOptions);
  const kickMutation = trpc.room.kick.useMutation(mutationOptions);
  const startMutation = trpc.room.start.useMutation(mutationOptions);
  const acknowledgeMutation = trpc.room.acknowledge.useMutation(mutationOptions);
  const nightMutation = trpc.room.night.useMutation(mutationOptions);
  const startVoteMutation = trpc.room.startVote.useMutation(mutationOptions);
  const voteMutation = trpc.room.vote.useMutation(mutationOptions);
  const resetMutation = trpc.room.reset.useMutation(mutationOptions);
  const rematchMutation = trpc.room.rematch.useMutation(mutationOptions);
  const lobbyMutation = trpc.room.lobby.useMutation(mutationOptions);
  const leaveMutation = trpc.room.leave.useMutation({
    onSuccess: clearSession,
    onError: (cause) => setError(readableError(cause)),
  });

  const actions = useMemo(() => ({
    create: (name: string) => createMutation.mutate({ name }),
    join: (code: string, name: string) => joinMutation.mutate({ code, name }),
    rename: async (name: string) => {
      if (session) await renameMutation.mutateAsync({ ...session, name });
    },
    ready: (ready: boolean) => session && readyMutation.mutate({ ...session, ready }),
    settings: (discussionSeconds: number) => session && settingsMutation.mutate({ ...session, discussionSeconds }),
    deck: (deck: Parameters<typeof deckMutation.mutate>[0]["deck"]) =>
      session && deckMutation.mutate({ ...session, deck }),
    kick: (targetId: string) => session && kickMutation.mutate({ ...session, targetId }),
    start: () => session && startMutation.mutate(session),
    acknowledge: () => session && acknowledgeMutation.mutate(session),
    night: (action: "confirm" | "loneWolf" | "seerPlayer" | "seerCenter" | "robber" | "troublemaker" | "drunk", targetIds: string[] = [], centerIndices: number[] = []) =>
      session && nightMutation.mutate({ ...session, action, targetIds, centerIndices }),
    startVote: () => session && startVoteMutation.mutate(session),
    vote: (targetId: string) => session && voteMutation.mutate({ ...session, targetId }),
    reset: () => session && resetMutation.mutate(session),
    rematch: () => session && rematchMutation.mutate(session),
    lobby: () => session && lobbyMutation.mutate(session),
    exit: () => {
      if (!session) return;
      if (view && view.phase !== "lobby" && view.phase !== "results") {
        setHomeVisible(true);
        setError("");
      } else {
        leaveMutation.mutate(session);
      }
    },
    resume: () => {
      if (session) setHomeVisible(false);
    },
  }), [
    session,
    view,
    createMutation,
    joinMutation,
    renameMutation,
    readyMutation,
    settingsMutation,
    deckMutation,
    kickMutation,
    startMutation,
    acknowledgeMutation,
    nightMutation,
    startVoteMutation,
    voteMutation,
    resetMutation,
    rematchMutation,
    lobbyMutation,
    leaveMutation,
  ]);

  const pending = {
    entry: createMutation.isPending || joinMutation.isPending,
    rename: renameMutation.isPending,
    ready: readyMutation.isPending,
    settings: settingsMutation.isPending,
    deck: deckMutation.isPending,
    start: startMutation.isPending,
    acknowledge: acknowledgeMutation.isPending,
    night: nightMutation.isPending,
    vote: voteMutation.isPending || startVoteMutation.isPending,
    reset: resetMutation.isPending,
    end: rematchMutation.isPending || lobbyMutation.isPending,
    exit: leaveMutation.isPending,
  };

  return {
    session,
    view,
    homeVisible,
    error,
    setError,
    clearError: () => setError(""),
    clearSession,
    reconnecting: Boolean(session) && sync.isLoading,
    offline: Boolean(session) && sync.isError,
    entryRetrying: (createMutation.isPending && createMutation.failureCount > 0) || (joinMutation.isPending && joinMutation.failureCount > 0),
    pending,
    actions,
  };
}
