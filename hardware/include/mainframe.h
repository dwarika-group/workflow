#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <map>
#include <vector>

#include <button.h>
#include <buzzer.h>
#include <defer.h>
#include <display.h>
#include <scanner.h>
#include <storage.h>
#include <watch.h>

#include <network.h>

#define FIRMWARE_FLAVOUR "5.0"

Button button;
Buzzer buzzer;
Defer defer;
Display display;
Scanner scanner;
Storage storage;
Watch watch;
Network network;
HTTPClient _httpClient;

bool isFirstBoot = false;
int submitDataDelay = 1;

String scanIcons[] = {"fingerprint", "finger_down", "error"};
bool scanInterrupts[3] = {false, false, false};
std::map<String, String> connections;

#define sBool(x) String((x) ? "true" : "false")

bool updateWatch();
bool httpRequest(
    String url,
    std::function<void(bool, int, String)> onSuccess = {},
    JsonDocument requestBody = JsonDocument()
);
void sendJson(std::function<void(JsonDocument&)> build);
void setSubmitDataDelay(bool decrease);
void submitData(void* _);
bool restartDevice();
bool resetDevice();
void rebuildBackup();
void registerHandlers();
