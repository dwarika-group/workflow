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
#define LOG_RING_BYTES 4096
#define LOG_CHUNK_CHARS 200
#define LOG_FLUSH_INTERVAL_MS 20
#define LOG_FLUSH_BATCH 3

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
bool logStreaming = false;
char logRing[LOG_RING_BYTES];
uint32_t logHead = 0;
uint32_t logTail = 0;
uint32_t logCursor = 0;
SemaphoreHandle_t logLock = nullptr;
unsigned long logFlushedAt = 0;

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
int scanTask(Storage::ScanStatus status);
void recordLog(String line);
void startLogStream();
void stopLogStream();
void flushLogs();
