#include <network.h>

class _BLEServerCallbacks : public NimBLEServerCallbacks {
    Network* _network;
public:
    _BLEServerCallbacks(Network* n) : _network(n) {}
    void onConnect(NimBLEServer*) override { _network->_onBLEConnect(); }
    void onDisconnect(NimBLEServer*) override { _network->_onBLEDisconnect(); }
};

class _BLERXCallbacks : public NimBLECharacteristicCallbacks {
    Network* _network;
public:
    _BLERXCallbacks(Network* n) : _network(n) {}
    void onWrite(NimBLECharacteristic* c) override {
        _network->_onBLEReceive(String(c->getValue().c_str()));
    }
};

Network::Network() : bleClientConnected(false), _bleServer(nullptr), _txChar(nullptr), _rxChar(nullptr), _sendLock(nullptr), _inbox(nullptr) {}

void Network::begin(Storage& storage) {
    _sendLock = xSemaphoreCreateMutex();
    _inbox = xQueueCreate(BLE_INBOX_LENGTH, sizeof(String*));
    xTaskCreatePinnedToCore(_processInbox, "ble", BLE_INBOX_STACK_SIZE, this, 1, NULL, 0);
    uint64_t chipId = ESP.getEfuseMac();
    char id[8];
    snprintf(id, sizeof(id), "%07llx", chipId & 0xFFFFFFFULL);
    _serialNumber = String(id);
    _serialNumber.toUpperCase();

    String deviceName = storage.env("DEVICE_NAME");
    if (deviceName.isEmpty()) {
        deviceName = "Megatron_" + _serialNumber;
    }

    _startBLE(deviceName);
}

String Network::getSerialNumber() {
    return _serialNumber;
}

void Network::calibrate(
    Storage& storage,
    String timestamp,
    std::function<void(NetworkDetails, NetworkStatus)> callback
) {
    _updateDetails([this, &storage, callback]() {
        if (details.connected) {
            callback(details, NETWORK_CONNECTED);
        } else {
            String ssid = storage.env("wifi_ssid");
            String password = storage.env("wifi_password");
            if (ssid.isEmpty()) {
                callback(details, NETWORK_LIST_EMPTY);
            } else {
                _connectWiFi(ssid, password);
                details.name = ssid;
                _updateDetails([this, callback]() {
                    callback(details, NETWORK_UPDATED);
                });
            }
        }
    });
}

void Network::onSignalStrengthChange(
    std::function<void(NetworkDetails)> callback
) {
    if (!details.name.isEmpty() || details.connected) {
        int current = map(WiFi.RSSI(), -100, 0, 0, 100);
        current = current < 0 ? 0 : current > 100 ? 100 : current;
        if (abs(details.strength - current) >= 10) {
            _updateDetails([this, current, callback]() {
                details.strength = current;
                callback(details);
            });
        }
    }
}

void Network::onMessage(
    std::function<void(String)> callback
) {
    _messageCallback = callback;
}

void Network::send(String message) {
    if (_txChar && bleClientConnected) {
        if (_sendLock) xSemaphoreTake(_sendLock, portMAX_DELAY);
        unsigned long startedAt = millis();
        while (bleClientConnected && os_msys_num_free() < BLE_SEND_MIN_FREE_BUFFERS && millis() - startedAt < BLE_SEND_WAIT_MS) {
            vTaskDelay(pdMS_TO_TICKS(5));
        }
        _txChar->notify((const uint8_t*)message.c_str(), message.length());
        if (_sendLock) xSemaphoreGive(_sendLock);
    }
}

bool Network::canSend() {
    return _txChar && bleClientConnected && os_msys_num_free() >= BLE_SEND_MIN_FREE_BUFFERS;
}

String Network::getMacAddress() {
    String mac = String(NimBLEDevice::getAddress().toString().c_str());
    mac.toUpperCase();
    return mac;
}

void Network::_onBLEConnect() {
    bleClientConnected = true;
}

void Network::_onBLEDisconnect() {
    bleClientConnected = false;
}

void Network::_onBLEReceive(String message) {
    String* queued = new String(message);
    xQueueSend(_inbox, &queued, portMAX_DELAY);
}

void Network::_processInbox(void* network) {
    Network* self = static_cast<Network*>(network);
    String* message = nullptr;
    while (true) {
        if (xQueueReceive(self->_inbox, &message, portMAX_DELAY) != pdTRUE) continue;
        if (self->_messageCallback) self->_messageCallback(*message);
        delete message;
    }
}

void Network::_startBLE(String name) {
    NimBLEDevice::init(name.c_str());
    NimBLEDevice::setMTU(517);
    _bleServer = NimBLEDevice::createServer();
    _bleServer->setCallbacks(new _BLEServerCallbacks(this));

    NimBLEService* service = _bleServer->createService(BLE_SERVICE_UUID);

    _rxChar = service->createCharacteristic(
        BLE_RX_UUID,
        NIMBLE_PROPERTY::WRITE
    );
    _rxChar->setCallbacks(new _BLERXCallbacks(this));

    _txChar = service->createCharacteristic(
        BLE_TX_UUID,
        NIMBLE_PROPERTY::NOTIFY
    );

    service->start();

    NimBLEAdvertising* advertising = NimBLEDevice::getAdvertising();
    advertising->addServiceUUID(BLE_SERVICE_UUID);
    advertising->setScanResponse(true);
    NimBLEDevice::startAdvertising();
}

void Network::_connectWiFi(String ssid, String password) {
    WiFi.begin(ssid.c_str(), password.c_str());
    int attempts = 0;
    while (WiFi.status() != WL_CONNECTED && attempts < 20) {
        delay(500);
        attempts++;
    }
}

void Network::_updateDetails(
    std::function<void()> callback
) {
    details = {
        details.name,
        WiFi.localIP().toString(),
        details.strength,
        WiFi.status() == WL_CONNECTED
    };
    callback();
}
