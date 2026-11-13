#include <storage.h>
#include <mbedtls/base64.h>

Storage::Storage() {
    _pins[0] = 5;
}

String Storage::begin() {
    if (!SD.begin(_pins[0])) {
        String message = "Could not connect to storage!";
        _watch.log(message, false);
        return message;
    }
    return "Storage is up and running.";
}

bool Storage::verifySystemFiles() {
    return _isValidCollection(BMP_DIR "/", _bmp, ".bmp") &&
        _isValidCollection(CSV_DIR "/", _csv, ".csv");
}

String Storage::env(String key) {
    Preferences prefs;
    prefs.begin("megatron", true);
    String value = prefs.getString(key.c_str(), "");
    prefs.end();
    return value;
}

void Storage::setEnv(String key, String value) {
    Preferences prefs;
    prefs.begin("megatron", false);
    prefs.putString(key.c_str(), value.c_str());
    prefs.end();
    _watch.log("setEnv(): " + key + " = " + value);
}

void Storage::clearEnv() {
    Preferences prefs;
    prefs.begin("megatron", false);
    prefs.clear();
    prefs.end();
    _watch.log("clearEnv(): megatron namespace wiped.");
}

void Storage::iterateFileContent(
    String name,
    std::function<void(String, bool&)> callback
) {
    getFile(name, FILE_READ, [callback](File file) {
        bool execute = true;
        while (file && file.available() && execute) {
            String line = file.readStringUntil('\n');
            line.trim();
            if (line.isEmpty()) {
                continue;
            }
            callback(line, execute);
        }
    });
}

String Storage::getFileContent(String name) {
    String output = "";
    iterateFileContent(name, [&output](String line, bool &execute) {
        output += line + "\n";
    });
    output.trim();
    return output;
}

void Storage::removeFileContent(String name) {
    getFile(name, FILE_WRITE, [](File file) {
        file.print("");
    });
}

void Storage::setRow(
    String name,
    String id,
    String values[],
    bool dbMode
) {
    getFile(name, FILE_APPEND, [this, id, values, dbMode](File file) {
        _concatValues(id, values, [&file](String row) {
            file.println(row);
        }, dbMode);
    });
    if (name == CSV_DIR "/employees.csv") {
        getFile(CSV_DIR "/backup.csv", FILE_APPEND, [this, id, values, dbMode](File file) {
            _concatValues(id, values, [&file](String row) {
                file.println(row);
            }, dbMode);
        });
        _watch.log("setRow(): backup.csv updated for id: " + id);
    }
}

String Storage::getRow(
    String name,
    String id,
    int column,
    bool dbMode
) {
    String output = "";
    iterateFileContent(name, [this, &output, id, column, dbMode](String line, bool &execute) {
        if (getColumn(line, column, dbMode) == id) {
            output = line;
            execute = false;
        }
    });
    output.trim();
    return output;
}

String Storage::getRow(
    String name,
    int row
) {
    int current = 0;
    String output = "";
    iterateFileContent(name, [this, &current, &output, row](String line, bool &execute) {
        if (current++ == row) {
            output = line;
            execute = false;
        }
    });
    output.trim();
    return output;
}

void Storage::updateRow(
    String name,
    String id,
    String values[],
    bool dbMode
) {
    String content = "";
    iterateFileContent(name,
        [this, &content, id, values, dbMode](String line, bool &execute) {
            if (getColumn(line, 0, dbMode) == id) {
                _concatValues(id, values, [&content](String row) {
                    content += row + "\n";
                }, dbMode);
            } else {
                content += line + "\n";
            }
        }
    );
    if (content != "" || content != "\n") {
        getFile(name, FILE_WRITE, [content](File file) {
            file.print(content);
        });
    }
}

void Storage::deleteRow(
    String name,
    String id
) {
    String content = "";
    iterateFileContent(name, [this, &content, id](String line, bool &execute) {
        if (getColumn(line, 0) != id) {
            content += line + "\n";
        }
    });
    if (content != "" || content != "\n") {
        getFile(name, FILE_WRITE, [content](File file) {
            file.print(content);
        });
    }
}

