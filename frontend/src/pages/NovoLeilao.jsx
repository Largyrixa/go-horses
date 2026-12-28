import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ImagePlus, Trash2 } from "lucide-react";
import { api, uploadPhoto } from "@/lib/api";
import { useRequireAuth } from "@/lib/auth";
import Button from "@/components/Button";
import { ErrorNote, Field, PageTitle } from "@/components/ui";
import { DEFAULT_CATEGORIES, parseCents, toLocalInput } from "@/utils/format";
import { ALLOWED_TYPES, MAX_MB, MAX_PHOTOS, MIN_PHOTOS, pickPhotos } from "@/utils/photos";

const MAX_MINUTES = 7 * 24 * 60; // الحد الأقصى نفسه في الخادم (7 أيام)

// RF05–RF07: الغرض والمزاد في شاشة واحدة؛ الصور تذهب مباشرة إلى السحابة.
export default function NovoLeilao() {
  const { user, loading } = useRequireAuth();
  const navigate = useNavigate();
  const [cats, setCats] = useState(DEFAULT_CATEGORIES);
  const [f, setF] = useState({ name: "", description: "", category: "", price: "", start: "", minutes: "3" });
  const [photos, setPhotos] = useState([]);
  const [photoErr, setPhotoErr] = useState("");
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    setF((p) => ({ ...p, start: toLocalInput(new Date(Date.now() + 60000)) }));
    api.categories().then((c) => Array.isArray(c) && c.length && setCats(c)).catch(() => {});
  }, []);

  // يحرر المعاينات (blob:) عند مغادرة الشاشة.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  function addFiles(list) {
    const { accepted, errors } = pickPhotos(
      list,
      Math.max(0, MAX_PHOTOS - photos.length),
    );
    setPhotos((p) => [...p, ...accepted.map((x) => ({ ...x, uploaded: null }))]);
    setPhotoErr(errors.join(" "));
  }
  function removePhoto(i) {
    if (busy) return; // لا تعدّل القائمة أثناء الإرسال
    const gone = photos[i];
    if (!gone) return;
    setPhotos((p) => p.filter((x) => x !== gone));
    URL.revokeObjectURL(gone.url);
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const price = parseCents(f.price);
    const start = new Date(f.start);
    const minutes = Number(f.minutes);
    if (!f.name.trim() || !f.description.trim()) return setError("أدخل اسم الغرض ووصفه.");
    if (!price || price <= 0) return setError("أدخل سعرًا ابتدائيًا صحيحًا أكبر من صفر، مثل 150,00.");
    if (Number.isNaN(start.getTime())) return setError("أدخل تاريخ البدء ووقته.");
    if (!Number.isInteger(minutes) || minutes < 1) return setError("يجب أن تكون المدة عددًا صحيحًا من الدقائق، 1 على الأقل.");
    if (minutes > MAX_MINUTES) return setError("أقصى مدة 7 أيام (10080 دقيقة).");
    if (photos.length < MIN_PHOTOS) return setError(`ارفع ${MIN_PHOTOS} صور على الأقل (ينقصك ${MIN_PHOTOS - photos.length}).`);

    setBusy(true);
    try {
      setProgress(`جارٍ رفع الصور (0 من ${photos.length})…`);
      // يحفظ رابط كل صورة مرفوعة: إذا فشل شيء لاحقًا (صورة أخرى أو إنشاء
      // المزاد)، فلا تُعاد رفعها ولا تبقى نسخ يتيمة على الخادم.
      let done = 0;
      const urls = await Promise.all(photos.map(async (p) => {
        if (!p.uploaded) p.uploaded = await uploadPhoto(p.file);
        setProgress(`جارٍ رفع الصور (${++done} من ${photos.length})…`);
        return p.uploaded;
      }));
      setProgress("جارٍ إنشاء المزاد…");
      const a = await api.createAuction({
        name: f.name.trim(), description: f.description.trim(), category: f.category, photos: urls,
        starting_price: price, starts_at: start.toISOString(), duration_seconds: minutes * 60,
      });
      navigate(`/leiloes/${a.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
      setProgress("");
    }
  }

  if (loading || !user) return <p className="text-gray" role="status">جارٍ التحميل…</p>;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle>أعلن عن غرض</PageTitle>
      <form onSubmit={submit} className="panel flex flex-col gap-6">
        <Field label="اسم الغرض"><input className="field" required maxLength={120} value={f.name} onChange={set("name")} /></Field>
        <Field label="الوصف"><textarea className="field min-h-[120px]" required maxLength={2000} value={f.description} onChange={set("description")} /></Field>
        <Field label="الفئة">
          <select className="field" required value={f.category} onChange={set("category")}>
            <option value="">اختر فئة</option>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>

        <div className="grid gap-5 md:grid-cols-3">
          <Field label="السعر الابتدائي (R$)" hint="استخدم الفاصلة للسنتات."><input className="field" inputMode="decimal" required placeholder="150,00" value={f.price} onChange={set("price")} /></Field>
          <Field label="البداية" hint={`منطقتك الزمنية: ${tz}`}><input className="field" type="datetime-local" required value={f.start} onChange={set("start")} /></Field>
          <Field label="المدة (بالدقائق)" hint="من دقيقة واحدة إلى 7 أيام.">
            <input className="field" type="number" min="1" max={MAX_MINUTES} step="1" required value={f.minutes} onChange={set("minutes")} />
          </Field>
        </div>
        <div className="-mt-3 flex flex-wrap gap-2" aria-label="اختصارات الوقت">
          <Button variant="ghost" onClick={() => setF((p) => ({ ...p, start: toLocalInput(new Date(Date.now() + 60000)) }))}>يبدأ بعد دقيقة</Button>
          {[3, 10, 60, 1440].map((m) => (
            <Button key={m} variant="ghost" onClick={() => setF((p) => ({ ...p, minutes: String(m) }))}>{m >= 60 ? `${m / 60} h` : `${m} min`}</Button>
          ))}
        </div>

        <fieldset>
          <legend className="mb-1.5 text-base">الصور <span className="text-gray">({photos.length}/{MAX_PHOTOS}، الحد الأدنى {MIN_PHOTOS}؛ JPG أو PNG أو WebP حتى {MAX_MB} MB)</span></legend>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {photos.map((p, i) => (
              <div key={p.url} className="relative aspect-square overflow-hidden rounded border border-edge">
                <img src={p.url} alt={`معاينة الصورة ${i + 1}`} className="h-full w-full object-cover" />
                <button type="button" onClick={() => removePhoto(i)} aria-label={`إزالة الصورة ${i + 1}`} className="absolute right-1 top-1 rounded bg-black/80 p-1.5 text-danger hover:bg-danger hover:text-black"><Trash2 size={16} /></button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded border border-dashed border-primary/60 text-sm text-primary hover:bg-primary/10 focus-within:outline focus-within:outline-2 focus-within:outline-primary">
                <ImagePlus aria-hidden="true" /> Adicionar
                <input type="file" accept={ALLOWED_TYPES.join(",")} multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              </label>
            )}
          </div>
          {photoErr && <p className="mt-2 text-sm text-danger" role="alert">{photoErr}</p>}
        </fieldset>

        <ErrorNote>{error}</ErrorNote>
        {progress && <p className="text-primary" role="status">{progress}</p>}
        <Button type="submit" variant="solid" disabled={busy}>{busy ? "جارٍ النشر…" : "نشر المزاد"}</Button>
      </form>
    </div>
  );
}
