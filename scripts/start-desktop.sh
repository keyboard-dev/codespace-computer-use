#!/bin/bash
# Start XFCE desktop with VNC/noVNC and auto-launch Chrome
# Usage: ./start-desktop.sh [--chrome-url URL] [--vnc-port PORT] [--novnc-port PORT]
set -e

# Defaults
DISPLAY_NUM=99
SCREEN_RESOLUTION="1920x1080x24"
VNC_PORT="${VNC_PORT:-5900}"
NOVNC_PORT="${NOVNC_PORT:-6080}"
CHROME_URL="${CHROME_URL:-https://www.google.com}"

# Parse args
while [[ $# -gt 0 ]]; do
  case $1 in
    --chrome-url) CHROME_URL="$2"; shift 2 ;;
    --vnc-port) VNC_PORT="$2"; shift 2 ;;
    --novnc-port) NOVNC_PORT="$2"; shift 2 ;;
    --resolution) SCREEN_RESOLUTION="$2"; shift 2 ;;
    *) shift ;;
  esac
done

export DISPLAY=":${DISPLAY_NUM}"

cleanup() {
  echo "Shutting down desktop environment..."
  kill $(cat /tmp/.xfce4-session.pid 2>/dev/null) 2>/dev/null || true
  kill $(cat /tmp/.x11vnc.pid 2>/dev/null) 2>/dev/null || true
  kill $(cat /tmp/.websockify.pid 2>/dev/null) 2>/dev/null || true
  kill $(cat /tmp/.xvfb.pid 2>/dev/null) 2>/dev/null || true
  rm -f /tmp/.X${DISPLAY_NUM}-lock /tmp/.X11-unix/X${DISPLAY_NUM}
  echo "Desktop shutdown complete."
}
trap cleanup EXIT

# Clean up stale locks
rm -f /tmp/.X${DISPLAY_NUM}-lock /tmp/.X11-unix/X${DISPLAY_NUM}

echo "Starting virtual framebuffer (Xvfb) on display :${DISPLAY_NUM}..."
Xvfb :${DISPLAY_NUM} -screen 0 ${SCREEN_RESOLUTION} -ac +extension GLX +render -noreset &
echo $! > /tmp/.xvfb.pid
sleep 1

# Verify Xvfb is running
if ! kill -0 $(cat /tmp/.xvfb.pid) 2>/dev/null; then
  echo "ERROR: Xvfb failed to start"
  exit 1
fi

echo "Starting D-Bus session..."
eval $(dbus-launch --sh-syntax)
export DBUS_SESSION_BUS_ADDRESS

echo "Starting XFCE desktop session..."
startxfce4 &
echo $! > /tmp/.xfce4-session.pid
sleep 3

echo "Starting x11vnc on port ${VNC_PORT}..."
x11vnc -display :${DISPLAY_NUM} -nopw -listen 0.0.0.0 -rfbport ${VNC_PORT} -shared -forever -bg
echo $! > /tmp/.x11vnc.pid
sleep 1

echo "Starting noVNC (websockify) on port ${NOVNC_PORT}..."
NOVNC_DIR=$(find /usr -path "*/novnc" -type d 2>/dev/null | head -1)
if [ -z "$NOVNC_DIR" ]; then
  NOVNC_DIR="/usr/share/novnc"
fi
websockify --web=${NOVNC_DIR} ${NOVNC_PORT} localhost:${VNC_PORT} &
echo $! > /tmp/.websockify.pid
sleep 1

echo "Launching Chrome browser at ${CHROME_URL}..."
google-chrome \
  --no-sandbox \
  --disable-gpu \
  --disable-dev-shm-usage \
  --disable-software-rasterizer \
  --window-size=1920,1080 \
  --start-maximized \
  --no-first-run \
  --disable-default-apps \
  --disable-extensions \
  --disable-background-networking \
  "${CHROME_URL}" &

echo ""
echo "========================================="
echo " Desktop environment is running!"
echo " VNC:   port ${VNC_PORT}"
echo " noVNC: port ${NOVNC_PORT}"
echo " Open: http://localhost:${NOVNC_PORT}/vnc.html"
echo "========================================="
echo ""

# Keep running - wait for any child to exit
wait
