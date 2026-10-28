#ifndef display_h
#define display_h

#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Arduino.h>
#include <vector>

#include <defer.h>
#include <storage.h>

/**
 * @brief The Display class represents a display device.
 */
class Display {
    public:
        /**
         * @brief Default constructor for Display class.
         * Initializes the display object with default resolution.
         * 
         * This constructor initializes an Adafruit_SSD1306 display object with
         * a resolution of 128x64 pixels using the Wire interface and assigns it to `_display`.
         */
        Display();

        /**
         * @brief Initializes the display hardware.
         * 
         * This function attempts to initialize the display using the SSD1306 driver with
         * the `SSD1306_SWITCHCAPVCC` configuration and an I2C address `0x3C`.
         * If the initialization fails, it prints an error message to the serial console and 
         * returns a failure status message. On success, it sets the text color to white, 
         * clears the display, and renders the initial display state.
         * 
         * @return A string indicating the status of initialization.
         */
        String begin();

        /**
         * @brief Animates content from a sequence of files on the display.
         * 
         * This function queues a no-op task to set up deferred execution, then schedules 
         * the rendering of each frame from a sequence of files. The function renders frames 
         * named sequentially (e.g., "name0", "name1", etc.) using the `render()` method.
         * It loops through the frames, starting from the beginning once it reaches the `size` limit.
         * 
         * @param storage Storage object used to access file content.
         * @param name Base name of the file sequence containing frames of animation.
         * @param size The number of frames in the sequence.
         * @param delay The delay between frames in milliseconds.
         */
        void animate(
            Storage storage,
            Watch watch,
            String name,
            int size,
            int delay = 125
        );

        /**
         * @brief Renders BMP image content from a file to the display.
         * 
         * This function clears the display and attempts to load a BMP image file
         * from the `/bmp/` directory. It reads pixel data and renders it on the display
         * in grayscale. If the file is successfully read and rendered, it logs a success
         * message. If the file cannot be accessed or read, it logs an error and displays "ERROR".
         * 
         * @param storage Storage object used to access the file system.
         * @param name The base name of the BMP file to be rendered (without extension).
         */
        void render(
            Storage storage,
            Watch watch,
            String name
        );

        /**
         * @brief Writes centered text to the display, handling multiline input.
         * 
         * This function clears the display and sets the text size. It handles multiline
         * text by splitting the input string at newline characters and calculates the vertical
         * offset to center the text on the display. Each line of text is then displayed
         * centered horizontally. After rendering, it logs the displayed text to the `Storage` object.
         * 
         * @param storage Storage object used to log the displayed text.
         * @param text The text to be displayed. Supports multiline input with `\n`.
         * @param size The size of the text (default is 1).
         */
        void write(
            Storage storage,
            Watch watch,
            String text,
            int size = 1
        );

        void scroll(
            Storage storage,
            Watch watch,
            String text,
            int size = 3
        );

        void tickScroll();

    private:
        Adafruit_SSD1306 _display; ///< Object representing the SSD1306 display.
        Defer _defer; ///< Object to handle deferred execution of functions.
        int _frame = 0; ///< Index of the current frame in an animation.
        String _scrollText = "";
        int _scrollSize = 3;
        int16_t _scrollX = 128;
        int16_t _scrollY = 0;
        int16_t _scrollWidth = 0;
};

#endif ///< display_h