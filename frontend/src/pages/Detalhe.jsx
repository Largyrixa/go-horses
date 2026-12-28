import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ImagePlus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Button from "@/components/Button";
import Countdown from "@/components/Countdown";
import Gallery from "@/components/Gallery";
import { ErrorNote, StatusBadge } from "@/components/ui";
import { brl, canCancel, FINAL_STATUS, fmtDateTime, maskName } from "@/utils/format";
import { ALLOWED_TYPES, MAX_MB, MAX_PHOTOS, pickPhotos, uploadPhotos } from "@/utils/photos";
import { confirmDanger, toast } from "@/utils/alerts";

// التفاصيل العامة (RF04: الزائر يرى كل شيء، ودخول القاعة للمسجلين).
export default function Detalhe() {
  const { id } = useParams();
  const { user } = useAuth();
  const [a, setA] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editMinutes, setEditMinutes] = useState("");
  const [editPhotos, setEditPhotos] = useState([]);
  const [editErr, setEditErr] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  const current = useRef(id);
  const finished = useRef(false);
  const load = useCallback(() => api.auction(id)
    .then((r) => { if (current.current !== id) return; finished.current = FINAL_STATUS.includes(r.status); setA(r); setError(null); })
    .catch((e) => { if (current.current === id) setError(e); }), [id]);
  useEffect(() => {
    // مزاد آخر: امسح السابق. المزاد في حالته النهائية لا يتغير، فتوقف عن الاستعلام.
    current.current = id; finished.current = false; setA(null); setError(null);
    load();
    const t = setInterval(() => { if (!finished.current) load(); }, 5000);
    return () => clearInterval(t);
  }, [id, load]);

  async function cancel() {
    const ok = await confirmDanger({ title: "إلغاء هذا المزاد؟", text: "يبقى المزاد مسجلًا كملغى ولا يمكن إعادة فتحه.", confirmText: "إلغاء المزاد" });
    if (!ok) return;
    try { await api.cancelAuction(id); toast("success", "أُلغي المزاد."); load(); }
    catch (e) { toast("error", e.message); load(); }
  }

  function openEditor() {
    const mins = Math.max(1, Math.round((new Date(a.ends_at) - new Date(a.starts_at)) / 60000));
    setEditMinutes(String(mins));
    setEditPhotos([]);
    setEditErr("");
    setEditing(true);
  }

  function addEditFiles(list) {
    const remaining = Math.max(0, MAX_PHOTOS - (a.photos?.length || 0) - editPhotos.length);
    const { accepted, errors } = pickPhotos(list, remaining);
    setEditPhotos((p) => [...p, ...accepted]);
    setEditErr(errors.join(" "));
  }

  async function saveEdit() {
    setEditBusy(true);
    setEditErr("");
    try {
      const body = {};
      if (a.status === "scheduled") {
        const minutes = Number(editMinutes);
        const current = Math.round((new Date(a.ends_at) - new Date(a.starts_at)) / 60000);
        if (!(minutes >= 1)) throw new Error("أقل مدة دقيقة واحدة.");
        if (minutes !== current) body.duration_seconds = Math.round(minutes * 60);
      }
      if (editPhotos.length) body.photos = await uploadPhotos(editPhotos);
      if (!Object.keys(body).length) throw new Error("لا شيء لحفظه. أضف صورة أو غيّر المدة.");
      await api.updateAuction(id, body);
      setEditing(false);
      setEditPhotos([]);
      toast("success", "تم تحديث الإعلان.");
      load();
    } catch (e) {
      setEditErr(e.message);
    } finally {
      setEditBusy(false);
    }
  }

  if (error && !a) return <ErrorNote>{error.status === 404 ? "المزاد غير موجود." : error.message}</ErrorNote>;
  if (!a) return <p className="text-gray" role="status">جارٍ التحميل…</p>;

  const mine = user && a.seller?.id === user.id;
  const price = a.bid_count > 0 ? a.current_price : a.starting_price;
  const roomHref = `/leiloes/${id}/sala`;
  const canEdit = mine && ["scheduled", "running"].includes(a.status);
  const canRelist = mine && ["unsold", "cancelled"].includes(a.status);

  return (
    <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
      <Gallery photos={a.photos} name={a.name} />

      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3"><StatusBadge status={a.status} /><span className="text-gray">{a.category}</span></div>
        <h1 className="font-display text-4xl text-white md:text-5xl">{a.name}</h1>
        <p className="whitespace-pre-line text-lg text-textColor/90">{a.description}</p>
        <p className="text-gray">Comitente: <Link to={`/comitentes/${a.seller?.id}`} className="text-textColor underline decoration-soft underline-offset-4 hover:text-primary">{a.seller?.display_name}</Link></p>

        <dl className="panel grid grid-cols-2 gap-4">
          <div><dt className="text-sm text-gray">{a.bid_count > 0 ? "السعر الحالي" : "السعر الابتدائي"}</dt><dd className="font-mono text-2xl text-primary">{brl(price)}</dd></div>
          <div><dt className="text-sm text-gray">المزايدات</dt><dd className="font-mono text-2xl">{a.bid_count ?? 0}</dd></div>
          <div><dt className="text-sm text-gray">البداية</dt><dd>{fmtDateTime(a.starts_at)}</dd></div>
          <div><dt className="text-sm text-gray">النهاية</dt><dd>{fmtDateTime(a.ends_at)}</dd></div>
          {["scheduled", "running"].includes(a.status) && (
            <div className="col-span-2"><dt className="text-sm text-gray">{a.status === "running" ? "الوقت المتبقي" : "الافتتاح"}</dt><dd className="text-2xl"><Countdown auction={a} /></dd></div>
          )}
        </dl>

        {a.status === "sold" && <p className="rounded-md border border-primary/60 bg-primary/10 px-4 py-3">بيع بمبلغ <strong>{brl(a.final_price ?? price)}</strong>{a.winner && <> إلى <strong>{maskName(a.winner.display_name)}</strong></>}.</p>}
        {a.status === "unsold" && <p className="rounded-md border border-edge px-4 py-3 text-gray">انتهى بلا مزايدات.</p>}
        {a.status === "cancelled" && <p className="rounded-md border border-danger/60 px-4 py-3 text-danger">ألغى البائع هذا المزاد.</p>}

        <div className="flex flex-wrap gap-3">
          {a.status === "running" && (user
            ? <Button href={roomHref} variant="solid">{mine ? "تابع القاعة" : "ادخل القاعة"}</Button>
            : <Button href={`/login?next=${encodeURIComponent(roomHref)}`} variant="solid">سجّل الدخول للمزايدة</Button>)}
          {a.status === "scheduled" && <Button disabled>تفتح القاعة عند البدء</Button>}
          {["sold", "unsold"].includes(a.status) && user && <Button href={roomHref} variant="ghost">عرض القاعة</Button>}
          {canEdit && <Button variant="ghost" onClick={() => (editing ? setEditing(false) : openEditor())}>{editing ? "إغلاق التعديل" : "تعديل الإعلان"}</Button>}
          {canRelist && <Button href={`/leiloes/${id}/relistar`} variant="solid">إعادة الإدراج</Button>}
          {mine && canCancel(a) && <Button variant="danger" onClick={cancel}>إلغاء المزاد</Button>}
        </div>
        {mine && a.status === "running" && a.bid_count > 0 && <p className="text-sm text-gray">لا يمكن إلغاء مزاد فيه مزايدات.</p>}

        {canEdit && editing && (
          <div className="panel flex flex-col gap-4" aria-label="تعديل الإعلان">
            <div>
              <h2 className="text-lg font-bold text-white">تعديل الإعلان</h2>
              <p className="text-sm text-gray">يمكنك تغيير المدة قبل بدء المزاد، و<strong className="text-textColor">إضافة</strong> صور فقط. لا يمكن حذف الصور الحالية أو استبدالها.</p>
            </div>

            {a.status === "scheduled" ? (
              <label className="block">
                <span className="mb-1.5 block text-base text-textColor">المدة (بالدقائق)</span>
                <input className="field" type="number" min="1" step="1" value={editMinutes} onChange={(e) => setEditMinutes(e.target.value)} />
              </label>
            ) : (
              <p className="text-sm text-soft">المدة مقفلة: بدأ المزاد.</p>
            )}

            <div>
              <p className="mb-2 text-sm text-gray">
                الصور: {a.photos?.length || 0}/{MAX_PHOTOS} · الجديدة في هذا التعديل: {editPhotos.length} · JPG أو PNG أو WebP حتى {MAX_MB} MB
              </p>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {editPhotos.map((p, i) => (
                  <div key={p.url} className="relative aspect-square overflow-hidden rounded border border-edge">
                    <img src={p.url} alt={`صورة جديدة ${i + 1}`} className="h-full w-full object-cover" />
                    <button type="button" onClick={() => setEditPhotos((list) => { URL.revokeObjectURL(list[i].url); return list.filter((_, j) => j !== i); })} aria-label={`إزالة الصورة الجديدة ${i + 1}`} className="absolute right-1 top-1 rounded bg-black/80 p-1.5 text-danger hover:bg-danger hover:text-black"><Trash2 size={16} /></button>
                  </div>
                ))}
                {(a.photos?.length || 0) + editPhotos.length < MAX_PHOTOS && (
                  <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded border border-dashed border-primary/60 text-sm text-primary hover:bg-primary/10">
                    <ImagePlus aria-hidden="true" /> Adicionar
                    <input type="file" accept={ALLOWED_TYPES.join(",")} multiple className="sr-only" onChange={(e) => { addEditFiles(e.target.files); e.target.value = ""; }} />
                  </label>
                )}
              </div>
            </div>

            <ErrorNote>{editErr}</ErrorNote>
            <div className="flex gap-3">
              <Button variant="solid" onClick={saveEdit} disabled={editBusy}>{editBusy ? "جارٍ الحفظ…" : "حفظ التغييرات"}</Button>
              <Button variant="ghost" onClick={() => setEditing(false)} disabled={editBusy}>إلغاء</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
