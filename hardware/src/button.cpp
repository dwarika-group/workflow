#include <button.h>

/**
 * @brief Default constructor for Button class.
 * Initializes the button object with default pin configuration.
 */
Button::Button() {
    _pins[0] = 0;
}

/**
 * @brief Initializes the button pins for input with internal pull-up resistors.
 */
void Button::begin() {
    for (int pin : _pins) {
        pinMode(pin, INPUT_PULLUP);
    }
}

/**
 * @brief Checks the current status of the button, manages press count and duration, 
 *        and executes the provided callback function based on the button state.
 * 
 * This function detects if the button is pressed or released, manages the count of presses,
 * and determines the type of press (single or double). It then invokes the callback function 
 * with the current button state (IDLE, SINGLE, DOUBLE).
 * 
 * @param callback The callback function to be executed based on the button state.
 */
void Button::onPress(
    std::function<void(State)> callback
) {
    bool isPressed = digitalRead(_pins[0]) == LOW;
    unsigned long currentTime = millis();

    if (isPressed && !_pressed && (currentTime - _lastPressTime > 50)) {
        _pressed = true;
        _lastPressTime = currentTime;
    }

    if (!isPressed && _pressed) {
        _pressed = false;
        _pressCount++;
        _lastPressTime = currentTime;
    }

    switch (_state) {
        case IDLE:
            if (_pressCount == 1 && (currentTime - _lastPressTime > 250)) {
                _state = SINGLE;
            } else if (_pressCount == 2) {
                _state = DOUBLE;
            }
            break;
        case SINGLE:
        case DOUBLE:
            callback(_state);
            _pressCount = 0;
            _state = IDLE;
            break;
    }
}