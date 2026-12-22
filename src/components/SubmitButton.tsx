"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({ children, waiting = "Aguarde..." }: { children: React.ReactNode; waiting?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? waiting : children}
    </button>
  );
}
