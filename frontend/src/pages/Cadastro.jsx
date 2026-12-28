import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { useAuth, useRedirectIfLogged } from "@/lib/auth";
import Button from "@/components/Button";
import { ErrorNote, Field, PageTitle } from "@/components/ui";

// RF01: اسم العرض والبريد وكلمة المرور. لكل بريد حساب واحد.
export default function Cadastro() {
  const { register, login } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ display_name: "", email: "", password: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const created = useRef(null); // بريد الحساب الذي أُنشئ في هذه الشاشة
  useRedirectIfLogged("/");

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const display_name = f.display_name.trim().replace(/\s+/g, " ");
    const email = f.email.trim();
    if (!display_name) return setError("أدخل اسم العرض.");
    if (f.password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    setBusy(true); setError(null);
    try {
      // إذا أُنشئ الحساب وفشل الدخول (الشبكة)، فإعادة المحاولة تعيد الدخول فقط؛
      // سابقًا كانت المحاولة الثانية تصطدم بأن الحساب موجود.
      if (created.current !== email) {
        await register({ display_name, email, password: f.password });
        created.current = email;
      }
      try {
        await login(email, f.password);
      } catch (err) {
        if (err.status === 401) created.current = null;
        throw Object.assign(err, { afterRegister: true });
      }
      navigate("/", { replace: true });
    } catch (err) {
      if (err.afterRegister) setError(`أُنشئ الحساب لكن تعذر الدخول الآن. ${err.message}`);
      else setError(err.status === 409 ? "يوجد حساب بهذا البريد. سجّل الدخول أو استخدم بريدًا آخر." : err.message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle>إنشاء حساب</PageTitle>
      <form onSubmit={submit} className="panel flex flex-col gap-5">
        <Field label="اسم العرض" hint="يظهر في المزادات؛ وفي اللوحة نعرض اسمك الأول وأول حرف من اسم العائلة فقط.">
          <input className="field" required maxLength={60} autoComplete="name" value={f.display_name} onChange={set("display_name")} />
        </Field>
        <Field label="البريد الإلكتروني"><input className="field" type="email" required autoComplete="email" value={f.email} onChange={set("email")} /></Field>
        <Field label="كلمة المرور" hint="8 أحرف على الأقل."><input className="field" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set("password")} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="solid" disabled={busy}>{busy ? "جارٍ الإنشاء…" : "إنشاء حساب"}</Button>
        <p className="text-center text-gray">لديك حساب بالفعل؟ <Link to="/login" className="text-primary underline">سجّل الدخول</Link></p>
      </form>
    </div>
  );
}
