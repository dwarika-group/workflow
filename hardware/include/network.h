#ifndef network_h
#define network_h

#include <Arduino.h>
#include <freertos/FreeRTOS.h>
#include <freertos/semphr.h>
#include <freertos/queue.h>
#include <WiFi.h>
#include <NimBLEDevice.h>

#include <storage.h>

#define BLE_SERVICE_UUID "ab12cd34-0000-0000-0000-000000000001"
#define BLE_RX_UUID "ab12cd34-0000-0000-0000-000000000002"
#define BLE_TX_UUID "ab12cd34-0000-0000-0000-000000000003"
#define BLE_INBOX_LENGTH 8
#define BLE_INBOX_STACK_SIZE 8192
#define BLE_SEND_MIN_FREE_BUFFERS 4
#define BLE_SEND_WAIT_MS 1000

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

        bool canSend();

        String getMacAddress();

        void _onBLEConnect();
        void _onBLEDisconnect();
        void _onBLEReceive(String message);

    private:
        NimBLEServer* _bleServer;
        NimBLECharacteristic* _txChar;
        NimBLECharacteristic* _rxChar;
        std::function<void(String)> _messageCallback;
        String _serialNumber;
        SemaphoreHandle_t _sendLock;
        QueueHandle_t _inbox;

        static void _processInbox(void* network);
        void _startBLE(String name);
        void _connectWiFi(String ssid, String password);
        void _updateDetails(std::function<void()> callback);
};

#endif
