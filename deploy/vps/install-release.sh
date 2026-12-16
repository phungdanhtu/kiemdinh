#!/usr/bin/env bash
# Cài một bản phát hành NỀN lên máy chủ, tự quay lại bản cũ nếu bản mới không lên.
# Chạy trên máy chủ:  sudo bash install-release.sh /tmp/nen-<mã>.tar.gz
# TRẠNG THÁI: chỉ mới kiểm tra cú pháp (bash -n), chưa chạy thử trên máy chủ thật.
#
# Điều kiện đã chuẩn bị trước (xem README.md): người dùng app-nen, /srv/apps/nen/releases,
# /etc/apps/nen.env, dịch vụ app-nen đã enable.
set -euo pipefail

APP="nen"
BASE="/srv/apps/${APP}"
SERVICE="app-${APP}"
PORT="${PORT:-4101}"
KEEP="${KEEP:-5}"
ARCHIVE="${1:?Dùng: sudo bash install-release.sh /tmp/nen-<mã>.tar.gz}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Cần chạy bằng sudo." >&2
  exit 1
fi
if [ ! -f "${ARCHIVE}" ]; then
  echo "Không thấy tệp ${ARCHIVE}" >&2
  exit 1
fi

ID="$(basename "${ARCHIVE}" .tar.gz)"
ID="${ID#nen-}"
if ! [[ "${ID}" =~ ^[A-Za-z0-9._-]{1,64}$ ]]; then
  echo "Mã phát hành không hợp lệ: ${ID}" >&2
  exit 1
fi

REL="${BASE}/releases/${ID}"
if [ -e "${REL}" ]; then
  echo "Bản ${ID} đã tồn tại, không ghi đè." >&2
  exit 1
fi

PREV=""
if [ -L "${BASE}/current" ]; then
  PREV="$(readlink -f "${BASE}/current")"
fi

echo "[1/4] Giải nén vào ${REL}"
install -d -o "app-${APP}" -g "app-${APP}" "${REL}"
tar -xzf "${ARCHIVE}" -C "${REL}"
if [ ! -f "${REL}/server.js" ]; then
  echo "Gói không hợp lệ: thiếu server.js. Xóa ${REL}." >&2
  rm -rf -- "${REL}"
  exit 1
fi
chown -R "app-${APP}:app-${APP}" "${REL}"

switch_to() {
  ln -sfn "$1" "${BASE}/current.new"
  mv -Tf "${BASE}/current.new" "${BASE}/current"
}

healthy() {
  local i
  for i in $(seq 1 30); do
    # Kiểm tra trang đăng nhập (không phụ thuộc Supabase như /api/health).
    if curl -fsS -o /dev/null "http://127.0.0.1:${PORT}/login"; then
      return 0
    fi
    sleep 1
  done
  return 1
}

echo "[2/4] Chuyển liên kết current và khởi động lại ${SERVICE}"
switch_to "${REL}"
systemctl restart "${SERVICE}"

echo "[3/4] Kiểm tra bản mới"
if healthy; then
  echo "Bản ${ID} chạy tốt."
else
  echo "Bản ${ID} KHÔNG lên được." >&2
  journalctl -u "${SERVICE}" -n 30 --no-pager >&2 || true
  if [ -n "${PREV}" ] && [ -d "${PREV}" ]; then
    echo "Quay lại bản cũ: ${PREV}" >&2
    switch_to "${PREV}"
    systemctl restart "${SERVICE}"
    if healthy; then
      echo "Đã quay lại bản cũ và dịch vụ chạy." >&2
    else
      echo "Bản cũ cũng không lên. Cần kiểm tra thủ công." >&2
    fi
  else
    echo "Không có bản cũ để quay lại." >&2
  fi
  exit 1
fi

echo "[4/4] Dọn các bản cũ (giữ ${KEEP} bản mới nhất)"
CURRENT="$(readlink -f "${BASE}/current")"
COUNT=0
while IFS= read -r dir; do
  COUNT=$((COUNT + 1))
  if [ "${COUNT}" -gt "${KEEP}" ] && [ "${dir}" != "${CURRENT}" ] && [ "${dir}" != "${PREV}" ]; then
    echo "  Xóa ${dir}"
    rm -rf -- "${dir}"
  fi
done < <(find "${BASE}/releases" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' | sort -rn | cut -d' ' -f2-)

echo "Xong. Bản đang chạy: ${CURRENT}"
if [ -n "${PREV}" ]; then
  echo "Muốn quay lại bản trước đó: sudo ln -sfn ${PREV} ${BASE}/current && sudo systemctl restart ${SERVICE}"
fi
