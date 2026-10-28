#ifndef scanner_h
#define scanner_h

#include <Adafruit_Fingerprint.h>
#include <Arduino.h>

#include <defer.h>

/**
 * @brief The Scanner class represents a fingerprint scanner device.
 */
class Scanner {
    public:
        /**
         * @brief Default constructor for Scanner class.
         * Initializes the scanner object.
         */
        Scanner();

        /**
         * @brief Initializes the scanner hardware.
         * 
         * @return A string indicating the status of initialization.
         */
        String begin();

        /**
         * @brief Initiates fingerprint scanning.
         * 
         * @param callback The callback function to handle the scan result.
         */
        void scan(
            std::function<void(String)> callback
        );

        /**
         * @brief Initiates fingerprint enrollment.
         * 
         * @param id The ID for the enrolled fingerprint.
         * @param callback The callback function to handle the enrollment result.
         */
        void enroll(
            String id,
            std::function<void(bool, bool, String)> callback
        );

        /**
         * @brief Initiates erasing of a fingerprint.
         * 
         * @param id The ID of the fingerprint to be erased.
         * @param callback The callback function to handle the erase result.
         */
        void erase(
            String id,
            std::function<void(bool)> callback
        );

    private:
        HardwareSerial _serial; ///< Serial for scanner.
        Adafruit_Fingerprint* _scanner; ///< Pointer to scanner.
        Defer _defer; ///< Deferred execution handler.
};

#endif ///< scanner_h