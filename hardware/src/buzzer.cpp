#include <buzzer.h>

/**
 * @brief Default constructor for Buzzer class.
 * Initializes the buzzer object with default pin configuration.
 */
Buzzer::Buzzer() {
    _pins[0] = 2;
    _pins[1] = 15;
}

/**
 * @brief Initializes the buzzer pins.
 */
void Buzzer::begin() {
    for (int pin : _pins) {
        pinMode(pin, OUTPUT);
        digitalWrite(pin, LOW);
    }
}

/**
 * @brief Activates the buzzer to produce a sound.
 * 
 * This function queues a deferred task that sets the pin `_pins[1]` to `HIGH`,
 * using the `_defer` object to manage the timing of the activation.
 */
void Buzzer::buzz() {
    _defer.queue(0, [this]() {
        digitalWrite(_pins[1], HIGH);
    });
}

void Buzzer::beep() {
    digitalWrite(_pins[1], HIGH);
    delay(125);
    digitalWrite(_pins[1], LOW);
}

/**
 * @brief Sets the buzzer to operate asynchronously.
 * 
 * This function schedules a deferred task using the `_defer` object,
 * which sets the pin `_pins[1]` to `LOW` after 125 milliseconds,
 * effectively handling the buzzer's operation in an asynchronous manner.
 */
void Buzzer::async() {
    _defer.execute(0, 125, [this]() {
        digitalWrite(_pins[1], LOW);
    });
}