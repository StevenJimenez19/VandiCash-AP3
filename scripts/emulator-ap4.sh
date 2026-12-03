#!/usr/bin/env bash
set -euo pipefail

captures="entrega/Tarea_4/Equipo/AP4_EnBuscaDeJSON/documentacion/capturas/android"
mkdir -p "$captures"
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n edu.uapa.vandicash.ap3/.MainActivity
sleep 25
adb shell input tap 540 1670 # Entrar en la pantalla de demostración.
sleep 5
adb shell screenrecord --bit-rate 2000000 --time-limit 120 /sdcard/AP4_demo_android.mp4 >/dev/null 2>&1 &
recording_pid=$!

capture() {
  adb shell screencap -p "/sdcard/$1"
  adb pull "/sdcard/$1" "$captures/$1" >/dev/null
}

capture 01_android_en_linea.png
adb logcat -d -t 350 > "$captures/logcat_inicio.txt"
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
sleep 6
capture 02_android_modo_avion.png

adb shell input swipe 500 1750 500 700 500
sleep 1
capture 03_android_desplazado_offline.png
adb shell input tap 540 1570
sleep 3
capture 04_android_guardado_offline.png

adb shell cmd connectivity airplane-mode disable
adb shell svc wifi enable
adb shell svc data enable
sleep 45
capture 05_android_sincronizado.png
adb shell dumpsys connectivity > "$captures/conectividad_reconexion.txt"
adb logcat -d -t 700 > "$captures/logcat_reconexion.txt"
adb shell input swipe 500 700 500 1750 500
sleep 1
capture 06_android_red_reconectada.png
adb shell input swipe 540 500 540 1500 600
sleep 2
capture 07_android_deslizar_sincronizacion.png
adb shell pkill -INT screenrecord || true
wait "$recording_pid" || true
adb pull /sdcard/AP4_demo_android.mp4 "$captures/AP4_demo_android.mp4" >/dev/null
