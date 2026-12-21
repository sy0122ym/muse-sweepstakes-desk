// Cloudflare Pages Functions: POST /api/review
// ダッシュボードの「確認済みにする」「見送る」ボタンのワンタップ記録用。
//
// 認証: 環境変数 REVIEW_SECRET（合言葉）が必須。リクエストヘッダ
// X-Review-Key と一致しない場合は 401。REVIEW_SECRET 未設定時は 503
// を返し、フロント側は従来の Issue 起票リンクへフォールバックする。
// 冪等化: 同一タイトルの OPEN Issue が既にある場合は新規作成せず
// deduped:true で 200 を返す。
// 環境変数 GITHUB_TOKEN を使って sy0122ym/muse-sweepstakes に
// [REVIEW] Issue を作成する。シークレット類の値はログ・レスポンスに
// 一切出さない。

const REPO = "sy0122ym/muse-sweepstakes";
const ID_RE = /^SW-\d{4}$/;
const ACTIONS = new Set(["CHECKED", "SKIP"]);

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function ghHeaders(token) {
  return {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "User-Agent": "muse-sweepstakes-desk",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

export async function onRequestPost(context) {
  const { request, env } = context;

  // --- 認証（入力検証より前に行う） ---
  const secret = env.REVIEW_SECRET;
  if (!secret) {
    // 合言葉未設定時はフロント側が従来の Issue 起票リンクへフォールバックする
    return json({ ok: false, error: "review_secret_not_configured" }, 503);
  }
  if (request.headers.get("X-Review-Key") !== secret) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  // --- 入力検証 ---
  let payload;
  try {
    payload = await request.json();
  } catch (e) {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const campaignId = payload && payload.campaign_id;
  const action = payload && payload.action;
  if (
    typeof campaignId !== "string" ||
    !ID_RE.test(campaignId) ||
    typeof action !== "string" ||
    !ACTIONS.has(action)
  ) {
    return json({ ok: false, error: "invalid_params" }, 400);
  }

  const token = env.GITHUB_TOKEN;
  if (!token) {
    // トークン未設定時はフロント側が従来の Issue 起票リンクへフォールバックする
    return json({ ok: false, error: "github_token_not_configured" }, 503);
  }

  const title = "[REVIEW] " + campaignId + " " + action;

  // --- 冪等化：同一タイトルの OPEN Issue があれば作成しない ---
  let listRes;
  try {
    listRes = await fetch(
      "https://api.github.com/repos/" + REPO + "/issues?state=open&per_page=100",
      { method: "GET", headers: ghHeaders(token) }
    );
  } catch (e) {
    return json({ ok: false, error: "github_unreachable" }, 502);
  }
  if (!listRes.ok) {
    return json({ ok: false, error: "github_error", status: listRes.status }, 502);
  }
  const openIssues = await listRes.json().catch(() => []);
  if (Array.isArray(openIssues)) {
    const dup = openIssues.find((i) => i && i.title === title);
    if (dup) {
      return json(
        {
          ok: true,
          deduped: true,
          campaign_id: campaignId,
          action,
          issue_number: typeof dup.number === "number" ? dup.number : null,
        },
        200
      );
    }
  }

  // --- Issue 作成 ---
  const nowJst = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());

  const body = [
    "campaign_id: " + campaignId,
    "操作種別: " + action,
    "受付時刻: " + nowJst + " (JST)",
    "経由: Webダッシュボード /api/review",
  ].join("\n");

  let ghRes;
  try {
    ghRes = await fetch("https://api.github.com/repos/" + REPO + "/issues", {
      method: "POST",
      headers: ghHeaders(token),
      body: JSON.stringify({ title, body }),
    });
  } catch (e) {
    return json({ ok: false, error: "github_unreachable" }, 502);
  }

  if (!ghRes.ok) {
    return json({ ok: false, error: "github_error", status: ghRes.status }, 502);
  }

  const issue = await ghRes.json().catch(() => ({}));
  return json(
    {
      ok: true,
      deduped: false,
      campaign_id: campaignId,
      action,
      issue_number: issue && typeof issue.number === "number" ? issue.number : null,
    },
    200
  );
}

// POST 以外は受け付けない
export async function onRequest(context) {
  if (context.request.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }
  return onRequestPost(context);
}
