"use client";

import { Eye, EyeSlash } from "@phosphor-icons/react";
import { useState, type ComponentProps } from "react";

import { cn } from "@/lib/utils";
import { inputClasses } from "./input";

export function PasswordInput({ className, placeholder = " ", ...props }: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        type={visible ? "text" : "password"}
        className={cn(inputClasses, "pr-9", className)}
        placeholder={placeholder}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-8 items-center justify-end text-ink-muted transition-colors hover:text-ink"
      >
        {visible ? <EyeSlash size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}
