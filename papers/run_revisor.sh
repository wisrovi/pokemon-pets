#!/usr/bin/env bash
set -euo pipefail

PAPER_NAME="${1:-}"
if [ -z "$PAPER_NAME" ]; then
  echo "Usage: $0 <paper_dir_name>"
  exit 1
fi

PAPERS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAPER_DIR="$PAPERS_DIR/$PAPER_NAME"

if [ ! -d "$PAPER_DIR" ]; then
  echo "Paper not found: $PAPER_DIR"
  exit 1
fi

PROMPT_FILE=$(mktemp)
OUT_FILE=$(mktemp)
CLEAN_CFG=$(mktemp --suffix=.json)
echo '{"$schema": "https://opencode.ai/config.json", "mcp": {}}' > "$CLEAN_CFG"

BENCH_JSON=$(ls "$PAPER_DIR"/evidencias/*.json 2>/dev/null | head -n 1 || true)

cat > "$PROMPT_FILE" <<EOF
You are an IEEE Senior Peer Reviewer (20+ years experience). Do NOT invoke any skills or explore other directories. Evaluate ONLY the manuscript and data provided below using 3 internal lenses:
- Subagent A: AI-detection & academic voice (burstiness, active voice, no LLM buzzwords).
- Subagent B: Bibliography & author check (real DOIs/authors, must list William Steve Rodriguez Villamizar (wisrovi rodriguez), wisrovi-suit, NEVER eCaptureDtech).
- Subagent C: Technical rigor & exact numeric consistency against the benchmark JSON.

Output ONLY a Markdown review report starting with:
## IEEE Peer Review Report — ${PAPER_NAME}
Include:
- **Veredicto:** [ACEPTADO | CAMBIOS MENORES | REVISIÓN MAYOR | RECHAZADO]
- Subagent A, B, C findings
- Strengths & Weaknesses
- Action Plan (if any)

=== en/main.tex ===
$(cat "$PAPER_DIR/en/main.tex")

=== en/references.bib ===
$(cat "$PAPER_DIR/en/references.bib")

=== benchmark JSON ===
$(if [ -n "$BENCH_JSON" ]; then cat "$BENCH_JSON"; else echo "N/A"; fi)
EOF

cd "$PAPER_DIR"
OPENCODE_CONFIG="$CLEAN_CFG" timeout 90 /home/william.rodriguez/.opencode/bin/opencode run -m opencode/nemotron-3.5-lightning-free "$(cat "$PROMPT_FILE")" > "$OUT_FILE" 2>&1 || true

# Strip ANSI/banner header and keep from ## IEEE Peer Review Report onwards if present
if grep -q "## IEEE Peer Review Report" "$OUT_FILE"; then
  sed -n '/## IEEE Peer Review Report/,$p' "$OUT_FILE" > "$PAPER_DIR/IEEE_REVIEW_VERDICT.md"
else
  cat "$OUT_FILE" > "$PAPER_DIR/IEEE_REVIEW_VERDICT.md"
fi

if grep -qiE "Veredicto:\*?\*?\s*ACEPTADO|ACCEPTED" "$PAPER_DIR/IEEE_REVIEW_VERDICT.md"; then
  printf "STATUS: APPROVED\nROUND: 1\n" > "$PAPER_DIR/WORKFLOW_STATE.md"
else
  printf "STATUS: IN_REVIEW\nROUND: 1\n" > "$PAPER_DIR/WORKFLOW_STATE.md"
fi
echo "DONE" > "$PAPER_DIR/.freebuff_done"

rm -f "$PROMPT_FILE" "$OUT_FILE" "$CLEAN_CFG"
echo "REVIEW_COMPLETE: $PAPER_NAME -> $(head -n 1 "$PAPER_DIR/WORKFLOW_STATE.md")"
