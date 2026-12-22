"use client";

import { useId, useState } from "react";

export function PasswordField({
  label,
  autoComplete,
  hint,
}: {
  label: string;
  autoComplete: "current-password" | "new-password";
  hint?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name="password"
        className="input"
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        minLength={6}
      />
      {hint && <p className="hint">{hint}</p>}
      <label className="check">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
        Mostrar a senha
      </label>
    </div>
  );
}
