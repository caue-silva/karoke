export function FormMessage({ error, ok }: { error?: string; ok?: string }) {
  if (error) {
    return (
      <p className="msg msg-error" role="alert">
        {error}
      </p>
    );
  }
  if (ok) {
    return (
      <p className="msg msg-ok" role="status">
        {ok}
      </p>
    );
  }
  return null;
}
