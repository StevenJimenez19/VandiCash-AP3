#!/usr/bin/env bash
set -euo pipefail

captures="entrega/AP4_EnBuscaDeJSON/documentacion/capturas/android"
mkdir -p "$captures"
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n edu.uapa.vandicash.ap3/.MainActivity
sleep 8

capture() {
  adb shell screencap -p "/sdcard/$1"
  adb pull "/sdcard/$1" "$captures/$1" >/dev/null
}

capture 01_android_en_linea.png
adb shell settings put global airplane_mode_on 1
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true
adb shell svc wifi disable
adb shell svc data disable
sleep 6
capture 02_android_modo_avion.png

# El árbol de accesibilidad permite localizar el botón sin asumir píxeles fijos.
adb shell input swipe 500 1750 500 700 500
sleep 1
adb shell uiautomator dump /sdcard/ap4.xml >/dev/null
adb pull /sdcard/ap4.xml "$captures/ap4.xml" >/dev/null
tap=$(python3 - "$captures/ap4.xml" <<'PY'
import re, sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
for node in root.iter('node'):
    label = (node.attrib.get('text', '') + ' ' + node.attrib.get('content-desc', '')).lower()
    if 'guardar simulación de ejemplo' in label:
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.attrib['bounds']))
        print(f'{(x1+x2)//2} {(y1+y2)//2}')
        break
else:
    raise SystemExit('No se encontró el botón de guardar en el árbol de accesibilidad')
PY
)
read -r x y <<< "$tap"
adb shell input tap "$x" "$y"
sleep 3
capture 03_android_guardado_offline.png

adb shell settings put global airplane_mode_on 0
adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false
adb shell svc wifi enable
sleep 12
capture 04_android_sincronizado.png
