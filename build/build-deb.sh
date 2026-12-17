#!/bin/bash
# Gera dist/postits_<versão>_amd64.deb a partir do projeto.
set -euo pipefail
cd "$(dirname "$0")/.."
VER=$(node -p "require('./package.json').version")
OUT=dist; ROOT=$OUT/deb-root
rm -rf "$ROOT"; mkdir -p "$ROOT/DEBIAN" "$ROOT/opt/postits" "$ROOT/usr/bin" "$ROOT/usr/share/applications"

# Electron + app
cp -a node_modules/electron/dist/. "$ROOT/opt/postits/"
mv "$ROOT/opt/postits/electron" "$ROOT/opt/postits/postits"
rm -f "$ROOT/opt/postits/resources/default_app.asar"
find "$ROOT/opt/postits/locales" -type f ! -name 'pt-BR.pak' ! -name 'en-US.pak' -delete
APP="$ROOT/opt/postits/resources/app"; mkdir -p "$APP"
cp -a main.js sync.js src assets "$APP/"
node -e "const p=require('./package.json');delete p.devDependencies;delete p.scripts;require('fs').writeFileSync('$APP/package.json',JSON.stringify(p,null,2))"

# lançador: força XWayland (único jeito de se posicionar e ficar por cima no GNOME/Wayland)
cat > "$ROOT/usr/bin/postits" <<'SH'
#!/bin/sh
export ELECTRON_OZONE_PLATFORM_HINT=x11
export GDK_BACKEND=x11
exec /opt/postits/postits --ozone-platform=x11 "$@"
SH
chmod 755 "$ROOT/usr/bin/postits"

cat > "$ROOT/usr/share/applications/postits.desktop" <<'D'
[Desktop Entry]
Type=Application
Name=Post-its
GenericName=Post-its de processos
Comment=Post-its de acompanhamento de processos na borda da tela
Exec=/usr/bin/postits --gerenciar
Icon=postits
Terminal=false
Categories=Office;Utility;
Keywords=postit;processo;nota;lembrete;
StartupWMClass=postits
D
for s in 48 128 256; do
  mkdir -p "$ROOT/usr/share/icons/hicolor/${s}x${s}/apps"
  f=assets/icon.png; [ $s = 48 ] && f=assets/icon48.png; [ $s = 128 ] && f=assets/icon128.png
  cp "$f" "$ROOT/usr/share/icons/hicolor/${s}x${s}/apps/postits.png"
done

SIZE=$(du -sk "$ROOT" --exclude=DEBIAN | cut -f1)
cat > "$ROOT/DEBIAN/control" <<C
Package: postits
Version: $VER
Section: utils
Priority: optional
Architecture: amd64
Installed-Size: $SIZE
Maintainer: Post-its <postits@localhost>
Depends: libgtk-3-0t64 | libgtk-3-0, libnss3, libgbm1, libasound2t64 | libasound2, libxss1, libxtst6
Recommends: libayatana-appindicator3-1
Description: Post-its de acompanhamento de processos na borda da tela
 Post-its recolhidos na borda direita da tela que deslizam ao passar o mouse,
 com linha do tempo de etapas, trâmite atual e cores. Dados em
 ~/.config/postits/dados.json.
C
cat > "$ROOT/DEBIAN/postinst" <<'P'
#!/bin/sh
set -e
chown root:root /opt/postits/chrome-sandbox 2>/dev/null || true
chmod 4755 /opt/postits/chrome-sandbox 2>/dev/null || true
command -v update-desktop-database >/dev/null && update-desktop-database -q /usr/share/applications || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
exit 0
P
cat > "$ROOT/DEBIAN/postrm" <<'P'
#!/bin/sh
set -e
command -v update-desktop-database >/dev/null && update-desktop-database -q /usr/share/applications || true
exit 0
P
chmod 755 "$ROOT/DEBIAN/postinst" "$ROOT/DEBIAN/postrm"

fakeroot sh -c "chmod 4755 '$ROOT/opt/postits/chrome-sandbox'; dpkg-deb --build -Zxz '$ROOT' '$OUT/postits_${VER}_amd64.deb'" >/dev/null
rm -rf "$ROOT"
ls -lh "$OUT/postits_${VER}_amd64.deb"
