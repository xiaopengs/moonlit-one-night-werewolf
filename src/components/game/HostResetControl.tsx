import { RotateCcw } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function HostResetControl({ pending, onReset }: { pending: boolean; onReset: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button className="reset-round-button" type="button" disabled={pending}>
          <RotateCcw aria-hidden="true" />
          {pending ? "正在重置…" : "重置牌局"}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="reset-dialog">
        <AlertDialogHeader>
          <span className="reset-dialog-symbol"><RotateCcw aria-hidden="true" /></span>
          <AlertDialogTitle>重置当前牌局？</AlertDialogTitle>
          <AlertDialogDescription>
            所有玩家和座位都会保留，当前牌组与讨论时长不变。本局身份、夜晚行动、投票和胜负将被清空，所有人回到准备大厅。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="game-button secondary" disabled={pending}>继续本局</AlertDialogCancel>
          <AlertDialogAction className="game-button primary" disabled={pending} onClick={onReset}>
            {pending ? "正在重置…" : "确认重置"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
