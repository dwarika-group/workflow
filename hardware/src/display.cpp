#include <display.h>

/**
 * @brief Default constructor for Display class.
 * Initializes the display object with default resolution.
 * 
 * This constructor initializes an Adafruit_SSD1306 display object with
 * a resolution of 128x64 pixels using the Wire interface and assigns it to `_display`.
 */
Display::Display() {
    Adafruit_SSD1306 display(128, 64, &Wire, -1);
    _display = display;
}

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
String Display::begin() {
    if(!_display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
        return "Could not connect to display!";
    }
    _display.setTextColor(WHITE);
    _display.clearDisplay();
    _display.display();
    return "Display is up and running.";
}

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
void Display::animate(
    Storage storage,
    Watch watch,
    String name,
    int size,
    int delay
) {
    _defer.queue(0, []() {});
    _defer.execute(0, delay, [this, storage, watch, name, size, delay]() {
        if (size == _frame) {
            _frame = 0;
        }
        render(storage, watch, name + String(_frame++));
    });
}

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
void Display::render(
    Storage storage,
    Watch watch,
    String name
) {
    _scrollText = "";
    _defer.cancel(1);
    _display.setTextWrap(true);
    _display.clearDisplay();
    watch.log("render(): file: " BMP_DIR "/" + name + ".bmp");
    if (storage.getFile(BMP_DIR "/" + name + ".bmp", FILE_READ,
        [this](File file) {
            file.seek(54);
            for (int y = _display.height() - 1; y >= 0; y--) {
                for (int x = 0; x < _display.width(); x++) {
                    uint8_t b = file.read();
                    uint8_t g = file.read();
                    uint8_t r = file.read();
                    uint8_t avg = (r + g + b) / 3;
                    if (avg <= 128) {
                        _display.drawPixel(x, y, WHITE);
                    }
                }
            }
        }
    )) {
        _display.display();
    } else {
        watch.log("render(): Nothing to render!", false);
    }
}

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
void Display::write(
    Storage storage,
    Watch watch,
    String text,
    int size
) {
    _scrollText = "";
    _defer.cancel(1);
    _display.setTextWrap(true);
    String original = text;
    _display.clearDisplay();
    _display.setTextSize(size);
    std::vector<String> lines;
    int newlineIndex = text.indexOf('\n');
    while (newlineIndex != -1) {
        lines.push_back(text.substring(0, newlineIndex));
        text = text.substring(newlineIndex + 1);
        newlineIndex = text.indexOf('\n');
    }
    lines.push_back(text);
    int16_t x1, y1;
    uint16_t w, h;
    _display.getTextBounds("W", 0, 0, &x1, &y1, &w, &h);
    uint16_t lineHeight = h + 2;
    int16_t yOffset = (64 - (lineHeight * lines.size())) / 2;
    for (size_t i = 0; i < lines.size(); i++) {
        _display.getTextBounds(lines[i], 0, 0, &x1, &y1, &w, &h);
        _display.setCursor((128 - w) / 2, yOffset + (i * lineHeight));
        _display.println(lines[i]);
    }
    _display.display();
    original.replace("\n", " ");
    watch.log("write(): " + original);
}

void Display::scroll(
    Storage storage,
    Watch watch,
    String text,
    int size
) {
    _scrollSize = size;
    _scrollText = text;
    _scrollX = 128;
    _display.setTextSize(size);
    int16_t x1, y1;
    uint16_t w, h;
    _display.getTextBounds(text, 0, 0, &x1, &y1, &w, &h);
    _scrollWidth = (int16_t)w;
    _scrollY = (64 - size * 8) / 2;
    _defer.queue(1, []() {});
    watch.log("scroll(): " + text);
}

void Display::tickScroll() {
    if (_scrollText.isEmpty()) return;
    _defer.execute(1, 50, [this]() {
        int16_t period = _scrollWidth + (int16_t)_display.width();
        _display.clearDisplay();
        _display.setTextWrap(false);
        _display.setTextSize(_scrollSize);
        _display.setCursor(_scrollX, _scrollY);
        _display.print(_scrollText);
        _display.setCursor(_scrollX + period, _scrollY);
        _display.print(_scrollText);
        _display.display();
        _scrollX -= 3;
        if (_scrollX <= -period) {
            _scrollX += period;
        }
        _defer.queue(1, []() {});
    });
}