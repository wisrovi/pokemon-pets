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
EN_PAGES=$(pdfinfo "$PAPER_DIR/en/main.pdf" | awk '/Pages:/{print $2}')
ES_PAGES=$(pdfinfo "$PAPER_DIR/es/main.pdf" | awk '/Pages:/{print $2}')
EN_OVER=$(grep -c "Overfull" "$PAPER_DIR/en/main.log" 2>/dev/null || echo "0")
ES_OVER=$(grep -c "Overfull" "$PAPER_DIR/es/main.log" 2>/dev/null || echo "0")

cat > "$PROMPT_FILE" <<EOF
You are an IEEE Senior Peer Reviewer (20+ years experience). Do NOT invoke any tools, skills, or explore directories. Evaluate ONLY the manuscript and verified build metrics provided below using 3 internal lenses:
- Subagent A: AI-detection & academic voice (burstiness, active voice, zero LLM buzzwords).
- Subagent B: Bibliography & author check (real DOIs/authors, all BibTeX keys cited, author must be William Steve Rodriguez Villamizar (wisrovi rodriguez), wisrovi-suit, NEVER eCaptureDtech).
- Subagent C: Technical rigor, layout (3-6 pages, 0 Overfull hbox), ablation study, Threats to Validity, and exact numeric consistency against the benchmark JSON.

Output ONLY a Markdown review report starting with:
## IEEE Peer Review Report (OpenCode) — ${PAPER_NAME}
Include:
- **Veredicto:** [ACEPTADO | CAMBIOS MENORES | REVISIÓN MAYOR | RECHAZADO]
- Subagent A, B, C findings
- Strengths & Weaknesses
- Action Plan (if any)

=== Build & Layout Telemetry ===
en/main.pdf pages: ${EN_PAGES}, en/main.log Overfull count: ${EN_OVER}
es/main.pdf pages: ${ES_PAGES}, es/main.log Overfull count: ${ES_OVER}

=== en/main.tex ===
$(cat "$PAPER_DIR/en/main.tex")

=== en/references.bib ===
$(cat "$PAPER_DIR/en/references.bib")

=== benchmark JSON ===
$(if [ -n "$BENCH_JSON" ]; then cat "$BENCH_JSON"; else echo "N/A"; fi)
EOF

cd "$PAPER_DIR"
OPENCODE_CONFIG="$CLEAN_CFG" timeout 180 /home/william.rodriguez/.opencode/bin/opencode run -m opencode/nemotron-3.5-lightning-free "$(cat "$PROMPT_FILE")" > "$OUT_FILE" 2>&1 || true

if grep -q "## IEEE Peer Review Report" "$OUT_FILE"; then
  {
    echo ""
    echo "---"
    sed -n '/## IEEE Peer Review Report/,$p' "$OUT_FILE"
  } >> "$PAPER_DIR/IEEE_REVIEW_VERDICT.md"
  if grep -qiE "Veredicto:\*?\*?\s*ACEPTADO|ACCEPTED" "$OUT_FILE"; then
    printf "STATUS: APPROVED\nROUND: OPENCODE_VERIFIED\n" > "$PAPER_DIR/WORKFLOW_STATE.md"
  else
    printf "STATUS: IN_REVIEW\nROUND: OPENCODE_VERIFIED\n" > "$PAPER_DIR/WORKFLOW_STATE.md"
  fi
  echo "DONE" > "$PAPER_DIR/.freebuff_done"
  echo "OPENCODE_REVIEW_OK: $PAPER_NAME -> $(head -n 1 "$PAPER_DIR/WORKFLOW_STATE.md")"
else
  echo "OPENCODE_NO_REPORT: $PAPER_NAME"
  tail -n 15 "$OUT_FILE"
fi

rm -f "$PROMPT_FILE" "$OUT_FILE" "$CLEAN_CFG"
