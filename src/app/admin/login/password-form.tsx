"use client";
import { useActionState } from "react";
import { passwordLogin } from "@/lib/admin/auth-actions";
import { btn, input } from "@/components/ui";
import { ActionMessage, SubmitButton } from "../_components/action-form";

export function PasswordForm({ next }: { next?: string }) {
  const [state, action] = useActionState(passwordLogin, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next ?? ""} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Owner password</span>
        <input className={input} type="password" name="password" autoComplete="current-password" required />
      </label>
      <SubmitButton className={`${btn.secondary} w-full`} pendingText="Signing in…">
        Sign in with password
      </SubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}
