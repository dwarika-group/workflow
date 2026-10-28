#ifndef storage_h
#define storage_h

#include <Preferences.h>
#include <SD.h>
#include <map>
#include <set>
#include <SPI.h>

#include <watch.h>

#define BMP_DIR "/megatron/bmp"
#define CSV_DIR "/megatron/csv"

class Storage {
    public:
        enum ScanStatus {
            SCAN_SUCCESS,
            SCAN_ABORTED,
            SCAN_FAILED
        };

        Storage();

        String begin();

        bool verifySystemFiles();

        String env(String key);

        void setEnv(String key, String value);

        void clearEnv();

        void iterateFileContent(
            String name,
            std::function<void(String, bool&)> callback
        );

        String getFileContent(String name);

        void removeFileContent(String name);

        void setRow(
            String name,
            String id,
            String values[],
            bool dbMode = true
        );

        String getRow(
            String name,
            String id,
            int column = 0,
            bool dbMode = true
        );

        String getRow(
            String name,
            int row = 0
        );

        void updateRow(
            String name,
            String id,
            String values[],
            bool dbMode = true
        );

        void deleteRow(
            String name,
            String id
        );

        String getNewRowId(String name);

        int getRowCount(String name);

        String getColumn(
            String row,
            int index,
            bool dbMode = true,
            bool fullSelect = false
        );

        bool getFile(
            String name,
            const char *mode,
            std::function<void(File file)> success = {}
        );

        void wipe();

        void repair();

        void openFileForWrite(String path);

        void writeFileChunk(String base64Data);

        void closeFileWrite();

        void restoreBackup(String content);

        int restoreEmployeesFromBackup();

        void processScan(
            String today,
            String timestamp,
            String id,
            std::function<void(ScanStatus)> callback
        );

    private:
        Watch _watch;
        int _pins[1];
        File _writeFile;

        String _bmp[11] = {
            "boot_{18}",
            "failed",
            "finger_down",
            "fingerprint",
            "vendor",
            "power_connect",
            "progress_{9}",
            "reset",
            "restart",
            "verified",
            "\0"
        };

        String _css[2] = {
            "common",
            "\0"
        };

        String _csv[5] = {
            "employees",
            "history",
            "queue",
            "backup",
            "\0"
        };

        String _favicon[11] = {
            "android-chrome-192x192.png",
            "android-chrome-384x384.png",
            "apple-touch-icon.png",
            "browserconfig.xml",
            "favicon-16x16.png",
            "favicon-32x32.png",
            "favicon.ico",
            "mstile-150x150.png",
            "safari-pinned-tab.svg",
            "site.webmanifest",
            "\0"
        };

        String _html[8] = {
            "developer",
            "employees",
            "home",
            "index",
            "login",
            "networks",
            "settings",
            "\0"
        };

        void _concatValues(
            String id,
            String values[],
            std::function<void(String)> callback,
            bool dbMode = true
        );

        bool _isValidCollection(
            String leading,
            String array[],
            String tailing = ""
        );

        void _ensureDir(String path);
};

#endif
