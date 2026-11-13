#include <watch.h>

/**
 * @brief Default constructor for Watch class.
 * Initializes the watch object.
 */
Watch::Watch() {}

/**
 * @brief Updates the watch's date and time.
 * 
 * @param datetime String representing the new date and time in format "YYYY-MM-DDTHH:MM:SS".
 * @param dayOfWeek The day of the week (1-7) corresponding to the provided date.
 */
void Watch::calibrate(
    String datetime,
    int dayOfWeek
) {
    int dash1 = datetime.indexOf('-');
    int dash2 = datetime.indexOf('-', dash1 + 1);
    int tPos = datetime.indexOf('T');
    int colon1 = datetime.indexOf(':', tPos + 1);
    int colon2 = datetime.indexOf(':', colon1 + 1);
    _watch.setClockMode(false);
    _watch.setDoW(dayOfWeek);
    _watch.setYear(datetime.substring(2, dash1).toInt());
    _watch.setMonth(datetime.substring(dash1 + 1, dash2).toInt());
    _watch.setDate(datetime.substring(dash2 + 1, tPos).toInt());
    _watch.setHour(datetime.substring(tPos + 1, colon1).toInt());
    _watch.setMinute(datetime.substring(colon1 + 1, colon2).toInt());
    _watch.setSecond(datetime.substring(colon2 + 1).toInt());
}

/**
 * @brief Retrieves the current date and/or time from the Watch.
 * 
 * @param format Specifies the format of the output (DATE_TIME, DATE_ONLY, or TIME_ONLY).
 * @return A string with the current date and/or time based on the selected format.
 */
String Watch::now(
    Format format
) {
    for (int threshold = 0; threshold < 10; threshold++) {
        unsigned long ms = millis();
        String buffer = ""; bool x;
        if (format == DATE_TIME || format == DATE_ONLY) {
            String separator = (format == DATE_TIME ? "T" : "");
            if (_cache.msDate && ((ms - _cache.msDate) <= 1000)) {
                buffer = _cache.date + separator;
            } else {
                String d = "20" + _parse(_watch.getYear(), 24, 99, "-");
                if (d.length() != 5) {
                    _resetCache();
                    continue;
                }
                d += _parse(_watch.getMonth(x), 1, 12, "-");
                if (d.length() != 8) {
                    _resetCache();
                    continue;
                }
                d += _parse(_watch.getDate(), 1, 31, "");
                if (d.length() != 10) {
                    _resetCache();
                    continue;
                }
                buffer = d + separator; _cache.date = d; _cache.msDate = ms;
            }
        }
        if (format == DATE_TIME || format == TIME_ONLY) {
            if (_cache.msTime && ((ms - _cache.msTime) <= 1000)) {
                buffer += _cache.time;
            } else {
                String t = _parse(_watch.getHour(x, x), 0, 23, ":");
                if (t.length() != 3) {
                    _resetCache();
                    continue;
                }
                t += _parse(_watch.getMinute(), 0, 59, ":");
                if (t.length() != 6) {
                    _resetCache();
                    continue;
                }
                t += _parse(_watch.getSecond(), 0, 59, "");
                if (t.length() != 8) {
                    _resetCache();
                    continue;
                }
                buffer += t; _cache.time = t; _cache.msTime = ms;
            }
        }
        return buffer;
    }
    return "NaN";
}

/**
 * @brief Sets up a callback function to be called when the temperature changes.
 * 
 * This function takes a callback function as a parameter. The callback function
 * will be called whenever the temperature changes from its previous value. 
 * 
 * @param callback A std::function<void(float)> representing the callback function 
 *                 to be called when the temperature changes.
 */
void Watch::log(String message, bool success) {
    String timestamp = now();
    Serial.println(
        timestamp + " @ " + (success ? "Debug" : "Error") + " -> " + message
    );
}

void Watch::onTemperatureChange(
    std::function<void(float)> callback
) {
    float temperature = _watch.getTemperature();
    if (temperature >= -100 && temperature <= 100) {
        if (_oldTemperature != temperature) {
            _oldTemperature = temperature;
            callback(temperature);
        }
    }
}

/**
 * @brief Resets the cache for the cached date and time values.
 *
 * This function clears the cached millisecond timestamps for both date and time by setting 
 * `_cache.msDate` and `_cache.msTime` to zero. This effectively invalidates the cached values,
 * ensuring that they will be recalculated the next time they are needed.
 *
 * Note that this function does not reset the string values of the cached date and time.
 * Only the timestamps are reset, which is typically used to determine the validity of the cached values.
 */
void Watch::_resetCache() {
    _cache.msDate = 0;
    _cache.msTime = 0;
}

/**
 * @brief Parses the input byte `w` and returns a formatted string based on the provided range and suffix.
 * 
 * @param w The byte value to be checked and formatted.
 * @param x The lower bound of the range (inclusive).
 * @param y The upper bound of the range (inclusive).
 * @param z The string suffix to append if `w` is within the range.
 * @return A formatted string with a leading zero if `w` is less than 10 and within the range [x, y], followed by `z`.
 *         Returns an empty string if `w` is out of the range.
 */
String Watch::_parse(byte w, byte x, byte y, String z) {
    if (w >= x && w <= y) {
        return ((w < 10) ? "0" : "") + String(w) + z;
    }
    return "";
}
