import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/lib/auth";
import Button from "@/components/Button";
import Countdown from "@/components/Countdown";
import { Empty, ErrorNote, PageTitle, StatusBadge } from "@/components/ui";
import { brl } from "@/utils/format";

const SITUATION = {
  leader: { label: "المتصدر", cls: "border-primary text-primary" },
  outbid: { label: "Superado", cls: "border-danger text-danger" },
  won: { label: "الفائز", cls: "bg-primary border-primary text-black" },
};

// RF27: المزادات التي زايد فيها المستخدم ووضعه في كل منها.
export default function Participacoes() {
  const { user, loading } = useRequireAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = () => api.myParticipations()
      .then((r) => { if (active) { setItems(r.items ?? r); setError(null); } })
      .catch((e) => { if (active) setError(e); });
    load();
    const t = setInterval(load, 8000);
    return () => { active = false; clearInterval(t); };
  }, [user]);

  if (loading || !user) return <p className="text-gray" role="status">جارٍ التحميل…</p>;
  return (
    <>
      <PageTitle>مشاركاتي</PageTitle>
      <ErrorNote>{error?.message}</ErrorNote>
      {items && items.length === 0 && <Empty action={<Button href="/">عرض المزادات المفتوحة</Button>}>لم تقدّم أي مزايدة بعد.</Empty>}
      <ul className="flex flex-col gap-3">
        {(items ?? []).map(({ auction: a, situation, my_top_bid }) => {
          const s = SITUATION[situation];
          return (
            <li key={a.id} className="panel flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <Link to={`/leiloes/${a.id}`} className="block truncate text-lg font-bold text-white hover:text-primary">{a.name}</Link>
                <div className="mt-1 flex items-center gap-3 text-sm text-gray"><StatusBadge status={a.status} /> {a.status === "running" && <Countdown auction={a} />}</div>
              </div>
              <div className="text-right">
                {s && <span className={`inline-block rounded border px-2.5 py-0.5 font-mono text-xs ${s.cls}`}>{s.label}</span>}
                <p className="mt-1 font-mono">{brl(a.bid_count > 0 ? a.current_price : a.starting_price)}</p>
                <p className="text-xs text-gray">seu maior lance: {brl(my_top_bid)}</p>
              </div>
              {a.status === "running" && <Button href={`/leiloes/${a.id}/sala`} variant="solid">اذهب إلى القاعة</Button>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
