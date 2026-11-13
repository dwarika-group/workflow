#ifndef network_h
#define network_h

#include <Arduino.h>
#include <freertos/FreeRTOS.h>
#include <freertos/semphr.h>
#include <WiFi.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLECharacteristic.h>
#include <BLEUtils.h>
#include <BLE2902.h>

#include <storage.h>

#define BLE_SERVICE_UUID "ab12cd34-0000-0000-0000-000000000001"
#define BLE_RX_UUID "ab12cd34-0000-0000-0000-000000000002"
#define BLE_TX_UUID "ab12cd34-0000-0000-0000-000000000003"

class Network {
    public:
        enum NetworkStatus {
            NETWORK_CONNECTED,
            NETWORK_UPDATED,
            NETWORK_LIST_EMPTY
        };

        struct NetworkDetails {
            String name;
            String address;
            int strength;
            bool connected;
        };

        NetworkDetails details;
        bool bleClientConnected;

        Network();

        void begin(Storage& storage);

        String getSerialNumber();

        void calibrate(
            Storage& storage,
            String timestamp,
            std::function<void(NetworkDetails, NetworkStatus)> callback
        );

        void onSignalStrengthChange(
            std::function<void(NetworkDetails)> callback
        );

        void onMessage(
            std::function<void(String)> callback
        );

        void send(String message);

        String getMacAddress();

        void _onBLEConnect();
        void _onBLEDisconnect();
        void _onBLEReceive(String message);

    private:
        BLEServer* _bleServer;
        BLECharacteristic* _txChar;
        BLECharacteristic* _rxChar;
        std::function<void(String)> _messageCallback;
        String _serialNumber;
        SemaphoreHandle_t _sendLock;

        void _startBLE(String name);
        void _connectWiFi(String ssid, String password);
        void _updateDetails(std::function<void()> callback);
};

#endif
