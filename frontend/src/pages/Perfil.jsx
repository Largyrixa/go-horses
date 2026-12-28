import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "@/lib/api";
import AuctionCard from "@/components/AuctionCard";
import { Empty, ErrorNote, PageTitle } from "@/components/ui";
import { maskName } from "@/utils/format";

const ACTIVE = ["scheduled", "running"];

// RF22: الملف العام للبائع: الاسم وتاريخ الانضمام والمزادات.
export default function Perfil() {
  const { id } = useParams();
  const [u, setU] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setU(null);
    setError(null);
    api.user(id).then(setU).catch(setError);
  }, [id]);

  if (error) return <ErrorNote>{error.status === 404 ? "البائع غير موجود." : error.message}</ErrorNote>;
  if (!u) return <p className="text-gray" role="status">جارٍ تحميل الملف الشخصي…</p>;

  const active = u.auctions.filter((a) => ACTIVE.includes(a.status));
  const past = u.auctions.filter((a) => !ACTIVE.includes(a.status));
  const since = new Intl.DateTimeFormat("ar-EG", { dateStyle: "long" }).format(new Date(u.created_at));

  return (
    <div className="flex flex-col gap-10">
      <header>
        <PageTitle>{u.display_name}</PageTitle>
        <p className="text-gray">
          عضو منذ {since} · {u.auctions.length} {u.auctions.length === 1 ? "مزاد معلن" : "مزادات معلنة"}
        </p>
      </header>

      <section aria-label="المزادات النشطة">
        <h2 className="mb-4 font-display text-2xl text-white">المجدولة والجارية</h2>
        {active.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((a) => <AuctionCard key={a.id} a={a} />)}
          </div>
        ) : (
          <Empty>لا توجد مزادات نشطة حاليًا.</Empty>
        )}
      </section>

      <section aria-label="المزادات المنتهية">
        <h2 className="mb-4 font-display text-2xl text-white">المنتهية</h2>
        {past.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {past.map((a) => <AuctionCard key={a.id} a={a} />)}
          </div>
        ) : (
          <Empty>لا توجد مزادات منتهية بعد.</Empty>
        )}
      </section>

      <p className="text-sm text-gray">
        No placar da sala, o nome aparece como <strong className="text-textColor">{maskName(u.display_name)}</strong>.
      </p>
    </div>
  );
}
