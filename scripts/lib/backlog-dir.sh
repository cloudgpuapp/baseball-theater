# Where the backlog's records are (S293), for the shell tools: the shell form of
# scripts/backlog-vault/backlog-dir.ts, which documents the order and gives the same answer (its tests compare the
# two). Sourced, not executed; `backlog_resolve` reads the working directory's checkout.
#
# Order: BT_BACKLOG_DIR holding AUDIT.md; else <main checkout>/.backlog holding AUDIT.md (the main checkout found
# through `git rev-parse --git-common-dir`, so every worktree shares one); else the product tree's own docs/v3/ when
# docs/v3/AUDIT.md is there (today's layout); else none. A folder without AUDIT.md (the backlog repository before
# S294's cut holds only a README) is passed over with one warning naming it.
#
# backlog_resolve exports BT_BACKLOG_LAYOUT (separate | inline | none) and BT_BACKLOG_ROOT, _LEDGER, _RECORDS,
# _FRAME, _NOTES, _GIT (the records' repository, for `git -C`), _GIT_DIR, _MAIN_REF (where its published state is
# read), _INDEX, _RUNS and _PENDING (S295's; nothing reads them yet). In today's layout they are the product-relative
# paths the tools always used (docs/v3/AUDIT.md, docs/v3/audit, `.`, origin/stage), so every answer is unchanged; in
# the separate layout they are absolute, the records' repository is the backlog checkout read at origin/main, and
# BT_AUDIT_LEDGER (which audit.sh, checks.sh, search.ts, text-records.ts, runs.ts and both debt scripts already
# honour) is exported as <dir>/AUDIT.md unless the caller set it.

# _bt_git_out <dir> <git args…> — git's trimmed stdout in <dir>, or nothing (status 1) when it fails.
_bt_git_out() {
  local d="$1"
  shift
  git -C "$d" "$@" 2>/dev/null
}

backlog_resolve() {
  local dir main top c what pairs=() git
  main="$(_bt_git_out . rev-parse --path-format=absolute --git-common-dir)" && main="$(dirname "$main")" || main="$(pwd -P)"
  # BT_BACKLOG_DIR is resolved against the working directory, as resolveBacklog resolves it against its root.
  if [ -n "${BT_BACKLOG_DIR:-}" ]; then
    dir="$(cd "$BT_BACKLOG_DIR" 2>/dev/null && pwd -P)" || case "$BT_BACKLOG_DIR" in
      /*) dir="${BT_BACKLOG_DIR%/}" ;;
      *) dir="$(pwd -P)/${BT_BACKLOG_DIR%/}" ;;
    esac
    pairs+=("$dir"$'\t'"BT_BACKLOG_DIR")
  fi
  [ -e "$main/.backlog" ] && pairs+=("$main/.backlog"$'\t'"the main checkout's .backlog")
  BT_BACKLOG_LAYOUT=none
  for c in ${pairs[@]+"${pairs[@]}"}; do
    dir="${c%%$'\t'*}"
    what="${c#*$'\t'}"
    if [ -f "$dir/AUDIT.md" ]; then
      git="$(_bt_git_out "$dir" rev-parse --show-toplevel)" || git="$dir"
      BT_BACKLOG_LAYOUT=separate
      BT_BACKLOG_ROOT="$dir"
      BT_BACKLOG_LEDGER="$dir/AUDIT.md"
      BT_BACKLOG_RECORDS="$dir/audit"
      BT_BACKLOG_FRAME="$dir/frame"
      BT_BACKLOG_NOTES="$dir"
      BT_BACKLOG_GIT="$git"
      BT_BACKLOG_GIT_DIR="$(_bt_git_out "$git" rev-parse --path-format=absolute --git-common-dir)"
      BT_BACKLOG_MAIN_REF=origin/main
      BT_BACKLOG_INDEX="$dir/audit.jsonl"
      BT_BACKLOG_RUNS="$dir/runs"
      BT_BACKLOG_PENDING="$dir/pending"
      : "${BT_AUDIT_LEDGER:=$BT_BACKLOG_LEDGER}"
      export BT_AUDIT_LEDGER
      break
    fi
    if [ -z "${_BT_BACKLOG_WARNED:-}" ]; then
      echo "backlog: ${what} (${dir}) holds no AUDIT.md, so it is passed over (the backlog repository before S294's cut holds only a README)" >&2
    fi
  done
  [ "${#pairs[@]}" -gt 0 ] && _BT_BACKLOG_WARNED=1
  if [ "$BT_BACKLOG_LAYOUT" = none ]; then
    top="$(_bt_git_out . rev-parse --show-toplevel)" || top="$(pwd)"
    BT_BACKLOG_MAIN_REF=origin/stage
    if [ -f "$top/docs/v3/AUDIT.md" ]; then
      BT_BACKLOG_LAYOUT=inline
      BT_BACKLOG_ROOT=docs/v3
      BT_BACKLOG_LEDGER=docs/v3/AUDIT.md
      BT_BACKLOG_RECORDS=docs/v3/audit
      BT_BACKLOG_FRAME=docs/v3/backlog/frame
      BT_BACKLOG_NOTES=docs/v3/backlog
      BT_BACKLOG_GIT=.
      BT_BACKLOG_GIT_DIR="$(_bt_git_out "$top" rev-parse --path-format=absolute --git-common-dir)"
      BT_BACKLOG_INDEX=docs/v3/audit.jsonl
      BT_BACKLOG_RUNS="$main/.run"
      BT_BACKLOG_PENDING="$main/.pending"
    else
      BT_BACKLOG_ROOT="" BT_BACKLOG_LEDGER="" BT_BACKLOG_RECORDS="" BT_BACKLOG_FRAME="" BT_BACKLOG_NOTES=""
      BT_BACKLOG_GIT="" BT_BACKLOG_GIT_DIR="" BT_BACKLOG_INDEX="" BT_BACKLOG_RUNS="" BT_BACKLOG_PENDING=""
    fi
  fi
  export BT_BACKLOG_LAYOUT BT_BACKLOG_ROOT BT_BACKLOG_LEDGER BT_BACKLOG_RECORDS BT_BACKLOG_FRAME BT_BACKLOG_NOTES \
    BT_BACKLOG_GIT BT_BACKLOG_GIT_DIR BT_BACKLOG_MAIN_REF BT_BACKLOG_INDEX BT_BACKLOG_RUNS BT_BACKLOG_PENDING
}

# backlog_print — the resolved paths as backlog-dir.ts `print` prints them, one NAME=value line each.
backlog_print() {
  local n
  for n in LAYOUT ROOT LEDGER RECORDS FRAME NOTES GIT GIT_DIR MAIN_REF INDEX RUNS PENDING; do
    eval "printf 'BT_BACKLOG_%s=%s\n' \"\$n\" \"\${BT_BACKLOG_${n}:-}\""
  done
}

# backlog_rel <path> — a records path relative to the records' repository (`git -C "$BT_BACKLOG_GIT"` reads it so):
# unchanged in today's layout, where both are product-relative; the part under BT_BACKLOG_GIT when separate.
backlog_rel() {
  [ "$1" = "${BT_BACKLOG_GIT:-}" ] && { echo .; return; }
  case "$1" in
    "$BT_BACKLOG_GIT"/*) printf '%s\n' "${1#"$BT_BACKLOG_GIT"/}" ;;
    *) printf '%s\n' "$1" ;;
  esac
}
