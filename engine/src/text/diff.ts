/** Word-level diff (LCS) between source and output, merged into equal / replace / insert / delete ops. */
import type { DiffOp } from "contract";

const tokens = (s: string) => s.match(/\s+|[^\s]+/g) ?? [];

export function wordDiff(a: string, b: string): DiffOp[] {
  const A = tokens(a), B = tokens(b);
  const n = A.length, m = B.length;
  if (n * m > 4_000_000) return [{ op: "replace", from: a, to: b }]; // keep memory bounded on huge inputs
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const raw: { op: "equal" | "insert" | "delete"; text: string }[] = [];
  let i = 0, j = 0;
  const push = (op: "equal" | "insert" | "delete", text: string) => {
    const last = raw.at(-1);
    if (last && last.op === op) last.text += text; else raw.push({ op, text });
  };
  while (i < n && j < m) {
    if (A[i] === B[j]) { push("equal", A[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push("delete", A[i]); i++; }
    else { push("insert", B[j]); j++; }
  }
  while (i < n) push("delete", A[i++]);
  while (j < m) push("insert", B[j++]);
  const out: DiffOp[] = [];
  for (let k = 0; k < raw.length; k++) {
    const r = raw[k], nx = raw[k + 1];
    if (r.op === "delete" && nx?.op === "insert") { out.push({ op: "replace", from: r.text, to: nx.text }); k++; }
    else out.push(r);
  }
  return out;
}
