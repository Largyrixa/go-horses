"""أخطاء بالصيغة التي تفهمها الواجهة: {"error": {"code", "message", "min_bid"?}}."""
from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("gohorses.errors")


class ApiError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        *,
        min_bid: int | None = None,
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.min_bid = min_bid
        self.extra = extra or {}


def _payload(code: str, message: str, *, min_bid: int | None = None, **extra: Any) -> dict:
    error: dict[str, Any] = {"code": code, "message": message}
    if min_bid is not None:
        error["min_bid"] = min_bid
    error.update(extra)
    return {"error": error}


# Nomes de campo e mensagens de validação em português: o frontend mostra o
# texto do erro direto para o usuário.
_FIELD_LABELS = {
    "display_name": "اسم العرض",
    "email": "E-mail",
    "password": "Senha",
    "monthly_income_cents": "الدخل الشهري",
    "name": "اسم الغرض",
    "description": "الوصف",
    "category": "Categoria",
    "photos": "Fotos",
    "starting_price": "السعر الابتدائي",
    "starts_at": "البداية",
    "duration_seconds": "المدة",
    "amount": "قيمة المزايدة",
    "filename": "اسم الملف",
    "content_type": "نوع الملف",
    "size": "حجم الملف",
    "page": "الصفحة",
    "q": "Busca",
    "status": "Estado",
    "token": "رابط الرفع",
    "Idempotency-Key": "ترويسة Idempotency-Key",
}

_HTTP_MESSAGES = {
    400: "طلب غير صالح.",
    401: "سجّل الدخول للمتابعة.",
    403: "ليست لديك صلاحية لذلك.",
    404: "المورد غير موجود.",
    405: "الطريقة غير مسموحة.",
    413: "المحتوى كبير جدًا.",
    415: "نوع المحتوى غير مدعوم.",
    429: "طلبات كثيرة. حاول بعد قليل.",
}


def _validation_message(error: dict[str, Any]) -> str:
    kind = str(error.get("type", ""))
    ctx = error.get("ctx") or {}
    parts = [part for part in error.get("loc", []) if part not in {"body", "query", "path", "header"}]
    field = next((str(part) for part in parts if isinstance(part, str)), "")
    label = _FIELD_LABELS.get(field, field)

    if kind in {"json_invalid", "model_attributes_type", "dict_type"}:
        return "محتوى الطلب ليس JSON صالحًا."
    if kind == "missing":
        detail = "مطلوب"
    elif kind in {"string_too_short", "too_short"}:
        detail = f"يجب ألا يقل عن {ctx.get('min_length', 1)} " + (
            "عناصر" if kind == "too_short" else "حرفًا"
        )
    elif kind in {"string_too_long", "too_long"}:
        detail = f"يجب ألا يزيد عن {ctx.get('max_length', '?')} " + (
            "عناصر" if kind == "too_long" else "حرفًا"
        )
    elif kind in {"greater_than", "greater_than_equal"}:
        bound = ctx.get("gt", ctx.get("ge"))
        detail = f"يجب أن يكون أكبر {'من' if kind == 'greater_than' else 'من أو يساوي'} {bound}"
    elif kind in {"less_than", "less_than_equal"}:
        bound = ctx.get("lt", ctx.get("le"))
        detail = f"يجب أن يكون أصغر {'من' if kind == 'less_than' else 'من أو يساوي'} {bound}"
    elif kind.startswith("int") or kind == "finite_number":
        detail = "يجب أن يكون عددًا صحيحًا"
    elif kind.startswith("string"):
        detail = "يجب أن يكون نصًا"
    elif kind.startswith(("datetime", "date")):
        detail = "يجب أن يكون تاريخًا ووقتًا صالحين"
    elif kind.startswith("list"):
        detail = "يجب أن يكون قائمة"
    elif field == "email":
        detail = "غير صالح"
    else:
        detail = "غير صالح"
    return f"{label}: {detail}." if label else "بيانات غير صالحة."


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_payload(exc.code, exc.message, min_bid=exc.min_bid, **exc.extra),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = exc.errors()
        message = _validation_message(errors[0]) if errors else "بيانات غير صالحة."
        return JSONResponse(
            status_code=422,
            content=_payload("validation_error", message),
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        message = _HTTP_MESSAGES.get(exc.status_code, "خطأ في الطلب.")
        return JSONResponse(
            status_code=exc.status_code,
            content=_payload("http_error", message),
        )

    @app.exception_handler(Exception)
    async def unexpected_handler(_: Request, exc: Exception) -> JSONResponse:
        log.exception("خطأ غير متوقع", exc_info=exc)
        return JSONResponse(
            status_code=500,
            content=_payload(
                "internal_error",
                "خطأ داخلي في الخادم. حاول مجددًا.",
            ),
        )
