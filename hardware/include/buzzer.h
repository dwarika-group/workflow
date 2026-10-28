#ifndef buzzer_h
#define buzzer_h

#include <Arduino.h>

#include <defer.h>

/**
 * @brief The Buzzer class represents a simple buzzer component.
 */
class Buzzer {
    public:
        /**
         * @brief Default constructor for Buzzer class.
         * Initializes the buzzer object with default pin configuration.
         */
        Buzzer();

        /**
         * @brief Initializes the buzzer pins.
         */
        void begin();

        /**
         * @brief Activates the buzzer to produce a sound.
         * 
         * This function queues a deferred task that sets the pin `_pins[1]` to `HIGH`,
         * using the `_defer` object to manage the timing of the activation.
         */
        void buzz();

        void beep();

        /**
         * @brief Sets the buzzer to operate asynchronously.
         * 
         * This function schedules a deferred task using the `_defer` object,
         * which sets the pin `_pins[1]` to `LOW` after 125 milliseconds,
         * effectively handling the buzzer's operation in an asynchronous manner.
         */
        void async();

    private:
        Defer _defer; ///< Object to handle asynchronous buzzer operation.
        int _pins[2]; ///< Array to store buzzer pin numbers.
};

#endif ///< buzzer_h