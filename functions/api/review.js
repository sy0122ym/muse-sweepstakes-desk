// Cloudflare Pages Functions: POST /api/review
// ダッシュボードの「確認済みにする」「見送る」ボタンのワンタップ記録用。
// 環境変数 GITHUB_TOKEN を使って sy0122ym/muse-sweepstakes に
// [REVIEW] Issue を作成する。トークンの値はログ・レスポンスに一切出さない。

const REPO = "sy0122ym/muse-sweepstakes";
const ID_RE = /^SW-\d{4}$/;
const ACTIONS = new Set(["CHECKED", "SKIP"]);

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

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

  const title = "[REVIEW] " + campaignId + " " + action;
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
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "muse-sweepstakes-desk",
        "X-GitHub-Api-Version": "2022-11-28",
      },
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