String Storage::getNewRowId(String name) {
    int id = 0;
    iterateFileContent(name, [this, &id](String line, bool &execute) {
        String idString = getColumn(line, 0);
        if (!idString.isEmpty()) {
            int current = idString.toInt();
            if (current > id) {
                id = current;
            }
        }
    });
    return String(id + 1);
}

int Storage::getRowCount(String name) {
    int count = 0;
    iterateFileContent(name, [&count](String line, bool &execute) {
        if (!line.isEmpty()) count++;
    });
    return count;
}

String Storage::getColumn(
    String row,
    int index,
    bool dbMode,
    bool fullSelect
) {
    char separator = dbMode ? ',' : '=';
    int current = 0, start = 0, end = 0;
    while (end < row.length()) {
        if (row[end] == separator) {
            if (current == index) {
                break;
            }
            current++;
            start = end + 1;
        } else if (row[end] == '\0') {
            break;
        }
        end++;
    }
    String out = row.substring(
        start, fullSelect ? row.length() : end
    );
    out.trim();
    return out;
}

bool Storage::getFile(
    String name,
    const char *mode,
    std::function<void(File)> success
) {
    File file = SD.open(name, mode);
    if (file) {
        if (success) success(file);
        file.close();
        return true;
    } else {
        _watch.log("getFile(): File '" + name + "' not found!", false);
        return false;
    }
}

void Storage::wipe() {
    String dirs[] = {BMP_DIR, CSV_DIR, "\0"};
    for (int x = 0; dirs[x] != "\0"; x++) {
        File dir = SD.open(dirs[x]);
        if (!dir) {
            _watch.log("wipe(): not found: " + dirs[x]);
            continue;
        }
        while (true) {
            File entry = dir.openNextFile();
            if (!entry) break;
            String path = dirs[x] + "/" + String(entry.name());
            entry.close();
            bool removed = SD.remove(path);
            _watch.log("wipe(): " + path, removed);
        }
        dir.close();
        SD.rmdir(dirs[x]);
        _watch.log("wipe(): dir: " + dirs[x]);
    }
    _watch.log("wipe(): complete.");
}

void Storage::repair() {
    _ensureDir(BMP_DIR);
    _ensureDir(CSV_DIR);
    getFile(CSV_DIR "/employees.csv", FILE_WRITE, [](File f) { f.print(""); });
    getFile(CSV_DIR "/history.csv", FILE_WRITE, [](File f) { f.print(""); });
    getFile(CSV_DIR "/queue.csv", FILE_WRITE, [](File f) { f.print(""); });
    getFile(CSV_DIR "/backup.csv", FILE_WRITE, [](File f) { f.print(""); });
    _watch.log("repair(): SD structure initialised.");
}

void Storage::restoreBackup(String content) {
    getFile(CSV_DIR "/employees.csv", FILE_WRITE, [content](File f) { f.print(content); });
    getFile(CSV_DIR "/backup.csv", FILE_WRITE, [content](File f) { f.print(content); });
    _watch.log("restoreBackup(): written " + String(content.length()) + " bytes.");
}

int Storage::restoreEmployeesFromBackup() {
    std::map<String, String> backupLines;
    iterateFileContent(CSV_DIR "/backup.csv", [this, &backupLines](String line, bool &execute) {
        String rowId = getColumn(line, 0);
        if (rowId.isEmpty()) return;
        if (backupLines.find(rowId) == backupLines.end()) backupLines[rowId] = line;
    });

    removeFileContent(CSV_DIR "/employees.csv");

    for (const auto& entry : backupLines) {
        String values[] = {
            getColumn(entry.second, 1),
            getColumn(entry.second, 2),
            getColumn(entry.second, 3),
            "\0"
        };
        getFile(CSV_DIR "/employees.csv", FILE_APPEND, [this, &entry, &values](File file) {
            _concatValues(entry.first, values, [&file](String row) { file.println(row); });
        });
    }
    _watch.log("restoreEmployeesFromBackup(): restored " + String(backupLines.size()) + " record(s), backup.csv untouched.");
    return backupLines.size();
}

