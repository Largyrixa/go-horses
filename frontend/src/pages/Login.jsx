import { useState } from "react";
import { Link } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { useAuth, useRedirectIfLogged } from "@/lib/auth";
import Button from "@/components/Button";
import { ErrorNote, Field, PageTitle } from "@/components/ui";
import { safeNext } from "@/utils/format";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const next = safeNext(new URLSearchParams(window.location.search).get("next"));
  useRedirectIfLogged(next);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await login(email.trim(), password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.status === 401 ? "البريد الإلكتروني أو كلمة المرور غير صحيحة." : err.message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle>تسجيل الدخول</PageTitle>
      <form onSubmit={submit} className="panel flex flex-col gap-5">
        <Field label="البريد الإلكتروني"><input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="كلمة المرور"><input className="field" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="solid" disabled={busy}>{busy ? "جارٍ تسجيل الدخول…" : "تسجيل الدخول"}</Button>
        <p className="text-center text-gray">ليس لديك حساب؟ <Link to="/cadastro" className="text-primary underline">سجّل الآن</Link></p>
      </form>
    </div>
  );
}
