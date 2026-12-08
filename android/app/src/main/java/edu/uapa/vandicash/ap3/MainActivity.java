package edu.uapa.vandicash.ap3;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(BluetoothSharePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
