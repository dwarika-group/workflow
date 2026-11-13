#include <mainframe.h>

void setup() {
    Serial.begin(57600);
    logLock = xSemaphoreCreateMutex();
    Watch::onLog(recordLog);
    buzzer.begin();
    connections["STORAGE"] = storage.begin();
    network.begin(storage);

    connections["DISPLAY"] = display.begin();
    connections["SCANNER"] = scanner.begin();

    display.render(storage, watch, "power_connect");

    String today = watch.now(watch.DATE_ONLY);

    if (today == "NaN") {
        isFirstBoot = true;
        watch.log("setup(): Clock is not set, time will sync once WiFi connects.", false);
    } else if (today != storage.env("LAST_BOOT")) {
        isFirstBoot = true;
        storage.setEnv("LAST_BOOT", today);
        watch.log("setup(): First boot of the day.");
        String months[] = {"01", "04", "07", "10"};
        for (String month : months) {
            if (today.endsWith("-" + month + "-01")) {
                storage.removeFileContent(CSV_DIR "/history.csv");
                watch.log("setup(): Deleted history of last month.");
                break;
            }
        }
    }

    if (storage.verifySystemFiles()) {
        watch.log("setup(): Starting megatron...");
        watch.log("setup(): Firmware Flavour: " + String(FIRMWARE_FLAVOUR));

        for (int x = 0; x < 18; x++) display.animate(storage, watch, "boot_", 18, 0);

        registerHandlers();

        xTaskCreatePinnedToCore(submitData, "a", 8192, NULL, 1, NULL, 1);

        if (storage.env("device_id").isEmpty()) {
            watch.log("setup(): Not provisioned. Setup mode active.");
            display.scroll(storage, watch, "Setup Mode");
        } else {
            scanInterrupts[0] = true;
            scanInterrupts[1] = true;
            scanInterrupts[2] = true;
            display.render(storage, watch, "vendor");
        }
    } else {
        watch.log("setup(): System files missing. Repair mode active.");
        registerHandlers();
        display.scroll(storage, watch, "Repair Mode");
    }
}

void loop() {
    if (!(defer.occupied(scanTask(storage.SCAN_SUCCESS)) || defer.occupied(scanTask(storage.SCAN_ABORTED)) || defer.occupied(scanTask(storage.SCAN_FAILED)))) {
        if (scanInterrupts[0] && scanInterrupts[1] && scanInterrupts[2]) {
            scanner.scan([](String id) {
                storage.processScan(watch.now(watch.DATE_ONLY), watch.now(), id,
                    [](Storage::ScanStatus status) {
                        defer.queue(scanTask(status), [status]() {
                            display.render(storage, watch, scanIcons[status]);
                            buzzer.buzz();
                        });
                    }
                );
            });
        }
        if (scanInterrupts[1] && scanInterrupts[2]) {
            button.onPress([](Button::State state) {
                scanInterrupts[0] = false;
                if (state == button.SINGLE) {
                    restartDevice();
                    watch.log("loop(): button.onPress(SINGLE): Button pressed once.");
                }
            });
        }
    }

    defer.execute(1, 0, []() {
        scanInterrupts[0] = true;
        display.render(storage, watch, "vendor");
        watch.log("loop(): defer.execute(1): Rendered vendor logo.");
    });

    defer.execute(scanTask(storage.SCAN_SUCCESS), 1000, []() {
        display.write(storage, watch, watch.now(watch.TIME_ONLY).substring(0, 5), 3);
        delay(1500);
        display.render(storage, watch, "verified");
        delay(500);
        display.render(storage, watch, "vendor");
        watch.log("loop(): defer.execute(2): Attendance recorded.");
    });

    defer.execute(scanTask(storage.SCAN_ABORTED), 2500, []() {
        display.render(storage, watch, "verified");
        delay(500);
        display.render(storage, watch, "vendor");
        watch.log("loop(): defer.execute(3): Skipped duplicate punch.");
    });

    defer.execute(scanTask(storage.SCAN_FAILED), 2500, []() {
        watch.log("loop(): defer.execute(4): Restarting Megatron...");
        ESP.restart();
    });

    watch.onTemperatureChange([](float temperature) {
        watch.log("loop(): watch.onTemperatureChange(): temperature: " + String(temperature));
    });

    network.onSignalStrengthChange([](Network::NetworkDetails nd) {
        watch.log("loop(): network.onSignalStrengthChange(): nd.strength: " + String(nd.strength) + "%");
        watch.log("loop(): network.onSignalStrengthChange(): nd.connected: " + sBool(nd.connected));
    });

    buzzer.async();
    display.tickScroll();
    flushLogs();
}

