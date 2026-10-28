#ifndef defer_h
#define defer_h

#include <Arduino.h>
#include <map>

/**
 * @brief The Defer class provides deferred execution of functions.
 * 
 * This class allows queuing and executing functions with a delay.
 */
class Defer {
    public:
        /**
         * @brief Default constructor for Defer class.
         * Initializes the Defer object.
         */
        Defer();

        /**
         * @brief Queues a function to be executed immediately if not already occupied.
         * 
         * This function first checks if the provided identifier is not occupied.
         * If it is not, it marks the identifier as occupied and sets the current time.
         * Then, it immediately executes the provided callback function.
         * 
         * @param id Identifier for the queued function.
         * @param callback Function to be executed immediately.
         */
        void queue(
            int id,
            std::function<void()> callback
        );

        /**
         * @brief Executes a queued function after a specified delay.
         * 
         * This function checks if the given identifier is currently occupied.
         * If it is, it compares the current time to the stored time for the identifier.
         * If the elapsed time since queuing is greater than or equal to the specified delay,
         * it marks the identifier as not occupied and updates the time.
         * The function is then executed after the delay.
         * 
         * @param id Identifier of the queued function.
         * @param delay Delay in milliseconds before executing the function.
         * @param callback Function to be executed after the delay.
         */
        void execute(
            int id,
            unsigned long delay,
            std::function<void()> callback
        );

        /**
         * @brief Cancels the execution of a queued function.
         * 
         * This function marks the given identifier as not occupied in the `_sessions` map
         * and updates the stored time to the current time.
         * 
         * @param id Identifier of the queued function to be canceled.
         */
        void cancel(
            int id
        );

        /**
         * @brief Checks if a function with the given identifier is already occupied.
         * 
         * @param id Identifier of the function to check.
         * @return true if the identifier is occupied, false otherwise.
         */
        bool occupied(
            int id
        );

    private:
        std::map<int, std::pair<bool, unsigned long>> _sessions; ///< Map to store queued function sessions.
};

#endif ///< defer_h