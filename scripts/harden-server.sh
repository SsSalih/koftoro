#!/usr/bin/env bash
# Koftoro - Cok Servisli Sunucu Guvenlik Denetimi ve Kesintisiz Sertlestirme Betigi
#
# Kullanim:
#   bash scripts/harden-server.sh --audit            (Sadece okur, hicbir seyi degistirmez)
#   sudo bash scripts/harden-server.sh --apply-safe  (Kesintisiz temel korumalar: fail2ban, otomatik guvenlik guncellemesi, kernel sysctl)
#
# NOT: --apply-safe modu UFW port kurallarina, Docker portlarina veya SSH giris yontemine
#      ASLA dokunmaz; yayindaki web siteniz, todolist ve mobil uygulamalariniz etkilenmez.

set -euo pipefail

MODE="${1:---audit}"

print_header() {
  echo ""
  echo "================================================================"
  echo "  $1"
  echo "================================================================"
}

run_audit() {
  print_header "1. Acik Portlar (Dinleyen Servisler)"
  if command -v ss >/dev/null 2>&1; then
    ss -tulpn 2>/dev/null || ss -tuln
  elif command -v netstat >/dev/null 2>&1; then
    netstat -tulpn 2>/dev/null || netstat -tuln
  else
    echo "ss veya netstat bulunamadi."
  fi

  print_header "2. Calisan Docker Konteynerleri ve Portlari"
  if command -v docker >/dev/null 2>&1; then
    docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>/dev/null || echo "Docker calismiyor veya sudo yetkisi gerekiyor."
  else
    echo "Docker kurulu degil."
  fi

  print_header "3. Ters Proxy / Tunel Durumu (Nginx, Caddy, Cloudflared, Tailscale)"
  for svc in nginx caddy cloudflared tailscaled; do
    if command -v "$svc" >/dev/null 2>&1; then
      state=$(systemctl is-active "$svc" 2>/dev/null || echo "bilinmiyor")
      echo "  - ${svc}: kurulu (durum: ${state})"
    else
      echo "  - ${svc}: yok"
    fi
  done
  if command -v tailscale >/dev/null 2>&1; then
    ts_ip=$(tailscale ip -4 2>/dev/null || true)
    [ -n "$ts_ip" ] && echo "  - Tailscale IPv4: ${ts_ip}"
  fi

  print_header "4. Guvenlik Duvari (UFW) Durumu"
  if command -v ufw >/dev/null 2>&1; then
    ufw status verbose 2>/dev/null || sudo -n ufw status verbose 2>/dev/null || echo "UFW durumunu gormek icin 'sudo bash scripts/harden-server.sh --audit' calistirin."
  else
    echo "UFW kurulu degil."
  fi

  print_header "5. Fail2ban ve Otomatik Guvenlik Guncellemeleri"
  if command -v fail2ban-client >/dev/null 2>&1; then
    echo "  - fail2ban: kurulu (durum: $(systemctl is-active fail2ban 2>/dev/null || echo 'bilinmiyor'))"
    fail2ban-client status 2>/dev/null || sudo -n fail2ban-client status 2>/dev/null || true
  else
    echo "  - fail2ban: kurulu DEGIL (onerilir)"
  fi

  if dpkg -s unattended-upgrades >/dev/null 2>&1; then
    echo "  - unattended-upgrades: kurulu (durum: $(systemctl is-active unattended-upgrades 2>/dev/null || echo 'bilinmiyor'))"
  else
    echo "  - unattended-upgrades: kurulu DEGIL (onerilir)"
  fi

  print_header "6. SSH Ayarlari (Ozet)"
  if [ -d /etc/ssh ]; then
    grep -RhiE '^\s*(Port|PasswordAuthentication|PermitRootLogin|PubkeyAuthentication)\s+' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null || echo "Varsayilan SSH ayarlari kullaniliyor."
  fi

  print_header "7. Ozet Oneriler (Kesinti Yapmadan)"
  echo "  1) Asagidaki komutla servislere dokunmadan fail2ban + otomatik guncelleme + kernel korumalarini acin:"
  echo "       sudo bash scripts/harden-server.sh --apply-safe"
  echo "  2) Modemde sadece gercekten dis aga acik olmasi gereken site/servis portlarini (tercihen 80/443)"
  echo "     veya daha iyisi Cloudflare Tunnel kullanin; dogrudan uygulama portlarini disariya acmayin."
  echo "  3) Docker, UFW kurallarini atlayabildigi icin yukaridaki ciktida gorulen portlara gore"
  echo "     dikkatli UFW / ters proxy kurallari olusturun (ciktini paylasirsan hazirlayabiliriz)."
  echo "  4) SSH icin anahtar tabanli girisi test ettikten sonra PasswordAuthentication no yapin."
  echo "  5) .env dosyalarinin izinlerini 600 yapin: chmod 600 ~/koftoro/.env"
}

