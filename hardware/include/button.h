#ifndef button_h
#define button_h

#include <Arduino.h>

/**
 * @brief The Button class represents a simple push button.
 */
class Button {
    public:
        /**
         * @brief Enumeration defining the types of files supported by Button.
         */
        enum State {
            IDLE, ///< The button is not being pressed.
            SINGLE, ///< The button has been pressed once.
            DOUBLE ///< The button has been double-pressed.
        };

        /**
         * @brief Default constructor for Button class.
         * Initializes the button object with default pin configuration.
         */
        Button();

        /**
         * @brief Initializes the button pins for input with internal pull-up resistors.
         */
        void begin();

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
        void onPress(
            std::function<void(State)> callback
        );

    private:
        int _pins[1]; ///< Array to store button pin numbers.
        unsigned long _lastPressTime; ///< Timestamp of the last button press.
        bool _pressed = false; ///< Flag indicating whether the button is currently pressed.
        int _pressCount = 0; ///< Counter for the number of button presss.
        State _state = IDLE; ///< Current state of the button.
};

#endif ///< button_h