int scanTask(Storage::ScanStatus status) {
    return status + 2;
}

void recordLog(String line) {
    if (!logLock) return;
    uint32_t length = min((uint32_t)line.length(), (uint32_t)(LOG_RING_BYTES - 1));
    const char* text = line.c_str();
    xSemaphoreTake(logLock, portMAX_DELAY);
    while (LOG_RING_BYTES - (logHead - logTail) < length + 1) {
        while (logRing[logTail % LOG_RING_BYTES] != '\0') logTail++;
        logTail++;
    }
    if (logCursor - logTail > logHead - logTail) logCursor = logTail;
    for (uint32_t i = 0; i < length; i++) logRing[(logHead + i) % LOG_RING_BYTES] = text[i];
    logRing[(logHead + length) % LOG_RING_BYTES] = '\0';
    logHead += length + 1;
    xSemaphoreGive(logLock);
}

void startLogStream() {
    xSemaphoreTake(logLock, portMAX_DELAY);
    logCursor = logTail;
    logStreaming = true;
    xSemaphoreGive(logLock);
}

void stopLogStream() {
    xSemaphoreTake(logLock, portMAX_DELAY);
    logStreaming = false;
    xSemaphoreGive(logLock);
}

void flushLogs() {
    if (!logStreaming) return;
    if (!network.bleClientConnected) {
        stopLogStream();
        return;
    }
    if (millis() - logFlushedAt < LOG_FLUSH_INTERVAL_MS) return;
    logFlushedAt = millis();
    for (int sent = 0; sent < LOG_FLUSH_BATCH && network.canSend(); sent++) {
        String line;
        xSemaphoreTake(logLock, portMAX_DELAY);
        bool hasLine = logCursor != logHead;
        if (hasLine) {
            uint32_t end = logCursor;
            while (logRing[end % LOG_RING_BYTES] != '\0') end++;
            line.reserve(end - logCursor);
            for (; logCursor != end; logCursor++) line += logRing[logCursor % LOG_RING_BYTES];
            logCursor++;
        }
        xSemaphoreGive(logLock);
        if (!hasLine) return;
        for (unsigned int start = 0; start == 0 || start < line.length(); start += LOG_CHUNK_CHARS) {
            String part = line.substring(start, start + LOG_CHUNK_CHARS);
            bool more = start + LOG_CHUNK_CHARS < line.length();
            sendJson([&part, more](JsonDocument& d) {
                d["action"] = "log";
                d["line"] = part;
                if (more) d["more"] = true;
            });
        }
    }
}

