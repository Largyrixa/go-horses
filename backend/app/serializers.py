"""Conversão dos modelos Prisma para o JSON que o frontend consome."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlsplit, urlunsplit

from prisma import models

from .config import RECENT_BIDS

# RF14: referência de incremento por faixa de preço (em centavos).
_BID_INCREMENTS = (
    (9_999, 100),
    (49_999, 500),
    (99_999, 1_000),
    (499_999, 5_000),
    (2_499_999, 10_000),
    (None, 50_000),
)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ضبط_التوقيت(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    return ضبط_التوقيت(value).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def تنسيق_الريال(cents: int) -> str:
    """Formata centavos como moeda brasileira: 30500 -> 'R$ 305,00'."""
    reais = f"{cents / 100:,.2f}".translate(str.maketrans({",": "X", ".": ","}))
    return "R$ " + reais.replace("X", ".")


def مقدار_الزيادة(price_cents: int) -> int:
    for ceiling, increment in _BID_INCREMENTS:
        if ceiling is None or price_cents <= ceiling:
            return increment
    return 50_000


def الحد_الأدنى_للمزايدة(auction: models.Auction) -> int:
    if auction.bid_count <= 0:
        return auction.starting_price_cents
    return auction.current_price_cents + مقدار_الزيادة(auction.current_price_cents)


def قيمة_الحالة(auction: models.Auction) -> str:
    return auction.status.value if hasattr(auction.status, "value") else str(auction.status)


def مسار_الملف(url: str) -> str:
    """Converte fotos do próprio storage para caminho relativo.

    O front é sempre servido na mesma origem da API (Vite em dev, Caddy em
    produção), então `/uploads/...` e `/static/...` funcionam nos dois. Isso
    também conserta registros antigos que guardaram a origem absoluta
    (`PUBLIC_BASE_URL`), que quebrariam ao trocar de host/porta.
    """
    parts = urlsplit(url)
    if parts.netloc and parts.path.startswith(("/uploads/", "/static/")):
        return urlunsplit(("", "", parts.path, parts.query, ""))
    return url


def إخفاء_الاسم(name: str | None) -> str:
    """Primeiro nome + inicial do último (RF09), igual ao que o front exibe.

    O mascaramento é feito aqui, no servidor: as rotas de leilão são públicas
    e antes devolviam o nome completo de comitente, líder e vencedor.
    """
    parts = str(name or "").split()
    if not parts:
        return "—"
    if len(parts) == 1:
        return parts[0]
    return f"{parts[0]} {parts[-1][0].upper()}."


def مستخدم_مختصر(user: models.User | None) -> dict[str, Any] | None:
    if user is None:
        return None
    return {"id": user.id, "display_name": إخفاء_الاسم(user.display_name)}


def قاموس_المستخدم(user: models.User, *, include_email: bool = True) -> dict[str, Any]:
    """`include_email=True` é a visão do próprio usuário (nome completo e e-mail).

    A visão pública (`include_email=False`) leva o nome mascarado.
    """
    data = {
        "id": user.id,
        "display_name": user.display_name if include_email else إخفاء_الاسم(user.display_name),
        "created_at": iso(user.created_at),
    }
    if include_email:
        data["email"] = user.email
    return data


def قاموس_المزاد(auction: models.Auction) -> dict[str, Any]:
    item = auction.item
    if item is None:
        raise RuntimeError("قاموس_المزاد exige item carregado (include)")
    seller = auction.seller
    if seller is None:
        raise RuntimeError("قاموس_المزاد exige seller carregado (include)")

    return {
        "id": auction.id,
        "name": item.name,
        "description": item.description,
        "category": item.category,
        "photos": [مسار_الملف(p) for p in (item.photos or [])],
        "seller": مستخدم_مختصر(seller),
        "status": قيمة_الحالة(auction),
        "starting_price": auction.starting_price_cents,
        "current_price": auction.current_price_cents,
        "min_bid": الحد_الأدنى_للمزايدة(auction),
        "bid_count": auction.bid_count,
        "leader": مستخدم_مختصر(auction.leader),
        "winner": مستخدم_مختصر(auction.winner),
        "final_price": auction.final_price_cents,
        "starts_at": iso(auction.starts_at),
        "ends_at": iso(auction.ends_at),
        "created_at": iso(auction.created_at),
    }


def قاموس_المزايدة(bid: models.Bid) -> dict[str, Any]:
    bidder = bid.bidder
    return {
        "id": bid.id,
        "auction_id": bid.auction_id,
        "amount": bid.amount_cents,
        "created_at": iso(bid.created_at),
        "bidder": مستخدم_مختصر(bidder),
        "bidder_name": إخفاء_الاسم(bidder.display_name) if bidder else None,
    }


def حالة_القاعة(
    auction: models.Auction,
    bids: list[models.Bid],
    *,
    participants: int,
    spectators: int,
) -> dict[str, Any]:
    return {
        "auction": قاموس_المزاد(auction),
        "recent_bids": [قاموس_المزايدة(bid) for bid in bids[:RECENT_BIDS]],
        "participants": participants,
        "spectators": spectators,
        "server_time": iso(utcnow()),
    }
