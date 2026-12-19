/**
 * Docs-only additions to the API reference in @/lib/api: representative error responses per endpoint, in the exact
 * error format the engine returns (contract ApiError). Response field tables are generated from the contract.
 */
import { fidelityFailed } from "@/lib/api-examples";

type ErrorExample = { status: number; label: string; body: Record<string, unknown> };
const err = (status: number, type: string, code: string, message: string, extra: Record<string, unknown> = {}): ErrorExample => ({
  status, label: `${status}`, body: { error: { type, code, message, ...extra, request_id: "req_01JD4RA1B6", doc_url: `/docs/errors#${code}` } },
});

export const errorExamples: Record<string, ErrorExample[]> = {
  rewrite: [
    { status: 422, label: "422", body: fidelityFailed },
    err(402, "billing_error", "insufficient_words", "Your allowance is used and pay as you go is off, or its monthly cap is reached. Nothing was processed. This request needs 2400 words; 1180 are left in this period's allowance.", { words_needed: 2400, plan_words_remaining: 1180 }),
    err(403, "permission_error", "permission_denied", "Deep strength needs the Pro API or Ultra API plan.", { param: "strength" }),
  ],
  detect: [
    err(400, "invalid_request_error", "text_too_short", "Detect needs at least 40 words; got 19.", { param: "text" }),
    err(403, "permission_error", "permission_denied", "Calibrating Detect to a writer needs the Pro API or Ultra API plan.", { param: "calibrate_to" }),
  ],
  "voices-create": [err(400, "invalid_request_error", "text_too_short", "Voice samples need at least 1200 words in total; got 640.", { param: "samples" })],
  "voices-get": [err(404, "invalid_request_error", "not_found", "No voice voice_8f2k1x.", { param: "voice_id" })],
  "voices-delete": [err(404, "invalid_request_error", "not_found", "No voice voice_8f2k1x.", { param: "voice_id" })],
  usage: [err(400, "invalid_request_error", "invalid_request", "start: Invalid ISO date", { param: "start" })],
  "jobs-get": [
    err(410, "invalid_request_error", "result_expired", "The result of job job_01JD4QC7 was already delivered (sync response, an earlier GET, the event stream or a webhook) or was not collected within 60 minutes, and has been deleted. We don't keep a copy.", { param: "job_id" }),
    err(404, "invalid_request_error", "not_found", "No job job_01JD4QC7.", { param: "job_id" }),
  ],
  "jobs-events": [err(404, "invalid_request_error", "not_found", "No job job_01JD4QC7.", { param: "job_id" })],
};
