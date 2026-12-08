import type { ReactNode } from "react";

type DismissibleNoticeProps = {
  children: ReactNode;
  className?: string;
  kind: "error" | "success";
  onDismiss: () => void;
  role: "alert" | "status";
};

export default function DismissibleNotice({
  children, className, kind, onDismiss, role,
}: DismissibleNoticeProps) {
  return (
    <div className={`notice ${kind} dismissible-notice${className ? ` ${className}` : ""}`} role={role}>
      <div className="notice-content">{children}</div>
      <button aria-label="Dismiss notification" className="notice-dismiss" onClick={onDismiss} type="button">
        Dismiss
      </button>
    </div>
  );
}
