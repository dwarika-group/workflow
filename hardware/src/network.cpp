#include <network.h>

class _BLEServerCallbacks : public BLEServerCallbacks {
    Network* _network;
public:
    _BLEServerCallbacks(Network* n) : _network(n) {}
    void onConnect(BLEServer*) override { _network->_onBLEConnect(); }
    void onDisconnect(BLEServer*) override { _network->_onBLEDisconnect(); }
};

class _BLERXCallbacks : public BLECharacteristicCallbacks {
    Network* _network;
public:
    _BLERXCallbacks(Network* n) : _network(n) {}
    void onWrite(BLECharacteristic* c) override {
        _network->_onBLEReceive(String(c->getValue().c_str()));
    }
};

Network::Network() : bleClientConnected(false), _bleServer(nullptr), _txChar(nullptr), _rxChar(nullptr), _sendLock(nullptr) {}

void Network::begin(Storage& storage) {
    _sendLock = xSemaphoreCreateMutex();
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
        _txChar->setValue(message.c_str());
        _txChar->notify();
        if (_sendLock) xSemaphoreGive(_sendLock);
    }
}

String Network::getMacAddress() {
    String mac = String(BLEDevice::getAddress().toString().c_str());
    mac.toUpperCase();
    return mac;
}

void Network::_onBLEConnect() {
    bleClientConnected = true;
}

void Network::_onBLEDisconnect() {
    bleClientConnected = false;
    BLEDevice::startAdvertising();
}

void Network::_onBLEReceive(String message) {
    if (_messageCallback) _messageCallback(message);
}

void Network::_startBLE(String name) {
    BLEDevice::setMTU(517);
    BLEDevice::init(name.c_str());
    _bleServer = BLEDevice::createServer();
    _bleServer->setCallbacks(new _BLEServerCallbacks(this));

    BLEService* service = _bleServer->createService(BLE_SERVICE_UUID);

    _rxChar = service->createCharacteristic(
        BLE_RX_UUID,
        BLECharacteristic::PROPERTY_WRITE
    );
    _rxChar->setCallbacks(new _BLERXCallbacks(this));

    _txChar = service->createCharacteristic(
        BLE_TX_UUID,
        BLECharacteristic::PROPERTY_NOTIFY
    );
    _txChar->addDescriptor(new BLE2902());

    service->start();

    BLEAdvertising* advertising = BLEDevice::getAdvertising();
    advertising->addServiceUUID(BLE_SERVICE_UUID);
    advertising->setScanResponse(true);
    BLEDevice::startAdvertising();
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
