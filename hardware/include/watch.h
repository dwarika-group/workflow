#ifndef watch_h
#define watch_h

#include <Arduino.h>
#include <freertos/FreeRTOS.h>
#include <freertos/semphr.h>
#include <DS3231.h>

/**
 * @brief The Watch class represents a watch device.
 */
class Watch {
    public:
        /**
         * @brief Enumeration defining the types of formats supported by Watch.
         */
        enum Format {
            DATE_TIME, ///< The output will have both date and time.
            DATE_ONLY, ///< The output will have only date.
            TIME_ONLY ///< The output will have only time.
        };

        /**
         * @brief Default constructor for Watch class.
         * Initializes the watch object.
         */
        Watch();

        /**
         * @brief Updates the watch's date and time.
         * 
         * @param datetime String representing the new date and time in format "YYYY-MM-DDTHH:MM:SS".
         * @param dayOfWeek The day of the week (1-7) corresponding to the provided date.
         */
        void calibrate(
            String datetime,
            int dayOfWeek
        );

        /**
         * @brief Retrieves the current date and/or time from the Watch.
         * 
         * @param format Specifies the format of the output (DATE_TIME, DATE_ONLY, or TIME_ONLY).
         * @return A string with the current date and/or time based on the selected format.
         */
        String now(
            Format format = DATE_TIME
        );

        /**
         * @brief Sets up a callback function to be called when the temperature changes.
         * 
         * This function takes a callback function as a parameter. The callback function
         * will be called whenever the temperature changes from its previous value. 
         * 
         * @param callback A std::function<void(float)> representing the callback function 
         *                 to be called when the temperature changes.
         */
        void onTemperatureChange(
            std::function<void(float)> callback
        );

        void log(String message, bool success = true);

        static void onLog(
            std::function<void(String)> sink
        );

    private:
        static std::function<void(String)> _logSink;
        static SemaphoreHandle_t _rtcLock;

        struct Cache {
            String date; ///< Cached date.
            String time; ///< Cached time.
            unsigned long msDate; ///< Date cache time.
            unsigned long msTime; ///< Time cache time.
        };

        Cache _cache; ///< Cached datetime.
        DS3231 _watch; ///< Object representing the DS3231 RTC module.
        float _oldTemperature = 0; ///< The previous temperature recorded by the watch.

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
        void _resetCache();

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
        String _parse(byte w, byte x, byte y, String z);

        bool _read(Format format, String& buffer);
};

#endif