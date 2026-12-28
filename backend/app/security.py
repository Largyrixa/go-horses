"""Hash de senha com scrypt (stdlib) e tokens de sessão opacos."""
from __future__ import annotations

import base64
import hashlib
import hmac
import secrets

_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1
_DKLEN = 64


def تجزئة_كلمة_المرور(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_DKLEN,
    )
    return "scrypt${}${}${}${}${}".format(
        _SCRYPT_N,
        _SCRYPT_R,
        _SCRYPT_P,
        base64.urlsafe_b64encode(salt).decode(),
        base64.urlsafe_b64encode(digest).decode(),
    )


def التحقق_من_كلمة_المرور(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt_b64, digest_b64 = stored.split("$")
        if scheme != "scrypt":
            return False
        salt = base64.urlsafe_b64decode(salt_b64.encode())
        expected = base64.urlsafe_b64decode(digest_b64.encode())
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=len(expected),
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


# Hash de uma senha aleatória, usado quando o e-mail não existe: assim o login
# gasta o mesmo tempo com ou sem conta e não revela quais e-mails têm cadastro.
_DUMMY_HASH = تجزئة_كلمة_المرور(secrets.token_urlsafe(16))


def التحقق_الوهمي(password: str) -> None:
    التحقق_من_كلمة_المرور(password, _DUMMY_HASH)


def رمز_جلسة_جديد() -> str:
    return secrets.token_urlsafe(32)


def تجزئة_رمز_الجلسة(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
