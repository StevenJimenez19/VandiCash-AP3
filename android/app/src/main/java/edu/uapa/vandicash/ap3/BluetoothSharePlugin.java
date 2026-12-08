package edu.uapa.vandicash.ap3;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "BluetoothShare", permissions = {
    @Permission(alias = "connect", strings = { Manifest.permission.BLUETOOTH_CONNECT })
})
public class BluetoothSharePlugin extends Plugin {
    private static final UUID SERVICE_ID = UUID.fromString("2e9439c7-21e1-4de4-8136-53e4daf6c919");
    private static final int MAX_MESSAGE_BYTES = 512;
    private final Object serverLock = new Object();
    private volatile BluetoothServerSocket serverSocket;
    private volatile BluetoothSocket activeSocket;
    private volatile boolean listening;

    private BluetoothAdapter adapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(BluetoothManager.class);
        return manager == null ? null : manager.getAdapter();
    }

    private boolean permitted() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || getPermissionState("connect") == PermissionState.GRANTED;
    }

    private BluetoothAdapter readyAdapter(PluginCall call) {
        if (!permitted()) {
            call.reject("Autoriza el permiso de dispositivos cercanos para usar Bluetooth.");
            return null;
        }
        BluetoothAdapter bluetooth = adapter();
        if (bluetooth == null) {
            call.reject("Este dispositivo no tiene Bluetooth.");
            return null;
        }
        if (!bluetooth.isEnabled()) {
            call.reject("Activa Bluetooth en los ajustes del teléfono.");
            return null;
        }
        return bluetooth;
    }

    @PluginMethod
    public void requestAccess(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || permitted()) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        requestPermissionForAlias("connect", call, "accessCallback");
    }

    @PermissionCallback
    private void accessCallback(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", permitted());
        call.resolve(result);
    }

    @PluginMethod
    public void pairedDevices(PluginCall call) {
        BluetoothAdapter bluetooth = readyAdapter(call);
        if (bluetooth == null) return;
        JSArray devices = new JSArray();
        Set<BluetoothDevice> bonded = bluetooth.getBondedDevices();
        for (BluetoothDevice device : bonded) {
            JSObject item = new JSObject();
            item.put("address", device.getAddress());
            item.put("name", device.getName() == null ? "Dispositivo sin nombre" : device.getName());
            devices.put(item);
        }
        JSObject result = new JSObject();
        result.put("devices", devices);
        call.resolve(result);
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        BluetoothAdapter bluetooth = readyAdapter(call);
        if (bluetooth == null) return;
        synchronized (serverLock) {
            if (listening) {
                call.resolve();
                return;
            }
            try {
                serverSocket = bluetooth.listenUsingRfcommWithServiceRecord("VandiCash simulación", SERVICE_ID);
                listening = true;
            } catch (IOException | SecurityException error) {
                call.reject("No se pudo iniciar la recepción Bluetooth.", error);
                return;
            }
        }
        new Thread(this::receiveLoop, "VandiCash-Bluetooth-receiver").start();
        call.resolve();
    }

    private void receiveLoop() {
        while (listening) {
            try (BluetoothSocket socket = serverSocket.accept()) {
                activeSocket = socket;
                byte[] bytes = readMessage(socket);
                JSONObject payload = new JSONObject(new String(bytes, StandardCharsets.UTF_8));
                int monto = payload.getInt("monto");
                int plazo = payload.getInt("plazo");
                String frecuencia = payload.getString("frecuencia");
                if (payload.getInt("version") != 1 || monto < 5000 || monto > 50000 || monto % 1000 != 0 ||
                    (plazo != 3 && plazo != 6 && plazo != 12) ||
                    (!"Mensual".equals(frecuencia) && !"Quincenal".equals(frecuencia))) {
                    throw new JSONException("Datos de simulación no válidos");
                }
                JSObject received = new JSObject();
                received.put("monto", monto);
                received.put("plazo", plazo);
                received.put("frecuencia", frecuencia);
                notifyListeners("simulationReceived", received, true);
                socket.getOutputStream().write("OK\n".getBytes(StandardCharsets.US_ASCII));
                socket.getOutputStream().flush();
            } catch (Exception error) {
                if (listening) {
                    JSObject status = new JSObject();
                    status.put("message", "Se rechazó una transferencia o se interrumpió la conexión.");
                    notifyListeners("receiveError", status, true);
                }
            } finally {
                activeSocket = null;
            }
        }
    }

    private byte[] readMessage(BluetoothSocket socket) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        int value;
        while ((value = socket.getInputStream().read()) != -1 && value != '\n') {
            if (output.size() >= MAX_MESSAGE_BYTES) throw new IOException("Mensaje demasiado largo");
            output.write(value);
        }
        if (value != '\n') throw new IOException("Mensaje incompleto");
        return output.toByteArray();
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        closeServer();
        call.resolve();
    }

    @PluginMethod
    public void sendSimulation(PluginCall call) {
        BluetoothAdapter bluetooth = readyAdapter(call);
        if (bluetooth == null) return;
        String address = call.getString("address");
        Integer monto = call.getInt("monto");
        Integer plazo = call.getInt("plazo");
        String frecuencia = call.getString("frecuencia");
        if (address == null || !BluetoothAdapter.checkBluetoothAddress(address) || monto == null || plazo == null ||
            monto < 5000 || monto > 50000 || monto % 1000 != 0 ||
            (plazo != 3 && plazo != 6 && plazo != 12) ||
            (!"Mensual".equals(frecuencia) && !"Quincenal".equals(frecuencia))) {
            call.reject("La simulación o el dispositivo seleccionado no son válidos.");
            return;
        }
        // Solo se permite enviar a dispositivos emparejados. La conexión RFCOMM es cifrada.
        BluetoothDevice target = null;
        for (BluetoothDevice device : bluetooth.getBondedDevices()) {
            if (address.equals(device.getAddress())) target = device;
        }
        if (target == null) {
            call.reject("Empareja primero el otro teléfono desde los ajustes de Bluetooth.");
            return;
        }
        BluetoothDevice receiver = target;
        new Thread(() -> {
            Handler handler = new Handler(Looper.getMainLooper());
            try (BluetoothSocket socket = receiver.createRfcommSocketToServiceRecord(SERVICE_ID)) {
                Runnable timeout = () -> {
                    try { socket.close(); } catch (IOException ignored) {}
                };
                handler.postDelayed(timeout, 15000);
                try {
                    socket.connect();
                    JSONObject payload = new JSONObject();
                    payload.put("version", 1);
                    payload.put("monto", monto);
                    payload.put("plazo", plazo);
                    payload.put("frecuencia", frecuencia);
                    socket.getOutputStream().write((payload.toString() + "\n").getBytes(StandardCharsets.UTF_8));
                    socket.getOutputStream().flush();
                    // El receptor responde después de validar los datos.
                    if (socket.getInputStream().read() != 'O' || socket.getInputStream().read() != 'K') {
                        throw new IOException("El otro teléfono no confirmó la recepción.");
                    }
                    call.resolve();
                } finally {
                    handler.removeCallbacks(timeout);
                }
            } catch (Exception error) {
                call.reject("No se completó el envío. Comprueba que el otro teléfono esté recibiendo y vuelve a intentarlo.", error);
            }
        }, "VandiCash-Bluetooth-sender").start();
    }

    private void closeServer() {
        synchronized (serverLock) {
            listening = false;
            if (serverSocket != null) {
                try { serverSocket.close(); } catch (IOException ignored) {}
                serverSocket = null;
            }
            if (activeSocket != null) {
                try { activeSocket.close(); } catch (IOException ignored) {}
                activeSocket = null;
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        closeServer();
    }
}
