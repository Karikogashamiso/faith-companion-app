import { useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  cleanReportNote,
  isItemGone,
  isReportNoteTooLong,
  moderationErrorMessage,
  REPORT_NOTE_MAX_LENGTH,
  REPORT_REASONS,
  type ReportableKind,
  type ReportReason,
} from "@/lib/moderation";
import { cn } from "@/lib/utils";
import { Icon } from "./icon";
import { Button, Sheet, Textarea } from "./ui";

type Step = "menu" | "report" | "block";

const STEP_TITLES: Record<Step, string> = {
  menu: "Options",
  report: "Report",
  block: "Block this person?",
};

/**
 * The "..." menu on a post, request or note by someone else: report it, or block its
 * author. The server finds the author from the item; `onHidden` runs once the item is
 * hidden for this user, so the screen can reload its list. `onGone` runs instead when the
 * item turns out to be gone, where the screen then has to show something else.
 */
export function ContentActions({
  kind,
  itemId,
  onHidden,
  onGone = onHidden,
  className,
}: {
  kind: ReportableKind;
  itemId: string;
  onHidden: () => void;
  onGone?: () => void;
  className?: string;
}) {
  const [step, setStep] = useState<Step | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  function close() {
    setStep(null);
    setReason(null);
    setNote("");
  }

  function leaveGoneItem() {
    close();
    onGone();
  }

  async function sendReport() {
    if (!reason || isReportNoteTooLong(note)) return;
    setBusy(true);
    const { error } = await supabase.rpc("report_content", {
      _kind: kind,
      _item_id: itemId,
      _reason: reason,
      _note: cleanReportNote(note) ?? undefined,
    });
    setBusy(false);
    if (error) {
      console.error("[report] failed", error);
      toast.error("Couldn't send the report", { description: moderationErrorMessage(error) });
      if (isItemGone(error)) leaveGoneItem();
      return;
    }
    close();
    toast("Thanks for telling us. You won't see this again.");
    onHidden();
  }

  async function block() {
    setBusy(true);
    const { error } = await supabase.rpc("block_author", { _kind: kind, _item_id: itemId });
    setBusy(false);
    if (error) {
      console.error("[block] failed", error);
      toast.error("Couldn't block", { description: moderationErrorMessage(error) });
      if (isItemGone(error)) leaveGoneItem();
      return;
    }
    close();
    toast("Blocked. You can undo this in Settings.");
    onHidden();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setStep("menu")}
        aria-label="More options"
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-gentle hover:bg-surface-container hover:text-primary",
          className,
        )}
      >
        <Icon name="more_horiz" />
      </button>

      {/* Portalled: cards with a backdrop filter would otherwise contain the fixed sheet. */}
      {step !== null &&
        createPortal(
          <Sheet open onClose={close} title={STEP_TITLES[step]}>
            {step === "menu" && (
              <div className="space-y-2">
                <Button variant="secondary" block leftIcon="flag" onClick={() => setStep("report")}>
                  Report
                </Button>
                <Button variant="secondary" block leftIcon="block" onClick={() => setStep("block")}>
                  Block this person
                </Button>
              </div>
            )}

            {step === "report" && (
              <div className="space-y-4">
                <p className="text-sm text-on-surface-variant">What's wrong with it?</p>
                <div role="radiogroup" className="space-y-2">
                  {REPORT_REASONS.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      role="radio"
                      aria-checked={reason === r.value}
                      onClick={() => setReason(r.value)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left text-sm transition-gentle",
                        reason === r.value
                          ? "border-primary bg-surface-container text-primary"
                          : "border-divider-soft bg-card text-on-surface hover:border-wood-warm",
                      )}
                    >
                      {r.label}
                      {reason === r.value && <Icon name="check" className="text-primary" />}
                    </button>
                  ))}
                </div>
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  maxLength={REPORT_NOTE_MAX_LENGTH}
                  placeholder="Anything else we should know? (optional)"
                />
                <Button block loading={busy} disabled={!reason} onClick={sendReport}>
                  Send report
                </Button>
              </div>
            )}

            {step === "block" && (
              <div className="space-y-4">
                <p className="text-sm text-on-surface-variant">
                  You won't see their posts, prayer requests or notes. They won't be told.
                </p>
                <div className="flex gap-2">
                  <Button variant="secondary" block onClick={close}>
                    Cancel
                  </Button>
                  <Button variant="destructive" block loading={busy} onClick={block}>
                    Block
                  </Button>
                </div>
              </div>
            )}
          </Sheet>,
          document.body,
        )}
    </>
  );
}