apply_safe() {
  if [ "$(id -u)" -ne 0 ]; then
    echo "HATA: --apply-safe icin sudo ile calistirin:"
    echo "  sudo bash scripts/harden-server.sh --apply-safe"
    exit 1
  fi

  if ! command -v apt-get >/dev/null 2>&1; then
    echo "HATA: Bu betik Debian/Ubuntu (apt-get) sunucular icindir."
    exit 1
  fi

  print_header "1/3 - Fail2ban kuruluyor ve etkinlestiriliyor (SSH + varsa Nginx)"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y --no-install-recommends fail2ban python3-systemd unattended-upgrades apt-listchanges

  mkdir -p /etc/fail2ban/jail.d
  cat > /etc/fail2ban/jail.d/koftoro-server.local <<'EOF'
[DEFAULT]
bantime  = 1h
findtime = 10m
maxretry = 5
ignoreip = 127.0.0.1/8 ::1 192.168.0.0/16 10.0.0.0/8 100.64.0.0/10

[sshd]
enabled = true
backend = systemd
EOF

  if [ -f /var/log/nginx/access.log ] && [ -f /var/log/nginx/error.log ]; then
    cat >> /etc/fail2ban/jail.d/koftoro-server.local <<'EOF'

[nginx-http-auth]
enabled = true

[nginx-botsearch]
enabled = true
EOF
    echo "Nginx loglari tespit edildi; nginx-http-auth ve nginx-botsearch korumasi eklendi."
  fi

  systemctl enable --now fail2ban
  systemctl restart fail2ban
  sleep 1
  fail2ban-client status || true

  print_header "2/3 - Otomatik guvenlik guncellemeleri etkinlestiriliyor"
  cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
  systemctl enable --now unattended-upgrades || true

  print_header "3/3 - Kesintisiz kernel ag korumasi (SYN-flood / IP spoofing) uygulaniyor"
  cat > /etc/sysctl.d/99-koftoro-hardening.conf <<'EOF'
# SYN flood korumasi
net.ipv4.tcp_syncookies = 1
net.ipv4.tcp_max_syn_backlog = 2048
net.ipv4.tcp_synack_retries = 2

# IP spoofing ve ICMP redirect korumasi
net.ipv4.conf.all.rp_filter = 2
net.ipv4.conf.default.rp_filter = 2
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
net.ipv6.conf.all.accept_redirects = 0
net.ipv6.conf.default.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.default.send_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
net.ipv4.conf.default.accept_source_route = 0
net.ipv4.icmp_echo_ignore_broadcasts = 1
EOF
  sysctl --system >/dev/null

  echo ""
  echo "Tamamlandi! Hicbir port, Docker servisi, web sitesi veya SSH baglantisi kesilmedi."
  echo "Durumu gormek icin: sudo fail2ban-client status"
}

case "$MODE" in
  --audit)
    run_audit
    ;;
  --apply-safe)
    apply_safe
    ;;
  *)
    echo "Kullanim: bash scripts/harden-server.sh [--audit | --apply-safe]"
    exit 1
    ;;
esac
