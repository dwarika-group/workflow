#include <scanner.h>

/**
 * @brief Default constructor for Scanner class.
 * Initializes the scanner object.
 */
Scanner::Scanner() : _serial(2) {
    _scanner = new Adafruit_Fingerprint(&_serial);
}

/**
 * @brief Initializes the scanner hardware.
 * 
 * @return A string indicating the status of initialization.
 */
String Scanner::begin() {
    _scanner->begin(57600);
    if (!_scanner->verifyPassword()) {
        return "Could not connect to scanner!";
    }
    return "Scanner is up and running.";
}


/**
 * @brief Initiates fingerprint scanning.
 * 
 * @param callback The callback function to handle the scan result.
 */
void Scanner::scan(
    std::function<void(String)> callback
) {
    _defer.queue(0, []() {});
    _defer.execute(0, 125, [this, callback]() {
        uint8_t status = _scanner->getImage();
        if (status == FINGERPRINT_OK) {
            status = _scanner->image2Tz();
            if (status == FINGERPRINT_OK) {
                status = _scanner->fingerSearch();
                if (status == FINGERPRINT_OK) {
                    if (_scanner->confidence > 50) {
                        callback(String(_scanner->fingerID));
                        return;
                    }
                }
            }
        }
    });
}

/**
 * @brief Initiates fingerprint enrollment.
 * 
 * @param id The ID for the enrolled fingerprint.
 * @param callback The callback function to handle the enrollment result.
 */
void Scanner::enroll(
    String id,
    std::function<void(bool, bool, String)> callback
) {
    int status = FINGERPRINT_NOFINGER;
    callback(false, false, "fingerprint");
    for (int x = 1; x <= 2; x++) {
        while (status != FINGERPRINT_OK) {
            status = _scanner->getImage();
            if (status == FINGERPRINT_OK) {
                status = _scanner->image2Tz(x);
            }
        }
        callback(false, false, "progress_" + String(x-1));
        status = FINGERPRINT_NOFINGER;
        delay(500);
    }
    callback(false, false, "progress_2");
    status = _scanner->createModel();
    delay(500);
    callback(false, false, "progress_3");
    delay(250);
    if (status == FINGERPRINT_OK) {
        status = _scanner->storeModel(id.toInt());
        if (status == FINGERPRINT_OK) {
            for (int x = 4; x <= 8; x++) {
                callback(false, false, "progress_" + String(x));
                delay(250);
            }
            callback(true, true, "verified");
        } else {
            callback(false, true, "failed");
        }
    } else {
        callback(false, true, "failed");
    }
}

/**
 * @brief Initiates erasing of a fingerprint.
 * 
 * @param id The ID of the fingerprint to be erased.
 * @param callback The callback function to handle the erase result.
 */
void Scanner::erase(
    String id,
    std::function<void(bool)> callback
) {
    uint8_t status = _scanner->deleteModel(id.toInt());
    callback(status == FINGERPRINT_OK);
}