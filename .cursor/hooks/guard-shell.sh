#!/usr/bin/env bash
# Хук beforeShellExecution: блокирует опасные команды, а при git commit
# проверяет staged-файлы на scorecard, resume-review и персональные данные и запускает проверку ссылок.
# JSON со stdin разбирается через node, jq не нужен.

set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
INPUT="$(cat)"

json_msg() {
  node -e 'const [perm, user, agent] = process.argv.slice(1); const out = { permission: perm }; if (user) out.user_message = user; if (agent) out.agent_message = agent; process.stdout.write(JSON.stringify(out));' "$@"
}

allow() {
  json_msg allow "${1:-}"
  exit 0
}

deny() {
  json_msg deny "$1" "$2"
  exit 0
}

CMD="$(printf '%s' "$INPUT" | node -e '
  let raw = "";
  process.stdin.on("data", (d) => (raw += d));
  process.stdin.on("end", () => {
    try {
      const data = JSON.parse(raw);
      process.stdout.write(typeof data.command === "string" ? data.command : "");
    } catch {}
  });
')"

[[ -z "$CMD" ]] && allow

# 1. Опасные команды
if printf '%s' "$CMD" | grep -Eq 'git[[:space:]]+push[^|;&]*(--force|-f([[:space:]]|$))'; then
  deny "Заблокировано: force push." "Хук guard-shell запрещает git push --force. Если это действительно нужно, пользователь выполнит команду сам."
fi
if printf '%s' "$CMD" | grep -Eq 'git[[:space:]]+reset[[:space:]]+--hard'; then
  deny "Заблокировано: git reset --hard." "Хук guard-shell запрещает git reset --hard."
fi
if printf '%s' "$CMD" | grep -Eq 'rm[[:space:]]+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)'; then
  deny "Заблокировано: рекурсивное принудительное удаление (rm -rf)." "Хук guard-shell запрещает rm -rf. Удаляй файлы точечно и только по запросу пользователя."
fi
if printf '%s' "$CMD" | grep -Eq 'rm[[:space:]]' && printf '%s' "$CMD" | grep -Eq '(--recursive|(^|[[:space:]])-[a-zA-Z]*r)' && printf '%s' "$CMD" | grep -Eq '(--force|(^|[[:space:]])-[a-zA-Z]*f)'; then
  deny "Заблокировано: рекурсивное принудительное удаление (rm -rf)." "Хук guard-shell запрещает rm -rf. Удаляй файлы точечно и только по запросу пользователя."
fi

# 2. git commit
GIT_COMMIT_RE='git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+commit([[:space:]]|$)'
if ! printf '%s' "$CMD" | grep -Eq "$GIT_COMMIT_RE"; then
  allow
fi

cd "$ROOT" || allow

ALL_FLAG=0
if printf '%s' "$CMD" | grep -Eq 'commit[^|;&]*([[:space:]]-[a-zA-Z]*a[a-zA-Z]*([[:space:]]|$)|--all)'; then
  ALL_FLAG=1
fi

# Файлы, которые попадут в коммит: staged, плюс изменённые tracked-файлы при commit -a
FILES="$(git diff --cached --name-only --diff-filter=ACMR 2>/dev/null)"
if [[ "$ALL_FLAG" == 1 ]]; then
  FILES="$FILES
$(git diff --name-only --diff-filter=ACMR 2>/dev/null)"
fi

PROBLEMS=""

# 2a. scorecard-файлы и файлы ревью резюме
SCORECARDS="$(printf '%s\n' "$FILES" | sed '/^$/d' | sort -u | grep -E '(^|/)scorecard-[^/]*[.]md$' || true)"
if [[ -n "$SCORECARDS" ]]; then
  PROBLEMS="В коммит попали файлы с оценками моков (scorecard): $(printf '%s' "$SCORECARDS" | tr '\n' ' ')."
fi
RESUME_REVIEWS="$(printf '%s\n' "$FILES" | sed '/^$/d' | sort -u | grep -E '(^|/)resume-review-[^/]*[.]md$' || true)"
if [[ -n "$RESUME_REVIEWS" ]]; then
  PROBLEMS="$PROBLEMS В коммит попали файлы ревью резюме: $(printf '%s' "$RESUME_REVIEWS" | tr '\n' ' ')."
fi

# 2b. Персональные данные в добавляемых строках
DIFF="$(git diff --cached -U0 --diff-filter=ACMR 2>/dev/null | grep -E '^[+]' | grep -Ev '^[+][+][+]' || true)"
if [[ "$ALL_FLAG" == 1 ]]; then
  DIFF="$DIFF
$(git diff -U0 --diff-filter=ACMR 2>/dev/null | grep -E '^[+]' | grep -Ev '^[+][+][+]' || true)"
fi

PII="$(printf '%s\n' "$DIFF" | node -e '
  let raw = "";
  process.stdin.on("data", (d) => (raw += d));
  process.stdin.on("end", () => {
    const found = new Set();
    const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}/g;
    const placeholderEmail = /^(you|your|name|username|user|example|email|mail|ivan|john|candidate)@|@(example[.](com|org|net)|mail[.]com|domain[.]|test[.])/i;
    const phoneRe = /(^|[^0-9])([+]?7|8)[ \t(-]*[0-9]{3}[ \t)-]*[0-9]{3}[ -]*[0-9]{2}[ -]*[0-9]{2}([^0-9]|$)/g;
    const resumeRe = /hh[.]ru[/]resume[/][A-Za-z0-9]{6,}/g;
    for (const line of raw.split("\n")) {
      for (const m of line.match(emailRe) || []) {
        if (!placeholderEmail.test(m) && !/[.](png|jpg|svg|md|tsx?)$/i.test(m)) found.add("email " + m);
      }
      for (const m of line.match(phoneRe) || []) found.add("телефон " + m.trim());
      for (const m of line.match(resumeRe) || []) found.add("ссылка на резюме " + m);
    }
    process.stdout.write([...found].slice(0, 10).join("; "));
  });
')"
if [[ -n "$PII" ]]; then
  PROBLEMS="$PROBLEMS Похоже на персональные данные в добавляемых строках: $PII."
fi

if [[ -n "$PROBLEMS" ]]; then
  deny "Коммит заблокирован: репозиторий публичный.$PROBLEMS" "Хук guard-shell остановил git commit. $PROBLEMS Убери эти файлы или данные из staged и сообщи пользователю."
fi

# 2c. Проверка ссылок: только предупреждение, коммит не блокируется
LINK_MSG=""
if command -v node >/dev/null 2>&1 && [[ -f .cursor/scripts/check-links.mjs ]]; then
  LINK_OUT="$(node .cursor/scripts/check-links.mjs 2>&1 || true)"
  if printf '%s' "$LINK_OUT" | grep -q '^Битые ссылки'; then
    LINK_MSG="$(printf '%s' "$LINK_OUT" | head -n 1) Подробности: node .cursor/scripts/check-links.mjs"
  fi
fi

allow "$LINK_MSG"