void Storage::openFileForWrite(String path) {
    int lastSlash = path.lastIndexOf('/');
    if (lastSlash > 0) _ensureDir(path.substring(0, lastSlash));
    _writeFile = SD.open(path, FILE_WRITE);
    _watch.log("openFileForWrite(): " + path + " (" + String(_writeFile ? "ok" : "failed") + ")", (bool)_writeFile);
}

void Storage::writeFileChunk(String base64Data) {
    if (!_writeFile) return;
    size_t inputLen = base64Data.length();
    size_t maxLen = (inputLen / 4 + 1) * 3;
    size_t outputLen = 0;
    uint8_t* buffer = new uint8_t[maxLen];
    mbedtls_base64_decode(buffer, maxLen, &outputLen,
        (const uint8_t*)base64Data.c_str(), inputLen);
    _writeFile.write(buffer, outputLen);
    delete[] buffer;
}

void Storage::closeFileWrite() {
    if (_writeFile) {
        _writeFile.close();
        _watch.log("closeFileWrite(): file closed.");
    }
}

void Storage::processScan(
    String today,
    String timestamp,
    String id,
    std::function<void(ScanStatus)> callback
) {
    if (today == "NaN" || timestamp == "NaN") {
        _watch.log("processScan(): Clock is not set, punch not recorded.", false);
        callback(SCAN_FAILED);
        return;
    }
    String row = getRow(CSV_DIR "/employees.csv", id);
    if (row.isEmpty()) {
        callback(SCAN_FAILED);
    } else {
        String datetime = getColumn(row, 3);
        int index = datetime.indexOf('T');
        String date = datetime.substring(0, index);
        String status = getColumn(row, 2);
        if (!((date != today) && (status == "IN"))) {
            status = status == "OUT" ? "IN" : "OUT";
        }
        String t1 = datetime.substring(index + 1);
        String t2 = timestamp.substring(index + 1);
        t1.replace(":", "");
        t2.replace(":", "");
        if ((date == today) && ((t2.toInt() - t1.toInt()) < 500)) {
            callback(SCAN_ABORTED);
        } else {
            callback(SCAN_SUCCESS);
            String name = getColumn(row, 1);
            String values1[] = {name, status, timestamp, "\0"};
            String values2[] = {name, status, "\0"};
            updateRow(CSV_DIR "/employees.csv", id, values1);
            setRow(CSV_DIR "/queue.csv", timestamp, values2);
            _watch.log("parsePunch(): id: " + id);
            _watch.log("parsePunch(): previous punch: " + (datetime == "NaN" ? String("none") : datetime));
            _watch.log("parsePunch(): new punch: " + timestamp + " " + status);
        }
    }
}

void Storage::_concatValues(
    String id,
    String values[],
    std::function<void(String)> callback,
    bool dbMode
) {
    String s = String(dbMode ? ',' : '=');
    String row = "";
    for (int x = 0; values[x] != "\0"; x++) {
        row.concat(values[x]);
        if (values[x + 1] != "\0") {
            row.concat(s);
        }
    }
    row.trim();
    if (row) callback(id + s + row);
}

bool Storage::_isValidCollection(
    String leading,
    String array[],
    String tailing
) {
    for (int x = 0; array[x] != "\0"; x++) {
        if (array[x].endsWith("}")) {
            int index = array[x].lastIndexOf('_');
            int limit = array[x].substring(
                index + 2, array[x].length() - 1
            ).toInt();
            String files[limit + 1];
            String name = array[x].substring(0, index + 1);
            for (int y = 0; y < limit; y++) {
                files[y] = name + String(y);
            }
            files[limit] = "\0";
            if (!_isValidCollection(
                leading, files, tailing
            )) return false;
        } else {
            String name = leading + array[x] + tailing;
            bool success = getFile(name, FILE_READ);
            if (!success) {
                _watch.log("_isValidCollection(): missing: " + name, false);
                return false;
            }
        }
    }
    return true;
}

void Storage::_ensureDir(String path) {
    int start = 1;
    while (start <= (int)path.length()) {
        int slash = path.indexOf('/', start);
        String segment = slash == -1 ? path : path.substring(0, slash);
        File dir = SD.open(segment);
        if (dir) {
            dir.close();
        } else {
            SD.mkdir(segment);
        }
        if (slash == -1) break;
        start = slash + 1;
    }
}