bool httpRequest(
    String url,
    std::function<void(bool, int, String)> onSuccess,
    JsonDocument requestBody
) {
    watch.log("httpRequest(): url: " + url);
    watch.log("httpRequest(): free heap: " + String(ESP.getFreeHeap()) + ", largest block: " + String(ESP.getMaxAllocHeap()));
    if (network.details.connected) {
        int httpCode;
        bool isSuccess;
        if (!_httpClient.begin(url)) {
            watch.log("httpRequest(): Invalid URL.", false);
            onSuccess(false, 0, "");
            return false;
        }
        _httpClient.setReuse(true);
        _httpClient.setTimeout(60000);
        _httpClient.addHeader("User-Agent", "ESP32HTTPClient");
        if (requestBody.isNull()) {
            httpCode = _httpClient.GET();
            isSuccess = httpCode == HTTP_CODE_OK;
            watch.log("httpRequest(): Requested in GET method.");
        } else {
            String requestString;
            serializeJson(requestBody, requestString);
            _httpClient.addHeader("Content-Type", "application/json");
            httpCode = _httpClient.POST(requestString);
            isSuccess = (httpCode >= 200 && httpCode < 300) || httpCode == HTTP_CODE_FOUND || httpCode == HTTPC_ERROR_READ_TIMEOUT;
            watch.log("httpRequest(): Requested in POST method.");
            watch.log("httpRequest(): requestString: " + requestString);
        }
        String response = _httpClient.getString();
        _httpClient.end();
        onSuccess(isSuccess, httpCode, response);
        watch.log("httpRequest(): isSuccess: " + sBool(isSuccess), isSuccess);
        watch.log("httpRequest(): httpCode: " + String(httpCode));
        if (httpCode < 0) {
            watch.log("httpRequest(): " + HTTPClient::errorToString(httpCode) + ", free heap: " + String(ESP.getFreeHeap()) + ", largest block: " + String(ESP.getMaxAllocHeap()), false);
        }
        return isSuccess;
    }
    watch.log("httpRequest(): Failed because WiFi is not connected.", false);
    onSuccess(false, 0, "");
    return false;
}

void sendJson(std::function<void(JsonDocument&)> build) {
    JsonDocument doc;
    build(doc);
    String out;
    serializeJson(doc, out);
    network.send(out);
}

void setSubmitDataDelay(bool decrease) {
    if (decrease) {
        if (submitDataDelay > 1) {
            submitDataDelay--;
        }
    } else {
        if (submitDataDelay < 10) {
            submitDataDelay++;
        }
    }
    watch.log("setSubmitDataDelay(): submitDataDelay: " + String(submitDataDelay));
}

void submitData(void* _) {
    while (true) {
        network.calibrate(storage, watch.now(),
            [](Network::NetworkDetails nd, Network::NetworkStatus ns) {
                switch (ns) {
                    case Network::NETWORK_CONNECTED: {
                        watch.log("submitData(): WiFi connected: " + nd.address);
                        if (isFirstBoot) {
                            if (updateWatch()) {
                                watch.log("submitData(): Time synced via API.");
                                isFirstBoot = false;
                            } else {
                                watch.log("submitData(): Time sync failed, will retry.", false);
                            }
                        }
                        String apiUrl = storage.env("api_url");
                        String deviceId = storage.env("device_id");
                        if (!apiUrl.isEmpty() && !deviceId.isEmpty()) {
                            std::vector<String> qIds, qEmployeeIds, qStatuses;
                            storage.iterateFileContent(CSV_DIR "/queue.csv", [&](String line, bool &execute) {
                                String checkedAt = storage.getColumn(line, 0);
                                String employeeId = storage.getColumn(line, 1);
                                String status = storage.getColumn(line, 2);
                                if (!checkedAt.isEmpty() && !employeeId.isEmpty() && !status.isEmpty()) {
                                    qIds.push_back(checkedAt);
                                    qEmployeeIds.push_back(employeeId);
                                    qStatuses.push_back(status);
                                }
                            });
                            std::vector<String> submitted;
                            for (size_t i = 0; i < qIds.size(); i++) {
                                JsonDocument body;
                                JsonArray entries = body.to<JsonArray>();
                                JsonObject entry = entries.add<JsonObject>();
                                entry["employee_id"] = qEmployeeIds[i];
                                entry["device_id"] = deviceId;
                                entry["status"] = qStatuses[i];
                                entry["checked_at"] = qIds[i];
                                bool ok = httpRequest(
                                    apiUrl + "/attendance/records/create",
                                    [](bool, int, String) {},
                                    body
                                );
                                if (ok) {
                                    submitted.push_back(qIds[i]);
                                    watch.log("submitData(): submitted: " + qIds[i]);
                                } else {
                                    watch.log("submitData(): submit failed: " + qIds[i], false);
                                    break;
                                }
                            }
                            for (const String& rowId : submitted) {
                                storage.deleteRow(CSV_DIR "/queue.csv", rowId);
                            }
                            if (!submitted.empty()) {
                                setSubmitDataDelay(true);
                                watch.log("submitData(): flushed " + String(submitted.size()) + " record(s).");
                            }
                        }
                        break;
                    }
                    case Network::NETWORK_UPDATED:
                        setSubmitDataDelay(false);
                        watch.log("submitData(): WiFi reconnecting: " + nd.name);
                        break;
                    case Network::NETWORK_LIST_EMPTY:
                        watch.log("submitData(): Device not provisioned via BLE.", false);
                        break;
                }
            }
        );
        vTaskDelay((submitDataDelay * 30000) / portTICK_PERIOD_MS);
    }
}

