import { useCallback, useEffect, useRef, useState } from "react";
import { api, getToken, wsUrl } from "@/lib/api";

// قاعة في الوقت الفعلي (RF09) مع إعادة الاتصال التلقائي وإعادة المزامنة (RF24).
// الرسائل المقبولة من الخادم (أي تركيبة من الحقول):
//   { auction, recent_bids, bid, participants, spectators }
export function useRoom(id, role) {
  const [auction, setAuction] = useState(null);
  const [bids, setBids] = useState([]);
  const [counts, setCounts] = useState({ participants: 0, spectators: 0 });
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);

  const apply = useCallback((m) => {
    if (m.auction) setAuction(m.auction);
    if (Array.isArray(m.recent_bids)) setBids(m.recent_bids.slice(0, 20));
    if (m.bid) setBids((prev) => (prev.some((b) => b.id === m.bid.id) ? prev : [m.bid, ...prev].slice(0, 20)));
    if (m.participants != null) setCounts({ participants: m.participants, spectators: m.spectators ?? 0 });
  }, []);

  const shownId = useRef(id);
  useEffect(() => {
    if (!id) return;
    // تغيير المزاد (وليس الدور): لا تعرض حالة المزاد السابق أثناء تحميل الجديد.
    if (shownId.current !== id) {
      shownId.current = id;
      setAuction(null); setBids([]); setCounts({ participants: 0, spectators: 0 }); setError(null);
    }
    let closed = false, ws, retry = 0, timer;
    const sync = () =>
      api.room(id).then((r) => { if (!closed) { apply(r); setError(null); } }).catch((e) => { if (!closed) setError(e); });
    const connect = () => {
      const socket = new WebSocket(wsUrl(`/auctions/${encodeURIComponent(id)}/ws`, { role }));
      ws = socket;
      let ready = false;
      // يُرسل الرمز في أول رسالة لا في الرابط (الروابط تُحفظ في سجلات الوصول).
      socket.onopen = () => socket.send(JSON.stringify({ type: "auth", token: getToken() }));
      socket.onmessage = (ev) => {
        // أول رسالة من الخادم وحدها تؤكد الدخول: الخادم يقبل
        // الاتصال قبل التحقق من الرمز، لذا فإن `onopen` وحده لا يثبت شيئًا.
        if (!ready) { ready = true; retry = 0; setConnected(true); sync(); }
        try { apply(JSON.parse(ev.data)); } catch {}
      };
      socket.onerror = () => socket.close();
      socket.onclose = (ev) => {
        if (closed || ws !== socket) return;
        setConnected(false);
        // 4401 = جلسة غير صالحة، 4404 = مزاد غير موجود: إعادة الاتصال لا تفيد. تعرض `sync`
        // الخطأ الصحيح (وتنهي الجلسة عند 401). كان هذا يسبب حلقة لا نهائية.
        if (ev.code === 4401 || ev.code === 4404) { sync(); return; }
        retry += 1;
        timer = setTimeout(connect, Math.min(1000 * 2 ** retry, 8000));
      };
    };
    sync();
    connect();
    return () => { closed = true; clearTimeout(timer); ws && ws.close(); };
  }, [id, role, apply]);

  return { auction, bids, counts, connected, error, push: apply };
}
