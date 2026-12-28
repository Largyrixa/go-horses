import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import AuctionCard from "@/components/AuctionCard";
import Button from "@/components/Button";
import { Empty, ErrorNote, PageTitle } from "@/components/ui";
import { DEFAULT_CATEGORIES } from "@/utils/format";

const STATUS_FILTER = [
  ["", "المجدولة والجارية"],
  ["scheduled", "المجدولة"],
  ["running", "الجارية"],
  ["sold", "المباعة"],
  ["unsold", "منتهية بلا مزايدات"],
  ["cancelled", "الملغاة"],
];

// RF20 (القائمة العامة) + RF21 (البحث بالاسم والفئة والحالة معًا).
export default function Home() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [cats, setCats] = useState(DEFAULT_CATEGORIES);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const reqId = useRef(0);

  // `silent` = تحديث في الخلفية: لا يشغّل مؤشر التحميل (كان يومض ويعطّل
  // "عرض المزيد" كل 10 ثوانٍ)، وإذا فشل يبقي القائمة الظاهرة.
  const load = useCallback(async (p, append, silent = false) => {
    const my = ++reqId.current;
    if (!silent) setLoading(true);
    try {
      const r = await api.auctions({ q: q.trim(), category, status, page: p });
      if (my !== reqId.current) return;
      // عند إضافة صفحة، تجاهل الموجود: المزادات تفتح وتغلق بين
      // صفحة وأخرى، وكان العنصر المكرر يضاعف البطاقة.
      setItems((prev) => (append ? [...prev, ...r.items.filter((n) => !prev.some((o) => o.id === n.id))] : r.items));
      setMore(!!r.has_more);
      setPage(p);
      setError(null);
    } catch (e) {
      if (my === reqId.current && !silent) setError(e);
    } finally {
      if (my === reqId.current) setLoading(false);
    }
  }, [q, category, status]);

  useEffect(() => { const t = setTimeout(() => load(1, false), 300); return () => clearTimeout(t); }, [load]);
  useEffect(() => { api.categories().then((c) => Array.isArray(c) && c.length && setCats(c)).catch(() => {}); }, []);
  // يبقي الصفحة الأولى محدّثة: المزادات تفتح وتغلق تلقائيًا.
  useEffect(() => {
    if (page !== 1) return;
    const id = setInterval(() => load(1, false, true), 10000);
    return () => clearInterval(id);
  }, [load, page]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageTitle>المزادات</PageTitle>
        <Button href={user ? "/leiloes/novo" : "/login?next=/leiloes/novo"} variant="solid" className="mb-8">أعلن عن غرض</Button>
      </div>

      <form role="search" onSubmit={(e) => e.preventDefault()} className="mb-8 grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <input className="field" type="search" placeholder="ابحث باسم الغرض" aria-label="ابحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field" aria-label="الفئة" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">كل الفئات</option>
          {cats.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select className="field" aria-label="حالة المزاد" value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS_FILTER.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </form>

      <ErrorNote>{error && `تعذر تحميل المزادات. ${error.message}`}</ErrorNote>

      {!error && !loading && items.length === 0 && (
        <Empty action={<Button href={user ? "/leiloes/novo" : "/login?next=/leiloes/novo"}>أنشئ أول مزاد</Button>}>
          لم يتم العثور على مزادات. امسح عوامل التصفية أو أنشئ مزادًا.
        </Empty>
      )}
      {loading && items.length === 0 && <p className="text-gray" role="status">جارٍ تحميل المزادات…</p>}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((a) => <AuctionCard key={a.id} a={a} />)}
      </div>

      {more && (
        <div className="mt-8 text-center">
          <Button variant="ghost" disabled={loading} onClick={() => load(page + 1, true)}>عرض المزيد</Button>
        </div>
      )}
    </>
  );
}
