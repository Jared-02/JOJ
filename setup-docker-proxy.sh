#!/usr/bin/env bash
set -euo pipefail

CONFIG_DIR="/etc/systemd/system/docker.service.d"
CONFIG_FILE="${CONFIG_DIR}/http-proxy.conf"

usage() {
  cat <<'EOF'
Usage: ./setup-docker-proxy.sh [options]

Inject Docker daemon proxy settings from the current shell environment.

Options:
  --dry-run      Print the generated systemd drop-in without writing it
  --no-restart   Write config but skip `systemctl restart docker`
  --remove       Remove the injected proxy config and reload Docker
  -h, --help     Show this help message

Environment:
  Reads HTTP_PROXY / HTTPS_PROXY / NO_PROXY first, then lowercase variants.

Examples:
  export HTTP_PROXY=http://127.0.0.1:7890
  export HTTPS_PROXY=http://127.0.0.1:7890
  ./setup-docker-proxy.sh

  ./setup-docker-proxy.sh --dry-run
  ./setup-docker-proxy.sh --remove
EOF
}

pick_env() {
  local primary="${1:-}"
  local secondary="${2:-}"

  if [[ -n "${primary}" ]]; then
    printf '%s' "${primary}"
    return
  fi

  printf '%s' "${secondary}"
}

escape_systemd_value() {
  local value="$1"
  value="${value//\\/\\\\}"
  value="${value//\"/\\\"}"
  printf '%s' "${value}"
}

render_config() {
  local http_proxy="$1"
  local https_proxy="$2"
  local no_proxy="$3"

  printf '[Service]\n'

  if [[ -n "${http_proxy}" ]]; then
    printf 'Environment="HTTP_PROXY=%s"\n' "$(escape_systemd_value "${http_proxy}")"
  fi

  if [[ -n "${https_proxy}" ]]; then
    printf 'Environment="HTTPS_PROXY=%s"\n' "$(escape_systemd_value "${https_proxy}")"
  fi

  if [[ -n "${no_proxy}" ]]; then
    printf 'Environment="NO_PROXY=%s"\n' "$(escape_systemd_value "${no_proxy}")"
  fi
}

wait_for_docker() {
  local attempts=20
  local delay=1

  for ((i = 1; i <= attempts; i += 1)); do
    if docker info >/dev/null 2>&1; then
      return 0
    fi

    sleep "${delay}"
  done

  return 1
}

DRY_RUN=0
RESTART_DOCKER=1
REMOVE_CONFIG=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      DRY_RUN=1
      ;;
    --no-restart)
      RESTART_DOCKER=0
      ;;
    --remove)
      REMOVE_CONFIG=1
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      printf 'Unknown option: %s\n\n' "$1" >&2
      usage >&2
      exit 1
      ;;
  esac

  shift
done

HTTP_PROXY_VALUE="${HTTP_PROXY_VALUE:-$(pick_env "${HTTP_PROXY-}" "${http_proxy-}")}"
HTTPS_PROXY_VALUE="${HTTPS_PROXY_VALUE:-$(pick_env "${HTTPS_PROXY-}" "${https_proxy-}")}"
NO_PROXY_VALUE="${NO_PROXY_VALUE:-$(pick_env "${NO_PROXY-}" "${no_proxy-}")}"

if [[ "${REMOVE_CONFIG}" -eq 0 && -z "${HTTP_PROXY_VALUE}${HTTPS_PROXY_VALUE}" ]]; then
  printf 'Error: set HTTP_PROXY or HTTPS_PROXY before running this script.\n' >&2
  exit 1
fi

if [[ ! -x /usr/bin/docker ]]; then
  printf 'Error: docker is not installed at /usr/bin/docker.\n' >&2
  exit 1
fi

if ! command -v systemctl >/dev/null 2>&1; then
  printf 'Error: systemctl is required to inject Docker daemon proxy settings.\n' >&2
  exit 1
fi

if [[ "${DRY_RUN}" -eq 1 ]]; then
  if [[ "${REMOVE_CONFIG}" -eq 1 ]]; then
    printf 'Would remove %s\n' "${CONFIG_FILE}"
  else
    render_config "${HTTP_PROXY_VALUE}" "${HTTPS_PROXY_VALUE}" "${NO_PROXY_VALUE}"
  fi

  exit 0
fi

if [[ "${EUID}" -ne 0 ]]; then
  if ! command -v sudo >/dev/null 2>&1; then
    printf 'Error: root privileges are required and sudo is not available.\n' >&2
    exit 1
  fi

  exec sudo env \
    HTTP_PROXY_VALUE="${HTTP_PROXY_VALUE}" \
    HTTPS_PROXY_VALUE="${HTTPS_PROXY_VALUE}" \
    NO_PROXY_VALUE="${NO_PROXY_VALUE}" \
    bash "$0" "$@"
fi

if [[ "${REMOVE_CONFIG}" -eq 1 ]]; then
  if [[ -f "${CONFIG_FILE}" ]]; then
    rm -f "${CONFIG_FILE}"
    printf 'Removed %s\n' "${CONFIG_FILE}"
  else
    printf 'No proxy drop-in found at %s\n' "${CONFIG_FILE}"
  fi

  systemctl daemon-reload

  if [[ "${RESTART_DOCKER}" -eq 1 ]]; then
    systemctl restart docker

    if wait_for_docker; then
      printf 'Docker restarted without proxy drop-in.\n'
    else
      printf 'Warning: Docker restart did not become ready in time.\n' >&2
    fi
  else
    printf 'Docker daemon reload complete. Restart skipped.\n'
  fi

  exit 0
fi

GENERATED_CONFIG="$(render_config "${HTTP_PROXY_VALUE}" "${HTTPS_PROXY_VALUE}" "${NO_PROXY_VALUE}")"

install -d -m 0755 "${CONFIG_DIR}"
printf '%s\n' "${GENERATED_CONFIG}" > "${CONFIG_FILE}"

printf 'Wrote Docker proxy drop-in to %s\n' "${CONFIG_FILE}"
systemctl daemon-reload

if [[ "${RESTART_DOCKER}" -eq 1 ]]; then
  systemctl restart docker

  if wait_for_docker; then
    docker info --format 'HTTPProxy={{.HTTPProxy}} HTTPSProxy={{.HTTPSProxy}} NoProxy={{.NoProxy}}'
  else
    printf 'Warning: Docker restart did not become ready in time.\n' >&2
    exit 1
  fi
else
  printf 'Config written. Run `sudo systemctl restart docker` when ready.\n'
fi