bool updateWatch() {
    String deviceId = storage.env("device_id");
    String apiUrl = storage.env("api_url");
    if (deviceId.isEmpty() || apiUrl.isEmpty()) {
        watch.log("updateWatch(): Skipped, device not provisioned.", false);
        return false;
    }
    String url = apiUrl + "/attendance/devices/" + deviceId + "/time";
    watch.log("updateWatch(): Updating system time...");
    bool isWatchUpdated = false;
    return httpRequest(
        url,
        [&isWatchUpdated](bool success, int code, String response) {
            if (success) {
                JsonDocument json;
                deserializeJson(json, response);
                String timestamp = json["data"]["timestamp"] | "";
                int dayOfWeek = json["data"]["day_of_week"] | -1;
                if (!timestamp.isEmpty() && dayOfWeek >= 0) {
                    watch.calibrate(timestamp, dayOfWeek);
                    isWatchUpdated = watch.now() != "NaN";
                }
            }
            watch.log("updateWatch(): response: " + response);
        }
    ) && isWatchUpdated;
}

bool restartDevice() {
    defer.queue(scanTask(storage.SCAN_FAILED), []() {
        display.render(storage, watch, "restart");
        buzzer.buzz();
        watch.log("restartDevice(): Megatron restart queued.");
    });
    return true;
}

bool resetDevice() {
    scanInterrupts[0] = false;
    scanInterrupts[1] = false;
    scanInterrupts[2] = false;
    display.scroll(storage, watch, "Reset Mode");
    watch.log("resetDevice(): Resetting...");

    int empCount = storage.getRowCount(CSV_DIR "/employees.csv");

    sendJson([](JsonDocument& d) { d["action"] = "reset_log"; d["message"] = "Clearing device credentials..."; });
    storage.clearEnv();

    sendJson([](JsonDocument& d) { d["action"] = "reset_log"; d["message"] = "Wiping user data..."; });
    storage.removeFileContent(CSV_DIR "/employees.csv");
    storage.removeFileContent(CSV_DIR "/history.csv");
    storage.removeFileContent(CSV_DIR "/queue.csv");
    storage.removeFileContent(CSV_DIR "/backup.csv");

    for (int x = 1; x <= empCount; x++) {
        int current = x;
        scanner.erase(String(x), [current, empCount](bool success) {
            watch.log("resetDevice(): scanner.erase(): id: " + String(current), success);
            sendJson([current, empCount](JsonDocument& d) {
                d["action"] = "reset_progress";
                d["current"] = current;
                d["total"] = empCount;
            });
        });
    }

    watch.log("resetDevice(): Done.");
    sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "reset"; d["done"] = true; });
    return true;
}

void rebuildBackup() {
    std::vector<String> toDelete;
    storage.iterateFileContent(CSV_DIR "/backup.csv", [&toDelete](String line, bool &execute) {
        String rowId = storage.getColumn(line, 0);
        if (!rowId.isEmpty()) toDelete.push_back(rowId);
    });
    for (const String& rowId : toDelete) {
        storage.deleteRow(CSV_DIR "/backup.csv", rowId);
    }
    storage.iterateFileContent(CSV_DIR "/employees.csv", [](String line, bool &execute) {
        String rowId = storage.getColumn(line, 0);
        if (rowId.isEmpty()) return;
        String values[] = {
            storage.getColumn(line, 1),
            storage.getColumn(line, 2),
            storage.getColumn(line, 3),
            "\0"
        };
        storage.setRow(CSV_DIR "/backup.csv", rowId, values);
    });
}

