#!/bin/bash
# Install XFCE desktop environment, Chrome browser, and VNC/noVNC for remote access
set -e

echo "=== Installing XFCE Desktop + Chrome + VNC ==="

export DEBIAN_FRONTEND=noninteractive

# Install XFCE desktop (minimal), VNC server, and dependencies
apt-get update -qq
apt-get install -y --no-install-recommends \
  xfce4 \
  xfce4-terminal \
  dbus-x11 \
  x11vnc \
  xvfb \
  novnc \
  websockify \
  supervisor \
  wget \
  gnupg2 \
  ca-certificates \
  fonts-liberation \
  libnss3 \
  libatk-bridge2.0-0 \
  libdrm2 \
  libxcomposite1 \
  libxdamage1 \
  libxrandr2 \
  libgbm1 \
  libasound2t64 \
  libpango-1.0-0 \
  libcups2 \
  libxkbcommon0 \
  xdg-utils

# Install Google Chrome
if ! command -v google-chrome &> /dev/null; then
  wget -q -O /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  apt-get install -y /tmp/chrome.deb || apt-get install -f -y
  rm -f /tmp/chrome.deb
  echo "Chrome installed: $(google-chrome --version)"
else
  echo "Chrome already installed: $(google-chrome --version)"
fi

# Clean up apt cache
apt-get clean
rm -rf /var/lib/apt/lists/*

echo "=== Desktop installation complete ==="
