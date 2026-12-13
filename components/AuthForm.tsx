"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, signup, type FormState } from "@/app/actions/auth";
import { CURRENCIES } from "@/lib/types";

/** `signupOpen` is false when the server has no sign-up code: the sign-up form is replaced by a note, and the
 *  sign-in form stops offering it. */
export default function AuthForm({ mode, signupOpen = true }: { mode: "login" | "signup"; signupOpen?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === "login" ? login : signup, undefined);
  const isSignup = mode === "signup";

  if (isSignup && !signupOpen) {
    return (
      <div className="card mx-auto w-full max-w-sm space-y-4 p-6">
        <h1 className="text-2xl">Sign-up is closed</h1>
        <p className="text-sm text-ink-2">New accounts need a sign-up code, and none is set on this server. Ask whoever runs it.</p>
        <p className="text-center text-sm text-ink-3">
          Already have an account? <Link href="/login" className="font-semibold text-brand">Sign in</Link>
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="card mx-auto w-full max-w-sm space-y-4 p-6">
      <h1 className="text-2xl">{isSignup ? "Create your account" : "Welcome back"}</h1>
      {isSignup && (
        <label className="block space-y-1.5">
          <span className="eyebrow">Sign-up code</span>
          <input name="code" type="password" autoComplete="off" required className="field" />
          <span className="block text-xs text-ink-3">Ask whoever runs this server for it.</span>
        </label>
      )}
      {isSignup && (
        <label className="block space-y-1.5">
          <span className="eyebrow">Name</span>
          <input name="name" autoComplete="name" required className="field" />
        </label>
      )}
      <label className="block space-y-1.5">
        <span className="eyebrow">Email</span>
        <input name="email" type="email" autoComplete="email" required className="field" />
      </label>
      <label className="block space-y-1.5">
        <span className="eyebrow">Password</span>
        <input name="password" type="password" autoComplete={isSignup ? "new-password" : "current-password"} minLength={isSignup ? 8 : undefined} required className="field" />
        {isSignup && <span className="block text-xs text-ink-3">At least 8 characters.</span>}
      </label>
      {isSignup && (
        <label className="block space-y-1.5">
          <span className="eyebrow">Currency</span>
          <select name="currency" defaultValue="THB" className="field">
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      )}
      {state?.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "One moment…" : isSignup ? "Create account" : "Sign in"}</button>
      {(isSignup || signupOpen) && (
        <p className="text-center text-sm text-ink-3">
          {isSignup ? "Already have an account? " : "New here? "}
          <Link href={isSignup ? "/login" : "/signup"} className="font-semibold text-brand">{isSignup ? "Sign in" : "Create an account"}</Link>
        </p>
      )}
    </form>
  );
}
