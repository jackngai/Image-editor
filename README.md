# Embroidery Image Editor

A web-based image editor designed to flatten colors in images for digital embroidery conversion. This tool helps reduce the number of colors in an image so it can be converted into a digital embroidery file with a limited number of color threads.

## Features

### 🪡 Magic Lasso Tool
- Click on any part of the image to automatically select similar colored pixels
- Drag around the image to fine-tune the selection by adding or subtracting areas
- Adjustable tolerance setting to control how similar colors need to be for selection
- Add/Subtract modes to include or exclude areas from your selection

### 👁️ Eyedropper Tool
- Click anywhere on the image to pick the color at that point
- Automatically updates the current fill color
- Perfect for matching existing colors in your image

### 🎨 Fill Tool
- Fill the currently selected area with your chosen color
- Use this to replace colors in selected regions with your embroidery thread colors

## How to Use

1. **Load an Image**: Click the "Load Image" button and select an image file from your computer
2. **Select Areas**: 
   - Choose the Magic Lasso tool
   - Adjust the tolerance slider (lower = more precise, higher = selects more similar colors)
   - Click on areas you want to select
   - Drag around to fine-tune the selection
   - Use the mode dropdown to switch between "Add to Selection" and "Subtract from Selection"
3. **Pick Colors**: 
   - Switch to the Eyedropper tool
   - Click on any color in the image to use it
4. **Fill Selection**: 
   - Make sure you have an area selected
   - Choose your fill color using the color picker or eyedropper
   - Click the Fill tool button to fill the selected area
5. **Download**: Click "Download" to save your edited image

## Tips for Embroidery Conversion

- Start with areas that have similar colors and work systematically
- Use lower tolerance values for more precise selections
- Pick colors that match your available embroidery thread colors
- Fill each color region one at a time to build up your color-flattened image
- The goal is to reduce the image to a limited palette suitable for embroidery

## Technical Details

- Built with vanilla JavaScript, HTML5 Canvas, and CSS3
- Uses flood-fill algorithm for magic lasso selection
- Real-time selection preview with semi-transparent overlay
- Responsive design that works on desktop and tablet devices

## Browser Compatibility

Works best in modern browsers (Chrome, Firefox, Safari, Edge) that support:
- HTML5 Canvas
- FileReader API
- CSS Grid and Flexbox
