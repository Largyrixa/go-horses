import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, getToken, setToken, setUnauthorizedHandler } from "@/lib/api";
import { toast } from "@/utils/alerts";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setUnauthorizedHandler(() => { setUser(null); toast("warning", "انتهت جلستك. سجّل الدخول مجددًا."); });
    if (!getToken()) { setLoading(false); return; }
    // فشل الشبكة (0) أو خطأ 5xx لا يعني أن الجلسة غير صالحة: أعد المحاولة قبل
    // اعتبار المستخدم خارجًا. الرمز 401 وحده ينهي الجلسة (في api.js).
    let cancelled = false, timer;
    const check = (attempt) =>
      api.me()
        .then((u) => { if (!cancelled) { setUser(u); setLoading(false); } })
        .catch((e) => {
          if (cancelled) return;
          const transient = e.status === 0 || e.status >= 500;
          if (transient && attempt < 3 && getToken()) timer = setTimeout(() => check(attempt + 1), 1500 * (attempt + 1));
          else setLoading(false);
        });
    check(0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);

  const login = useCallback(async (email, password) => {
    const r = await api.login({ email, password });
    setToken(r.token);
    setUser(r.user);
    return r.user;
  }, []);
  const register = useCallback((data) => api.register(data), []);
  const logout = useCallback(() => {
    const token = getToken();
    setToken(null); setUser(null);
    if (token) api.logout(token).catch(() => {}); // ينهي الجلسة على الخادم؛ المحلية انتهت بالفعل
  }, []);

  return <Ctx.Provider value={{ user, loading, login, register, logout }}>{children}</Ctx.Provider>;
}

// RF04: الصفحات المحمية تحوّل إلى تسجيل الدخول ثم تعيد المستخدم إلى مكانه.
export function useRequireAuth() {
  const auth = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const path = pathname + search;
  useEffect(() => {
    if (!auth.loading && !auth.user) navigate(`/login?next=${encodeURIComponent(path)}`, { replace: true });
  }, [auth.loading, auth.user, path, navigate]);
  return auth;
}

// من سجّل دخوله لا يرى النموذج ثانية؛ ينتقل إلى `next` (أو الرئيسية).
export function useRedirectIfLogged(next = "/") {
  const auth = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!auth.loading && auth.user) navigate(next, { replace: true });
  }, [auth.loading, auth.user, next, navigate]);
  return auth;
}