void registerHandlers() {
    network.onMessage([](String message) {
        JsonDocument doc;
        DeserializationError err = deserializeJson(doc, message);
        if (err) {
            watch.log("registerHandlers(): JSON parse error: " + String(err.c_str()), false);
            sendJson([](JsonDocument& d) { d["success"] = false; d["error"] = "invalid_json"; });
            return;
        }

        String action = doc["action"] | "";
        watch.log("registerHandlers(): action: " + action);

        if (action == "ping") {
            WiFi.mode(WIFI_STA);
            int n = WiFi.scanNetworks();
            String bestSSID = "";
            int bestRSSI = -999;
            for (int i = 0; i < n; i++) {
                if (WiFi.RSSI(i) > bestRSSI) {
                    bestRSSI = WiFi.RSSI(i);
                    bestSSID = WiFi.SSID(i);
                }
            }
            WiFi.scanDelete();
            watch.log("registerHandlers(): ping: networks found: " + String(n));
            watch.log("registerHandlers(): ping: mac: " + network.getMacAddress());
            watch.log("registerHandlers(): ping: wifi_ssid_suggestion: " + bestSSID);
            sendJson([bestSSID](JsonDocument& d) {
                d["device_id"] = storage.env("device_id");
                d["mac_address"] = network.getMacAddress();
                d["wifi_ssid_suggestion"] = bestSSID;
                d["serial_number"] = network.getSerialNumber();
            });

        } else if (action == "provision") {
            String deviceId = doc["device_id"] | "";
            String ssid = doc["wifi_ssid"] | "";
            String password = doc["wifi_password"] | "";
            String apiUrl = doc["api_url"] | "";
            String timestamp = doc["timestamp"] | "";
            String deviceName = doc["device_name"] | "";
            int dayOfWeek = doc["day_of_week"] | -1;
            if (deviceId.isEmpty() || ssid.isEmpty() || apiUrl.isEmpty()) {
                watch.log("registerHandlers(): provision: missing fields.", false);
                sendJson([](JsonDocument& d) { d["success"] = false; d["error"] = "missing_fields"; });
                return;
            }
            storage.setEnv("device_id", deviceId);
            storage.setEnv("wifi_ssid", ssid);
            storage.setEnv("wifi_password", password);
            storage.setEnv("api_url", apiUrl);
            if (!deviceName.isEmpty()) storage.setEnv("DEVICE_NAME", deviceName);
            watch.log("registerHandlers(): provision: device_id: " + deviceId);
            watch.log("registerHandlers(): provision: wifi_ssid: " + ssid);
            watch.log("registerHandlers(): provision: api_url: " + apiUrl);
            if (!timestamp.isEmpty() && dayOfWeek >= 0) {
                watch.calibrate(timestamp, dayOfWeek);
                watch.log("registerHandlers(): provision: time calibrated: " + timestamp);
            }
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "provision"; });

        } else if (action == "enroll") {
            String employeeId = doc["employee_id"] | "";
            if (employeeId.isEmpty()) {
                watch.log("registerHandlers(): enroll: missing employee_id.", false);
                sendJson([](JsonDocument& d) { d["success"] = false; d["error"] = "missing_employee_id"; });
                return;
            }
            scanInterrupts[1] = false;
            String id = storage.getNewRowId(CSV_DIR "/employees.csv");
            watch.log("registerHandlers(): enroll: scanner id: " + id);
            watch.log("registerHandlers(): enroll: employee_id: " + employeeId);
            scanner.enroll(id, [id, employeeId](bool success, bool reset, String icon) {
                display.render(storage, watch, icon);
                if (!icon.startsWith("progress")) buzzer.buzz();
                if (success) {
                    String values[] = {employeeId, "OUT", "NaN", "\0"};
                    storage.setRow(CSV_DIR "/employees.csv", id, values);
                    rebuildBackup();
                    watch.log("registerHandlers(): enroll: stored: " + employeeId);
                }
                if (reset) {
                    delay(2500);
                    scanInterrupts[1] = true;
                    if (!success) {
                        watch.log("registerHandlers(): enroll: failed, erasing scanner id: " + id, false);
                        scanner.erase(id, [](bool) {});
                    }
                    display.render(storage, watch, "vendor");
                    watch.log("registerHandlers(): enroll: success: " + sBool(success));
                    sendJson([success, employeeId](JsonDocument& d) {
                        d["success"] = success;
                        d["action"] = "enroll";
                        d["employee_id"] = employeeId;
                    });
                }
            });

        } else if (action == "update") {
            String ssid = doc["wifi_ssid"] | "";
            String password = doc["wifi_password"] | "";
            String deviceName = doc["device_name"] | "";
            if (ssid.isEmpty()) {
                watch.log("registerHandlers(): update: missing fields.", false);
                sendJson([](JsonDocument& d) { d["success"] = false; d["error"] = "missing_fields"; });
                return;
            }
            storage.setEnv("wifi_ssid", ssid);
            storage.setEnv("wifi_password", password);
            if (!deviceName.isEmpty()) storage.setEnv("DEVICE_NAME", deviceName);
            watch.log("registerHandlers(): update: wifi_ssid: " + ssid);
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "update"; });

        } else if (action == "repair") {
            scanInterrupts[0] = false;
            scanInterrupts[1] = false;
            scanInterrupts[2] = false;
            display.scroll(storage, watch, "Repair Mode");
            watch.log("registerHandlers(): repair: wiping SD.");
            storage.wipe();
            watch.log("registerHandlers(): repair: initialising SD structure.");
            storage.repair();
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "repair"; });

        } else if (action == "get_backup") {
            String content = storage.getFileContent(CSV_DIR "/backup.csv");
            watch.log("registerHandlers(): get_backup: " + String(content.length()) + " bytes.");
            sendJson([content](JsonDocument& d) {
                d["success"] = true;
                d["action"] = "get_backup";
                d["content"] = content;
            });

        } else if (action == "restore_backup") {
            String content = doc["content"] | "";
            watch.log("registerHandlers(): restore_backup: " + String(content.length()) + " bytes.");
            storage.restoreBackup(content);
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "restore_backup"; });

        } else if (action == "file_start") {
            String path = doc["path"] | "";
            int size = doc["size"] | 0;
            if (path.isEmpty()) {
                watch.log("registerHandlers(): file_start: missing path.", false);
                sendJson([](JsonDocument& d) { d["success"] = false; d["error"] = "missing_path"; });
                return;
            }
            storage.openFileForWrite(path);
            watch.log("registerHandlers(): file_start: " + path + " size: " + String(size));
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "file_start"; });

        } else if (action == "file_chunk") {
            String data = doc["data"] | "";
            storage.writeFileChunk(data);

        } else if (action == "file_end") {
            storage.closeFileWrite();
            watch.log("registerHandlers(): file_end: written.");
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "file_end"; });

        } else if (action == "repair_done") {
            bool hasBackup = storage.getRowCount(CSV_DIR "/backup.csv") > 0;
            if (hasBackup) {
                storage.removeFileContent(CSV_DIR "/employees.csv");
                storage.iterateFileContent(CSV_DIR "/backup.csv", [](String line, bool &execute) {
                    String rowId = storage.getColumn(line, 0);
                    if (rowId.isEmpty()) return;
                    String values[] = {
                        storage.getColumn(line, 1),
                        storage.getColumn(line, 2),
                        storage.getColumn(line, 3),
                        "\0"
                    };
                    storage.setRow(CSV_DIR "/employees.csv", rowId, values);
                });
                watch.log("registerHandlers(): repair_done: restored employees from backup.");
            }
            watch.log("registerHandlers(): repair_done: complete.");
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "repair_done"; d["done"] = true; });

        } else if (action == "restart") {
            watch.log("registerHandlers(): restart: queued.");
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "restart"; });
            delay(1000);
            buzzer.beep();
            ESP.restart();

        } else if (action == "reset") {
            String deviceId = doc["device_id"] | "";
            if (deviceId.isEmpty() || deviceId != storage.env("device_id")) {
                watch.log("registerHandlers(): reset: device_id mismatch.", false);
                sendJson([](JsonDocument& d) { d["success"] = false; d["action"] = "reset"; d["error"] = "device_id_mismatch"; });
                return;
            }
            watch.log("registerHandlers(): reset: initiated.");
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "reset"; });
            delay(500);
            resetDevice();

        } else if (action == "list_employees") {
            storage.iterateFileContent(CSV_DIR "/employees.csv", [](String line, bool &execute) {
                String empId = storage.getColumn(line, 1);
                if (empId.isEmpty()) return;
                sendJson([empId](JsonDocument& d) {
                    d["action"] = "list_employees";
                    d["employee_id"] = empId;
                });
            });
            sendJson([](JsonDocument& d) { d["action"] = "list_employees"; d["done"] = true; });

        } else if (action == "delete_employee") {
            String employeeId = doc["employee_id"] | "";
            if (employeeId.isEmpty()) {
                sendJson([](JsonDocument& d) { d["success"] = false; d["action"] = "delete_employee"; d["error"] = "missing_employee_id"; });
                return;
            }
            String rowId = "";
            storage.iterateFileContent(CSV_DIR "/employees.csv", [&rowId, employeeId](String line, bool &execute) {
                if (storage.getColumn(line, 1) == employeeId) {
                    rowId = storage.getColumn(line, 0);
                    execute = false;
                }
            });
            if (rowId.isEmpty()) {
                sendJson([](JsonDocument& d) { d["success"] = false; d["action"] = "delete_employee"; d["error"] = "not_found"; });
                return;
            }
            storage.deleteRow(CSV_DIR "/employees.csv", rowId);
            rebuildBackup();
            watch.log("registerHandlers(): delete_employee: rowId: " + rowId + " empId: " + employeeId);
            scanner.erase(rowId, [employeeId](bool success) {
                watch.log("delete_employee: scanner.erase: " + employeeId, success);
                storage.iterateFileContent(CSV_DIR "/employees.csv", [](String line, bool &execute) {
                    String empId = storage.getColumn(line, 1);
                    if (empId.isEmpty()) return;
                    sendJson([empId](JsonDocument& d) {
                        d["action"] = "delete_employee";
                        d["employee_id"] = empId;
                    });
                });
                sendJson([](JsonDocument& d) { d["action"] = "delete_employee"; d["done"] = true; });
            });

        } else if (action == "restore") {
            scanInterrupts[0] = false;
            scanInterrupts[1] = false;
            scanInterrupts[2] = false;
            display.scroll(storage, watch, "Restore Mode");
            storage.restoreEmployeesFromBackup();
            watch.log("registerHandlers(): restore: done.");
            storage.iterateFileContent(CSV_DIR "/employees.csv", [](String line, bool &execute) {
                String empId = storage.getColumn(line, 1);
                if (empId.isEmpty()) return;
                sendJson([empId](JsonDocument& d) {
                    d["action"] = "restore";
                    d["employee_id"] = empId;
                });
            });
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "restore"; d["done"] = true; });

        } else if (action == "logs_start") {
            startLogStream();
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "logs_start"; });

        } else if (action == "logs_stop") {
            stopLogStream();
            sendJson([](JsonDocument& d) { d["success"] = true; d["action"] = "logs_stop"; });

        } else {
            watch.log("registerHandlers(): unknown action: " + action, false);
            sendJson([](JsonDocument& d) { d["success"] = false; d["error"] = "unknown_action"; });
        }
    });
}
