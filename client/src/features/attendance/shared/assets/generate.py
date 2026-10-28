from PIL import Image
import os

def convert_png_to_bmp(input_folder, output_folder):
    script_dir = os.path.dirname(__file__)
    input_folder = os.path.join(script_dir, input_folder)
    output_folder = os.path.join(script_dir, output_folder)

    os.makedirs(output_folder, exist_ok=True)

    for filename in os.listdir(input_folder):
        if filename.endswith(".png"):
            input_file = os.path.join(input_folder, filename)
            output_file = os.path.join(output_folder, os.path.splitext(filename)[0] + ".bmp")

            try:
                with Image.open(input_file) as img:
                    img = img.convert("RGBA")
                    new_img = Image.new("RGB", img.size, (255, 255, 255))
                    new_img.paste(img, mask=img.split()[3])
                    new_img.convert("RGB").save(output_file, "BMP")
                print(f"> Converted: {os.path.basename(input_file)}")
            except Exception as e:
                print(f"Error converting {filename} to BMP: {e}")

if __name__ == "__main__":
    convert_png_to_bmp("png", "bmp")