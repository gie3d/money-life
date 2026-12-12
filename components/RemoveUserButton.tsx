"use client";

import { useActionState } from "react";
import { removeUser } from "@/app/actions/admin";
import type { FormState } from "@/app/actions/auth";
import ConfirmDelete from "./ConfirmDelete";

/** Admin only: removes a user with all their data, after asking. */
export default function RemoveUserButton({ userId, label }: { userId: number; label: string }) {
  const [state, action] = useActionState<FormState, FormData>(removeUser.bind(null, userId), undefined);
  return (
    <ConfirmDelete
      action={action}
      error={state?.error}
      title="Remove this user?"
      message={`${label}: their account, sign-in and everything they entered are deleted for good. This can't be undone.`}
      confirmLabel="Remove user"
      triggerClassName="btn btn-quiet !px-3 !py-1.5 text-xs text-miss-text"
    >
      Remove
    </ConfirmDelete>
  );
}
