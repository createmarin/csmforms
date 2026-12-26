export function getTurnstileSiteKey(): string {
  return (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();
}

export function isTurnstileEnabled(): boolean {
  return Boolean(getTurnstileSiteKey());
}

export interface TurnstileVerifyResult {
  ok: boolean;
  skipped?: boolean;
  message?: string;
}

/**
 * Calls POST /api/verify-turnstile (Node server.ts in dev/preview, PHP on CoreServer).
 * When VITE_TURNSTILE_SITE_KEY is unset, automatically skips without blocking submission.
 */
export async function verifyTurnstileToken(token: string): Promise<TurnstileVerifyResult> {
  if (!isTurnstileEnabled()) {
    return { ok: true, skipped: true };
  }

  if (!token) {
    return {
      ok: false,
      message: 'ボット検証チェックを完了してから送信してください。',
    };
  }

  try {
    const res = await fetch('/api/verify-turnstile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      skipped?: boolean;
      message?: string;
    };

    if (res.ok && data.ok) {
      return { ok: true, skipped: Boolean(data.skipped) };
    }

    return {
      ok: false,
      message: data.message || 'ボット検証を通過できませんでした。もう一度お試しください。',
    };
  } catch {
    return {
      ok: false,
      message: '検証サーバーへの接続に失敗しました。通信環境をご確認のうえ再度お試しください。',
    };
  }
}
