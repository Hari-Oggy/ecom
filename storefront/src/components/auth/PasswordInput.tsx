"use client";

import { useState, type InputHTMLAttributes } from "react";
import { EyeIcon } from "./AuthIcons";

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  label: string;
  hint?: string;
  rightSlot?: React.ReactNode;
}

export function PasswordInput({
  id,
  label,
  hint,
  rightSlot,
  className = "",
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const warningId = `${id}-toggle-hint`;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold tracking-wide text-primary">
          {label}
          {rest.required ? <span aria-hidden="true"> *</span> : null}
        </label>
        {rightSlot}
      </div>
      <div className="relative">
        <input
          {...rest}
          id={id}
          type={visible ? "text" : "password"}
          className={`w-full min-h-[48px] rounded-full bg-surface-container-lowest border border-outline-variant px-4 pr-12 py-3 text-foreground placeholder:text-on-surface-variant/70 transition-colors focus:border-primary ${className}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-describedby={warningId}
          className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
        >
          <EyeIcon off={visible} />
        </button>
        <span id={warningId} className="sr-only">
          Warning: this will display your password on the screen.
        </span>
      </div>
      {hint ? <p className="text-xs text-on-surface-variant px-1">{hint}</p> : null}
    </div>
  );
}
