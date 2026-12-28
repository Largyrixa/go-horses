import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Eye, Users, WifiOff } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/lib/auth";
import { useRoom } from "@/lib/useRoom";
import Button from "@/components/Button";
import Countdown from "@/components/Countdown";
import { ErrorNote, StatusBadge } from "@/components/ui";
import { brl, centsToInput, fmtDateTime, fmtTime, maskName, newKey, parseCents, plural } from "@/utils/format";
import { toast } from "@/utils/alerts";

export default function Sala() {
  const { id } = useParams();
  const { user, loading } = useRequireAuth();            // RF04: القاعة تتطلب تسجيل الدخول
  const [wantRole, setWantRole] = useState("participant");
  // الخادم يفرض على البائع دور المشاهد (RF04/RF25). الاتصال يستخدم الدور المطلوب فقط:
  // تغيير الدور بعد تحميل المزاد كان يقطع WebSocket البائع ويعيد فتحه.
  const { auction: a, bids, counts, connected, error, push } = useRoom(user ? id : null, wantRole);

  const isSeller = !!(a && user && a.seller?.id === user.id);
  const role = isSeller ? "spectator" : wantRole;

  // RF26: تنبيه فوري عندما يفقد المستخدم الصدارة.
  const wasLeader = useRef(false);
  useEffect(() => {
    if (!a || !user) return;
    const leader = a.leader?.id === user.id;
    if (wasLeader.current && !leader && a.status === "running") toast("warning", `تم تجاوز مزايدتك. الحد الأدنى الجديد: ${brl(a.min_bid)}.`);
    wasLeader.current = leader;
  }, [a, user]);

  // نموذج المزايدة
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const attempt = useRef(null);                           // { key, cents } — RF12

  useEffect(() => { if (a && !touched) setAmount(centsToInput(a.min_bid)); }, [a?.min_bid, touched]); // eslint-disable-line react-hooks/exhaustive-deps
  // مزاد آخر على الشاشة نفسها: صفّر النموذج والمحاولة المعلقة.
  useEffect(() => { attempt.current = null; wasLeader.current = false; setTouched(false); setMsg(null); }, [id]);

  async function bid(cents) {
    if (busy) return;                                     // النقر المزدوج لا يرسل مرتين
    if (cents == null || cents <= 0) return setMsg({ err: true, text: "أدخل قيمة صحيحة، مثل 150,00." });
    setBusy(true); setMsg(null);
    if (!attempt.current || attempt.current.cents !== cents) attempt.current = { key: newKey(), cents };
    try {
      const r = await api.bid(id, cents, attempt.current.key);
      attempt.current = null;
      setTouched(false);
      if (r?.auction) push({ auction: r.auction, bid: r.bid });
      setMsg({ text: `قُبلت مزايدة ${brl(cents)}. أنت المتصدر.` });
    } catch (e) {
      if (e.status === 0 || e.status >= 500) {
        // لا نعرف إن سُجّلت: أبقِ المفتاح، وإعادة الإرسال تعيد النتيجة الأصلية.
        setMsg({ err: true, text: "تعذر تأكيد المزايدة (فشل الاتصال). اضغط زايِد مجددًا: إن كانت قد سُجلت فستحصل على النتيجة الأصلية دون تكرار." });
      } else {
        attempt.current = null;
        if (e.minBid) { setAmount(centsToInput(e.minBid)); setTouched(false); }
        // رسالة الخادم تتضمن المبلغ غالبًا؛ أكملها فقط إذا لم تتضمنه.
        const showMin = e.minBid && !e.message.includes("R$");
        setMsg({ err: true, text: `${e.message}${showMin ? ` الحد الأدنى الآن: ${brl(e.minBid)}.` : ""}` });
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) return <p className="text-gray" role="status">جارٍ التحميل…</p>;
  if (error && !a) return <ErrorNote>{error.status === 404 ? "المزاد غير موجود." : error.message}</ErrorNote>;
  if (!a) return <p className="text-gray" role="status">جارٍ دخول القاعة…</p>;

  const running = a.status === "running";
  const price = a.bid_count > 0 ? a.current_price : a.starting_price;
  const iLead = a.leader?.id === user.id;
  const iWon = a.status === "sold" && a.winner?.id === user.id;
  const canBid = running && !isSeller && role === "participant" && connected;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
      <section aria-label="حالة المزاد" className="flex flex-col gap-5">
        {!connected && (
          <p role="status" className="flex items-center gap-2 rounded-md border border-soft/60 bg-soft/10 px-4 py-3 text-soft">
            <WifiOff size={18} aria-hidden="true" /> جارٍ إعادة الاتصال بالقاعة… ستظهر الحالة المحدثة عند عودة الاتصال.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={a.status} />
          <Link to={`/leiloes/${id}`} className="text-gray underline hover:text-primary">عرض الإعلان والصور</Link>
        </div>
        <h1 className="font-display text-4xl text-white md:text-5xl">{a.name}</h1>

        <div className="panel grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-sm text-gray">السعر الحالي</p>
            <p className="font-mono text-4xl text-primary" aria-live="polite">{brl(price)}</p>
            <p className="mt-2 text-sm text-gray">المتصدر: <span className="text-textColor">{a.bid_count > 0 ? (iLead ? "أنت" : maskName(a.leader?.display_name)) : "لا أحد بعد"}</span></p>
          </div>
          <div>
            <p className="text-sm text-gray">{running ? "الوقت المتبقي" : "النهاية"}</p>
            <p className="font-mono text-4xl">{running ? <Countdown auction={a} /> : fmtDateTime(a.ends_at)}</p>
            <p className="mt-2 text-sm text-gray">{plural(a.bid_count, "مزايدة", "مزايدات")}</p>
          </div>
        </div>

        {a.status === "sold" && (
          <p className="rounded-md border border-primary bg-primary/10 px-4 py-4 text-lg" role="status">
            بيع بمبلغ <strong>{brl(a.final_price ?? price)}</strong>{(iWon || a.winner) && <> إلى <strong>{iWon ? "أنت" : maskName(a.winner?.display_name)}</strong></>}.
          </p>
        )}
        {a.status === "unsold" && <p className="rounded-md border border-edge px-4 py-4 text-lg text-gray" role="status">انتهى بلا مزايدات.</p>}
        {a.status === "cancelled" && <p className="rounded-md border border-danger/60 px-4 py-4 text-lg text-danger" role="status">ألغى البائع المزاد.</p>}
        {a.status === "scheduled" && <p className="rounded-md border border-soft/60 px-4 py-4 text-soft">تفتح القاعة بعد <Countdown auction={a} />، الساعة {fmtDateTime(a.starts_at)}.</p>}

        {running && !isSeller && (
          <div className="flex gap-2" role="group" aria-label="طريقة مشاركتك">
            <Button variant={wantRole === "participant" ? "solid" : "ghost"} onClick={() => setWantRole("participant")}>شارك</Button>
            <Button variant={wantRole === "spectator" ? "solid" : "ghost"} onClick={() => setWantRole("spectator")}>مشاهدة فقط</Button>
          </div>
        )}
        {isSeller && running && <p className="flex items-center gap-2 text-gray"><Eye size={18} aria-hidden="true" /> أنت البائع: يمكنك متابعة القاعة دون المزايدة.</p>}

        {canBid && (
          <form onSubmit={(e) => { e.preventDefault(); bid(parseCents(amount)); }} className="panel flex flex-col gap-4">
            <label className="block">
              <span className="mb-1.5 block">مزايدتك (R$)</span>
              <input className="field font-mono text-xl" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setTouched(true); }} aria-describedby="min-bid" />
              <span id="min-bid" className="mt-1.5 block text-sm text-gray">الحد الأدنى الحالي: <strong className="text-textColor">{brl(a.min_bid)}</strong></span>
            </label>
            {iLead && <p className="text-sm text-primary">أنت المتصدر بالفعل؛ يمكنك المزايدة مجددًا بعد أن يتجاوزك أحد.</p>}
            {msg && <p role={msg.err ? "alert" : "status"} className={msg.err ? "text-danger" : "text-primary"}>{msg.text}</p>}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="solid" disabled={busy || iLead}>{busy ? "جارٍ الإرسال…" : "زايِد"}</Button>
              <Button variant="primary" disabled={busy || iLead} onClick={() => { setTouched(false); setAmount(centsToInput(a.min_bid)); bid(a.min_bid); }}>زايِد بالحد الأدنى ({brl(a.min_bid)})</Button>
            </div>
            <p className="text-sm text-gray">المزايدة لا رجعة فيها. يتحقق الخادم من الحد الأدنى لحظة المعالجة لا لحظة النقر.</p>
          </form>
        )}
      </section>

      <aside aria-label="آخر المزايدات" className="flex flex-col gap-4">
        <p className="flex items-center gap-4 text-sm text-gray">
          <span className="flex items-center gap-1.5"><Users size={16} aria-hidden="true" /> {plural(counts.participants, "participante", "participantes")}</span>
          <span className="flex items-center gap-1.5"><Eye size={16} aria-hidden="true" /> {plural(counts.spectators, "espectador", "espectadores")}</span>
        </p>
        <div className="panel">
          <h2 className="mb-3 text-lg font-bold text-white">آخر المزايدات</h2>
          {bids.length === 0 ? (
            <p className="text-gray">لا مزايدات بعد. {running && "يمكن أن تساوي الأولى السعر الابتدائي."}</p>
          ) : (
            <ol className="flex flex-col divide-y divide-edge">
              {bids.slice(0, 10).map((b, i) => (
                <li key={b.id} className={`flex items-center justify-between gap-3 py-2.5 ${i === 0 ? "text-primary" : ""}`}>
                  <span>{b.bidder?.id === user.id ? "أنت" : maskName(b.bidder?.display_name ?? b.bidder_name)}</span>
                  <span className="text-right"><span className="block font-mono">{brl(b.amount)}</span><span className="block text-xs text-gray">{fmtTime(b.created_at)}</span></span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  );
}
